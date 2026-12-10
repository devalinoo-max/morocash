import { randomUUID } from 'crypto';
import { z } from 'zod';
import * as Sentry from '@sentry/nextjs';
import type { Business, PaymentMethod, SubPeriod } from '@prisma/client';
import { AppError } from '@/server/shared/errors';
import {
  PERIOD_MONTHS,
  affiliateDiscountedPrice,
  businessPriceForPeriod,
  computeRenewal,
  isAdministrativelyLocked,
  periodLabel,
} from '@/server/shared/subscription';
import { PAWAPAY_COUNTRY, createPaymentPage, getDeposit, type PawapayDeposit } from '@/server/integrations/pawapay';
import {
  activatePaidSubscription,
  closePendingPayment,
  createPendingSubscriptionPayment,
  findActivePlanByCode,
  findBusinessById,
  findBusinessPaymentByReference,
  findBusinessSubscriptionHistory,
  countActiveUsers,
  hasSuccessfulPayment,
  findPaymentByReference,
  findPendingPayments,
  findBusinessPaymentByClientUuid,
  findPlanById,
  savePaymentUrl,
  type SubscriptionPaymentWithPlan,
} from '@/server/repositories/subscriptions';

/** La page de paiement pawaPay expire au bout de 15 minutes, sans callback. Marge pour un paiement validé à la dernière seconde. */
const PAYMENT_PAGE_EXPIRY_MS = 20 * 60 * 1000;

export const checkoutSchema = z.object({
  planCode: z.enum(['SOLO', 'BUSINESS']),
  periode: z.enum(['MENSUEL', 'TRIMESTRIEL', 'SEMESTRIEL', 'ANNUEL']),
  // Tiré par l'appareil à l'ouverture de la feuille de paiement. Facultatif
  // pour les versions de l'app qui ne l'envoient pas encore.
  clientUuid: z.string().uuid().optional(),
});

const PERIODES: SubPeriod[] = ['MENSUEL', 'TRIMESTRIEL', 'SEMESTRIEL', 'ANNUEL'];

/** Nouvelle date de fin si cette boutique payait maintenant cette formule pour cette durée. */
async function renewalFor(business: Business, plan: { code: string; prixMensuel: number }, periode: SubPeriod) {
  const planActuel = business.planId ? await findPlanById(business.planId) : null;
  return computeRenewal({
    now: new Date(),
    statut: business.statut,
    subscriptionEndsAt: business.subscriptionEndsAt,
    planActuel,
    planCible: plan,
    mois: PERIOD_MONTHS[periode],
  });
}

const AVANCE_MAX_MESSAGE =
  "Tu as déjà plus de 12 mois payés d'avance. Reviens plus près de ta date de fin pour prolonger.";

