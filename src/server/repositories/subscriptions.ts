import type { PaymentMethod, Prisma, SubPayState, SubPeriod } from '@prisma/client';
import { prisma } from '@/server/database/client';
import { PERIOD_MONTHS, computeRenewal } from '@/server/shared/subscription';
import { creditAffiliateCommission } from './affiliates';

/**
 * Paiements d'abonnement. Hors de `scoped()` : le callback pawaPay arrive sans
 * session, et ne connaît la boutique qu'à travers le depositId
 * (SubscriptionPayment.referenceInterne). Ces tables ne sont pas sous RLS
 * (voir scripts/apply-rls.ts), les lectures côté boutique filtrent donc
 * explicitement sur businessId.
 */

const withPlan = { subscription: { include: { plan: true } } } as const;

export type SubscriptionPaymentWithPlan = Prisma.SubscriptionPaymentGetPayload<{ include: typeof withPlan }>;

export function findActivePlanByCode(code: string) {
  return prisma.plan.findFirst({ where: { code, actif: true } });
}

/**
 * Crée l'abonnement (encore inactif) et son paiement INITIE AVANT l'appel à
 * pawaPay : si l'appel échoue en route, le depositId est déjà connu et le
 * paiement reste retrouvable (recommandation de la doc pawaPay).
 */
export function createPendingSubscriptionPayment(input: {
  businessId: string;
  planId: string;
  periode: SubPeriod;
  montant: number;
  /** Remise du code d'affiliation déjà déduite de montant, en FCFA. */
  remiseAffiliation?: number;
  depositId: string;
  /** Identifiant tiré par l'appareil : un second envoi retombe sur ce paiement. */
  clientUuid?: string;
}) {
  const now = new Date();
  return prisma.subscription.create({
    data: {
      businessId: input.businessId,
      planId: input.planId,
      periode: input.periode,
      // Dates provisoires : les vraies sont posées au paiement réussi.
      dateDebut: now,
      dateFin: now,
      montant: input.montant,
      actif: false,
      payments: {
        create: {
          businessId: input.businessId,
          montant: input.montant,
          methode: 'AUTRE',
          referenceInterne: input.depositId,
          statut: 'INITIE',
          remiseAffiliation: input.remiseAffiliation ?? 0,
          nombreMois: PERIOD_MONTHS[input.periode],
          clientUuid: input.clientUuid ?? null,
        },
      },
    },
  });
}

/** Paiement déjà ouvert par ce clic (même clientUuid), pour cette boutique seulement. */
export function findBusinessPaymentByClientUuid(businessId: string, clientUuid: string) {
  return prisma.subscriptionPayment.findFirst({ where: { clientUuid, businessId }, include: withPlan });
}

/** Garde l'adresse de la page pawaPay, renvoyée telle quelle à un double clic. */
export async function savePaymentUrl(depositId: string, urlPaiement: string): Promise<void> {
  await prisma.subscriptionPayment.update({ where: { referenceInterne: depositId }, data: { urlPaiement } });
}

/** Formule payée en ce moment par la boutique (prix mensuel pour le prorata). */
export function findPlanById(planId: string) {
  return prisma.plan.findUnique({ where: { id: planId } });
}

export function findPaymentByReference(depositId: string) {
  return prisma.subscriptionPayment.findUnique({ where: { referenceInterne: depositId }, include: withPlan });
}

/** Paiements encore en attente, les plus récents d'abord (rattrapage planifié). */
export function findPendingPayments(limit: number) {
  return prisma.subscriptionPayment.findMany({
    where: { statut: 'INITIE' },
    include: withPlan,
    orderBy: { createdAt: 'desc' },
    take: limit,
  });
}

export function findBusinessPaymentByReference(businessId: string, depositId: string) {
  return prisma.subscriptionPayment.findFirst({
    where: { referenceInterne: depositId, businessId },
    include: withPlan,
  });
}

/** « Mon abonnement » : abonnements payés (actifs) et paiements réussis de la boutique, du plus récent au plus ancien. */
export function findBusinessSubscriptionHistory(businessId: string) {
  return Promise.all([
    prisma.subscription.findMany({
      where: { businessId, actif: true },
      include: { plan: true },
      orderBy: { dateFin: 'desc' },
    }),
    prisma.subscriptionPayment.findMany({
      where: { businessId, statut: 'REUSSI' },
      include: withPlan,
      orderBy: { createdAt: 'desc' },
      take: 50,
    }),
  ]);
}

/** La boutique a-t-elle déjà réussi un paiement d'abonnement ? (réduction du premier paiement) */
export async function hasSuccessfulPayment(businessId: string): Promise<boolean> {
  const count = await prisma.subscriptionPayment.count({ where: { businessId, statut: 'REUSSI' } });
  return count > 0;
}

/** Comptes actifs de la boutique (la table User n'est pas sous RLS). */
export function countActiveUsers(businessId: string) {
  return prisma.user.count({ where: { businessId, actif: true } });
}

export function findBusinessById(businessId: string) {
  return prisma.business.findUnique({ where: { id: businessId } });
}

/**
 * Clôture un paiement encore INITIE (échec, expiration). Sans effet s'il a déjà été traité.
 * Seul le passage effectif écrit PAYMENT_FAILED au journal d'audit (pas d'auteur :
 * c'est pawaPay, pas un utilisateur, qui tranche).
 */