/** Double clic sur « Payer » : le paiement déjà ouvert par ce clic, s'il existe. */
async function existingCheckout(
  businessId: string,
  clientUuid: string
): Promise<{ paymentId: string; redirectUrl: string } | null> {
  // L'autre clic peut être encore en train d'ouvrir la page pawaPay : on lui
  // laisse quelques secondes pour en poser l'adresse.
  for (let attempt = 0; attempt < 10; attempt++) {
    const payment = await findBusinessPaymentByClientUuid(businessId, clientUuid);
    if (!payment) return null;
    if (payment.statut !== 'INITIE') {
      throw new AppError('VALIDATION_ERROR', 'Ce paiement a déjà été traité. Recharge la page pour voir ton abonnement.');
    }
    if (payment.urlPaiement) return { paymentId: payment.referenceInterne, redirectUrl: payment.urlPaiement };
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new AppError('SERVER_ERROR', 'Le paiement est en cours d’ouverture. Réessaie dans un instant.');
}

export async function startCheckout(
  business: Business,
  input: z.infer<typeof checkoutSchema>,
  appBaseUrl: string
): Promise<{ paymentId: string; redirectUrl: string }> {
  if (isAdministrativelyLocked(business)) {
    throw new AppError('BUSINESS_READ_ONLY', 'Cette boutique est en lecture seule.');
  }

  const country = PAWAPAY_COUNTRY[business.pays];
  if (!country) {
    throw new AppError('VALIDATION_ERROR', "Le paiement en ligne n'est pas encore disponible dans ton pays.");
  }

  if (input.clientUuid) {
    const already = await existingCheckout(business.id, input.clientUuid);
    if (already) return already;
  }

  const plan = await findActivePlanByCode(input.planCode);
  if (!plan) {
    throw new AppError('VALIDATION_ERROR', 'Offre introuvable ou inactive.');
  }
  if ((await renewalFor(business, plan, input.periode)).depasseAvanceMax) {
    throw new AppError('VALIDATION_ERROR', AVANCE_MAX_MESSAGE);
  }

  // Le montant vient toujours de la base, jamais du navigateur. Réduction du
  // code d'affiliation sur le premier paiement seulement.
  const prixNormal = businessPriceForPeriod(business, plan, input.periode);
  const reduction = await firstPaymentReduction(business);
  const montant = affiliateDiscountedPrice(prixNormal, reduction);
  if (prixNormal <= 0) {
    throw new AppError('VALIDATION_ERROR', "Cette durée n'est pas disponible pour cette offre.");
  }
  const depositId = randomUUID();
  let subscription;
  try {
    subscription = await createPendingSubscriptionPayment({
      businessId: business.id,
      planId: plan.id,
      periode: input.periode,
      montant,
      remiseAffiliation: prixNormal - montant,
      depositId,
      clientUuid: input.clientUuid,
    });
  } catch (error) {
    // Deux clics arrivés ensemble : le second bute sur le clientUuid unique
    // et retombe sur le paiement ouvert par le premier.
    const code = (error as { code?: unknown } | null)?.code;
    if (code === 'P2002' && input.clientUuid) {
      const already = await existingCheckout(business.id, input.clientUuid);
      if (already) return already;
    }
    throw error;
  }

  try {
    const redirectUrl = await createPaymentPage({
      depositId,
      returnUrl: `${appBaseUrl}/abonnement?paiement=${depositId}`,
      amount: montant,
      currency: business.devise,
      country,
      reason: `Abonnement MoroCash ${plan.code === 'BUSINESS' ? 'Business' : 'Solo'} ${periodLabel(input.periode)}`,
      customerMessage: `MoroCash ${plan.code === 'BUSINESS' ? 'Business' : 'Solo'}`,
    });
    await savePaymentUrl(depositId, redirectUrl);
    return { paymentId: depositId, redirectUrl };
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('[pawapay] ouverture de la page de paiement', { depositId, subscriptionId: subscription.id, error });
    Sentry.captureException(error);
    const payment = await findPaymentByReference(depositId);
    if (payment) await closePendingPayment(payment.id, 'ECHOUE');
    throw new AppError('SERVER_ERROR', "Impossible d'ouvrir la page de paiement. Réessaie dans un instant.");
  }
}

/**
 * Réduction (%) du code d'affiliation applicable au prochain paiement : celle
 * figée à l'inscription, tant qu'aucun paiement n'a réussi. 0 sinon.
 */
async function firstPaymentReduction(business: Pick<Business, 'id' | 'reductionPremierPaiement'>): Promise<number> {
  if (business.reductionPremierPaiement <= 0) return 0;
  return (await hasSuccessfulPayment(business.id)) ? 0 : business.reductionPremierPaiement;
}

export interface RenewalQuote {
  planCode: string;
  planNom: string;
  /** Fin d'abonnement actuelle (null si jamais payé). */
  dateFinActuelle: Date | null;
  joursRestants: number;
  enEssai: boolean;
  options: {
    periode: SubPeriod;
    mois: number;
    /** Montant qui sera demandé (réduction d'affiliation déduite). */
    montant: number;
    prixNormal: number;
    /** Nouvelle fin si le paiement était confirmé maintenant. */
    dateFinApres: Date;
    /** Plus de 12 mois d'avance : cette durée sera refusée. */
    bloque: boolean;
    conversion: { valeur: number; joursConvertis: number } | null;
  }[];
}

/**
 * Devis de prolongation affiché AVANT le paiement : montant et nouvelle date
 * de fin pour chaque durée, calculés ici et nulle part ailleurs (le navigateur
 * ne fait qu'afficher). La date définitive est recalculée au paiement réussi
 * avec la même règle.
 */
export async function getRenewalQuote(business: Business, planCode: 'SOLO' | 'BUSINESS'): Promise<RenewalQuote> {
  const plan = await findActivePlanByCode(planCode);
  if (!plan) {
    throw new AppError('VALIDATION_ERROR', 'Offre introuvable ou inactive.');
  }
  const reduction = await firstPaymentReduction(business);
  const planActuel = business.planId ? await findPlanById(business.planId) : null;
  const now = new Date();

  const options: RenewalQuote['options'] = [];
  let joursRestants = 0;
  for (const periode of PERIODES) {
    const prixNormal = businessPriceForPeriod(business, plan, periode);
    if (prixNormal <= 0) continue;
    const r = computeRenewal({
      now,
      statut: business.statut,
      subscriptionEndsAt: business.subscriptionEndsAt,
      planActuel,
      planCible: plan,
      mois: PERIOD_MONTHS[periode],
    });
    joursRestants = r.joursRestants;
    options.push({
      periode,
      mois: PERIOD_MONTHS[periode],
      montant: affiliateDiscountedPrice(prixNormal, reduction),
      prixNormal,
      dateFinApres: r.dateFinApres,
      bloque: r.depasseAvanceMax,
      conversion: r.conversion,
    });
  }

  return {
    planCode: plan.code,
    planNom: plan.nom,
    dateFinActuelle: business.subscriptionEndsAt,
    joursRestants,
    enEssai: business.statut === 'ESSAI',
    options,
  };
}

function methodFromProvider(provider: string | undefined): PaymentMethod {
  const p = (provider ?? '').toUpperCase();
  if (p.startsWith('ORANGE')) return 'ORANGE_MONEY';
  if (p.startsWith('MTN')) return 'MTN';
  if (p.startsWith('MOOV')) return 'MOOV';
  if (p.startsWith('WAVE')) return 'WAVE';
  return 'AUTRE';
}

/**
 * Met un paiement INITIE en accord avec pawaPay. Le statut est TOUJOURS relu
 * chez pawaPay (GET /v2/deposits/{id}, authentifié par notre jeton) : le corps
 * d'un callback, lui, peut être forgé par n'importe qui connaissant l'URL.
 */
async function reconcile(payment: SubscriptionPaymentWithPlan): Promise<SubscriptionPaymentWithPlan> {
  if (payment.statut !== 'INITIE') return payment;

  const deposit = await getDeposit(payment.referenceInterne);

  if (!deposit) {
    if (Date.now() - payment.createdAt.getTime() > PAYMENT_PAGE_EXPIRY_MS) {
      await closePendingPayment(payment.id, 'EXPIRE');
    }
  } else if (deposit.status === 'COMPLETED') {
    await handleCompleted(payment, deposit);
  } else if (deposit.status === 'FAILED') {
    await closePendingPayment(payment.id, 'ECHOUE', deposit);
  }
  // ACCEPTED / PROCESSING / IN_RECONCILIATION : pas encore final, on attend.

  return (await findPaymentByReference(payment.referenceInterne)) ?? payment;
}

async function handleCompleted(payment: SubscriptionPaymentWithPlan, deposit: PawapayDeposit) {
  // Boutique effacée pour inactivité (businessId vidé) : pas d'activation, le
  // contrôle ci-dessous tombe en « à régler à la main ».
  const business = payment.businessId ? await findBusinessById(payment.businessId) : null;
  const amountMatches = Number(deposit.amount) === payment.montant;
  const currencyMatches = !!business && deposit.currency === business.devise;

  if (!amountMatches || !currencyMatches) {
    // Argent encaissé mais qui ne correspond pas à la commande : ni activation
    // automatique, ni échec (le client a payé) — à régler à la main.
    const error = new Error('pawaPay: montant ou devise inattendus sur un dépôt COMPLETED');
    console.error('[pawapay]', error.message, { depositId: payment.referenceInterne, deposit, attendu: payment.montant });
    Sentry.captureException(error, { extra: { depositId: payment.referenceInterne, deposit } });
    return;
  }

  await activatePaidSubscription({
    payment,
    methode: methodFromProvider(deposit.payer?.accountDetails?.provider),
    referencePasserelle: deposit.providerTransactionId ?? null,
    payload: deposit,
  });
}

/** Callback pawaPay : le depositId suffit, le reste est relu chez pawaPay. */
export async function handleDepositCallback(depositId: string): Promise<void> {
  const payment = await findPaymentByReference(depositId);
  if (!payment) return; // dépôt qui ne concerne pas les abonnements
  await reconcile(payment);
}

/** Paiements vérifiés par passage : large au-dessus du volume réel, borné pour tenir dans le délai de la route. */
const PENDING_BATCH_SIZE = 50;

export interface PendingReconciliationResult {
  verifies: number;
  reussis: number;
  echoues: number;
  expires: number;
  /** Encore en cours chez pawaPay, ou montant inattendu à régler à la main. */
  enAttente: number;
  /** pawaPay injoignable ou réponse illisible : sera retenté au prochain passage. */
  erreurs: number;
}

/**
 * Rattrapage planifié (toutes les 5 minutes) : relit chez pawaPay chaque
 * paiement resté INITIE. Sans lui, un paiement encaissé n'activait rien si le
 * callback de pawaPay se perdait et que le client ne revenait pas sur l'app
 * (ORIGINAL GALERIE, 22/10/2026). Même chemin que le callback (reconcile) :
 * idempotent, un passage en double ne prolonge jamais deux fois.
 */
export async function reconcilePendingPayments(): Promise<PendingReconciliationResult> {
  const pending = await findPendingPayments(PENDING_BATCH_SIZE);
  const result: PendingReconciliationResult = {
    verifies: pending.length,
    reussis: 0,
    echoues: 0,
    expires: 0,
    enAttente: 0,
    erreurs: 0,
  };

  for (const payment of pending) {
    try {
      const after = await reconcile(payment);
      if (after.statut === 'REUSSI') result.reussis += 1;
      else if (after.statut === 'ECHOUE') result.echoues += 1;
      else if (after.statut === 'EXPIRE') result.expires += 1;
      else result.enAttente += 1;
    } catch (error) {
      // Un paiement en erreur ne bloque pas les suivants.
      result.erreurs += 1;
      console.error('[pawapay/rattrapage]', payment.referenceInterne, error);
      Sentry.captureException(error, { extra: { depositId: payment.referenceInterne } });
    }
  }
  return result;
}

export interface PaymentStatusView {
  paymentId: string;
  statut: 'EN_ATTENTE' | 'REUSSI' | 'ECHOUE' | 'EXPIRE';
  planCode: string | null;
  periode: SubPeriod | null;
  montant: number;
  subscriptionEndsAt: Date | null;
  /** Fin d'abonnement posée par CE paiement (null tant qu'il n'a pas réussi). */
  dateFinApres: Date | null;
}

export interface SubscriptionOverview {
  statut: string;
  planCode: string | null;
  planNom: string | null;
  /** Période en cours (ou la dernière payée si tout est échu). Null pendant l'essai. */
  current: {
    periode: SubPeriod;
    dateDebut: Date;
    dateFin: Date;
  } | null;
  /** Fin de tout ce qui est déjà payé, périodes prépayées comprises. */
  subscriptionEndsAt: Date | null;
  joursRestants: number | null;
  trialEndsAt: Date | null;
  /** Comptes actifs de la boutique (propriétaire compris), face au quota de la formule. */
  utilisateurs: number;
  /**
   * Tarif annuel négocié pour la formule Business, propre à cette boutique.
   * null = prix public. L'écran d'abonnement affiche ce montant à la place des
   * 199 000 F, pour que le prix annoncé soit celui réellement demandé.
   */
  tarifAnnuelBusiness: number | null;
  /** Même chose pour la durée d'un mois. null = prix public. */
  tarifMensuelBusiness: number | null;
  /** Durée de l'essai offerte à l'inscription (30, ou 45 avec un code d'affiliation). */
  dureeEssaiJours: number;
  /** Réduction (%) du code d'affiliation sur le prochain paiement, null si aucune. */
  reductionAffiliation: number | null;
  payments: {
    paymentId: string;
    date: Date;
    montant: number;
    methode: PaymentMethod;
    referencePasserelle: string | null;
    /** Remise du code d'affiliation sur ce paiement (prix normal = montant + remise). */
    remiseAffiliation: number;
    nombreMois: number | null;
    dateFinAvant: Date | null;
    dateFinApres: Date | null;
    planCode: string | null;
    periode: SubPeriod | null;
    dateDebut: Date | null;
    dateFin: Date | null;
  }[];
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Page « Mon abonnement » : formule, dates, jours restants et paiements réussis. */
export async function getSubscriptionOverview(businessId: string): Promise<SubscriptionOverview> {
  const business = await findBusinessById(businessId);
  if (!business) {
    throw new AppError('RESOURCE_NOT_OWNED', 'Boutique introuvable.');
  }
  const [[subscriptions, payments], utilisateurs] = await Promise.all([
    findBusinessSubscriptionHistory(businessId),
    countActiveUsers(businessId),
  ]);

  const now = Date.now();
  // Périodes triées par fin décroissante : on cherche celle qui couvre
  // aujourd'hui ; à défaut (tout est échu), la plus récente.
  // Après un changement de formule, l'ancienne période court encore sur le
  // papier : c'est la plus récemment commencée qui fait foi.
  const current =
    subscriptions
      .filter((s) => s.dateDebut.getTime() <= now && s.dateFin.getTime() > now)
      .sort((a, b) => b.dateDebut.getTime() - a.dateDebut.getTime())[0] ??
    subscriptions[0] ??
    null;
  const plan = current?.plan ?? null;
  const endsAt = business.subscriptionEndsAt;

  return {
    statut: business.statut,
    planCode: plan?.code ?? null,
    planNom: plan?.nom ?? null,
    current: current ? { periode: current.periode, dateDebut: current.dateDebut, dateFin: current.dateFin } : null,
    subscriptionEndsAt: endsAt,
    joursRestants: endsAt ? Math.max(0, Math.ceil((endsAt.getTime() - now) / DAY_MS)) : null,
    trialEndsAt: business.trialEndsAt,
    utilisateurs,
    tarifAnnuelBusiness: business.tarifAnnuelBusiness,
    tarifMensuelBusiness: business.tarifMensuelBusiness,
    dureeEssaiJours: business.dureeEssaiJours,
    // `payments` ne contient que les paiements réussis : vide = premier paiement à venir.
    reductionAffiliation:
      payments.length === 0 && business.reductionPremierPaiement > 0 ? business.reductionPremierPaiement : null,
    payments: payments.map((p) => ({
      paymentId: p.referenceInterne,
      date: p.createdAt,
      montant: p.montant,
      methode: p.methode,
      referencePasserelle: p.referencePasserelle,
      remiseAffiliation: p.remiseAffiliation,
      nombreMois: p.nombreMois,
      dateFinAvant: p.dateFinAvant,
      dateFinApres: p.dateFinApres,
      planCode: p.subscription?.plan.code ?? null,
      periode: p.subscription?.periode ?? null,
      dateDebut: p.subscription?.dateDebut ?? null,
      dateFin: p.subscription?.dateFin ?? null,
    })),
  };
}

/** Page de retour : la boutique ne voit que ses propres paiements. */
export async function getPaymentStatus(businessId: string, depositId: string): Promise<PaymentStatusView> {
  const found = await findBusinessPaymentByReference(businessId, depositId);
  if (!found) {
    throw new AppError('RESOURCE_NOT_OWNED', 'Paiement introuvable.');
  }

  const payment = await reconcile(found);
  const business = payment.statut === 'REUSSI' ? await findBusinessById(businessId) : null;

  return {
    paymentId: payment.referenceInterne,
    statut: payment.statut === 'INITIE' ? 'EN_ATTENTE' : payment.statut,
    planCode: payment.subscription?.plan.code ?? null,
    periode: payment.subscription?.periode ?? null,
    montant: payment.montant,
    subscriptionEndsAt: business?.subscriptionEndsAt ?? null,
    dateFinApres: payment.dateFinApres,
  };
}