export async function closePendingPayment(
  paymentId: string,
  statut: Exclude<SubPayState, 'INITIE' | 'REUSSI'>,
  payload?: unknown
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const closed = await tx.subscriptionPayment.updateMany({
      where: { id: paymentId, statut: 'INITIE' },
      data: { statut, ...(payload !== undefined ? { payloadWebhook: payload as Prisma.InputJsonValue } : {}) },
    });
    if (closed.count === 0) return;

    const payment = await tx.subscriptionPayment.findUniqueOrThrow({ where: { id: paymentId } });
    await tx.auditLog.create({
      data: {
        businessId: payment.businessId,
        action: 'PAYMENT_FAILED',
        entite: 'SubscriptionPayment',
        entiteId: payment.id,
        nouvellesValeurs: { statut, montant: payment.montant, depositId: payment.referenceInterne },
        motif: statut === 'EXPIRE' ? 'Page de paiement expirée sans paiement' : 'Paiement refusé par pawaPay',
      },
    });
  });
}

/**
 * Paiement confirmé : le paiement passe REUSSI, l'abonnement devient actif et
 * la boutique passe sur la formule payée. Idempotent — pawaPay peut renvoyer
 * le même callback, et la page de retour interroge le statut en parallèle :
 * seul le premier passage INITIE → REUSSI prolonge l'abonnement.
 *
 * Rien de ce qui est déjà payé n'est perdu : la nouvelle période démarre à la
 * fin de l'abonnement en cours s'il court encore, sinon maintenant (voir
 * computeRenewal). Payer en avance ne coûte donc jamais un jour.
 */
export function activatePaidSubscription(input: {
  payment: SubscriptionPaymentWithPlan;
  methode: PaymentMethod;
  referencePasserelle: string | null;
  payload: unknown;
}) {
  const { payment } = input;
  const businessId = payment.businessId;
  if (!businessId) {
    // Boutique effacée pour inactivité : l'abonnement n'a plus où s'appliquer.
    throw new Error(`Paiement ${payment.referenceInterne} : sa boutique a été effacée, activation impossible.`);
  }
  return prisma.$transaction(async (tx) => {
    const claimed = await tx.subscriptionPayment.updateMany({
      where: { id: payment.id, statut: 'INITIE' },
      data: {
        statut: 'REUSSI',
        methode: input.methode,
        referencePasserelle: input.referencePasserelle,
        payloadWebhook: input.payload as Prisma.InputJsonValue,
      },
    });
    if (claimed.count === 0 || !payment.subscription) return false;

    const business = await tx.business.findUniqueOrThrow({ where: { id: businessId } });
    const planActuel = business.planId ? await tx.plan.findUnique({ where: { id: business.planId } }) : null;
    const now = new Date();
    // Seule règle de prolongation (computeRenewal) : fin actuelle + N mois si
    // l'abonnement court encore, sinon maintenant + N mois. L'essai ne se
    // reporte pas. Pas de plafond ici : l'argent est déjà encaissé, le
    // plafond de 12 mois d'avance est vérifié à l'ouverture du paiement.
    const renewal = computeRenewal({
      now,
      statut: business.statut,
      subscriptionEndsAt: business.subscriptionEndsAt,
      planActuel,
      planCible: payment.subscription.plan,
      mois: payment.nombreMois ?? PERIOD_MONTHS[payment.subscription.periode],
    });
    // Changement de formule : la nouvelle période commence aujourd'hui, les
    // jours convertis s'ajoutent à sa durée.
    const dateDebut = renewal.conversion ? now : renewal.dateDebut;
    const dateFin = renewal.dateFinApres;

    await tx.subscription.update({
      where: { id: payment.subscription.id },
      data: { dateDebut, dateFin, actif: true },
    });
    await tx.subscriptionPayment.update({
      where: { id: payment.id },
      data: { dateFinAvant: renewal.dateFinAvant, dateFinApres: dateFin },
    });

    // Une boutique suspendue ou résiliée entre-temps garde ce statut : c'est
    // une décision distincte du paiement, que seul le back-office lève.
    const administrativelyLocked = business.statut === 'SUSPENDU' || business.statut === 'RESILIE';
    await tx.business.update({
      where: { id: business.id },
      data: {
        planId: payment.subscription.planId,
        subscriptionEndsAt: dateFin,
        ...(administrativelyLocked ? {} : { statut: 'ACTIF' }),
      },
    });

    // Premier abonnement payé de la boutique, ou prolongation d'un précédent.
    const previousPaid = await tx.subscription.count({
      where: { businessId: business.id, actif: true, id: { not: payment.subscription.id } },
    });
    await tx.auditLog.create({
      data: {
        businessId: business.id,
        action: previousPaid > 0 ? 'SUBSCRIPTION_RENEWED' : 'SUBSCRIPTION_PAID',
        entite: 'SubscriptionPayment',
        entiteId: payment.id,
        nouvellesValeurs: {
          montant: payment.montant,
          periode: payment.subscription.periode,
          planCode: payment.subscription.plan.code,
          methode: input.methode,
          dateDebut,
          dateFin,
          dateFinAvant: renewal.dateFinAvant,
          conversion: renewal.conversion,
        },
      },
    });

    // Commission de l'affilié qui a amené la boutique : jamais pour une
    // boutique suspendue ou résiliée, et dans la même transaction que le
    // paiement, pour qu'un paiement réussi ne puisse pas la perdre en route.
    if (business.affiliateId && !administrativelyLocked) {
      await creditAffiliateCommission(tx, {
        affiliateId: business.affiliateId,
        businessId: business.id,
        subscriptionPaymentId: payment.id,
        planId: payment.subscription.planId,
        periode: payment.subscription.periode,
        renouvellement: previousPaid > 0,
      });
    }
    return true;
  }, { timeout: 15_000, maxWait: 10_000 });
}
