import type { Prisma } from '@prisma/client';
import { subMonths } from 'date-fns';
import { prisma } from '@/server/database/client';
import { setTenantContext } from '@/server/middleware/tenant';
import { auditAdminAction, deleteCloudinaryImages, purgeBusinessData } from './service';

/**
 * Effacement automatique des boutiques inactives.
 *
 * Règle : une boutique où RIEN ne s'est passé depuis 5 mois (ni vente, ni
 * encaissement, ni dépense, ni mouvement de stock, ni caisse, ni client,
 * produit ou commercial créé (Category n'a pas de date de création), ni employé ajouté, ni connexion ou ouverture de
 * l'app, ni tentative de paiement d'abonnement, ni action au journal) est
 * effacée définitivement, avec tout son historique.
 *
 * Deux exceptions qui la font attendre :
 * - un abonnement payé qui court encore : on attend sa fin ;
 * - un essai encore en cours (prolongé par l'admin, par exemple).
 *
 * La comptabilité de MoroCash (abonnements, paiements d'abonnement,
 * factures, commissions d'affiliés) n'est pas effacée : elle est détachée de
 * la boutique et garde son nom (purgeBusinessData, garderCompta).
 *
 * Appelé une fois par jour par la route /api/cron/boutiques-inactives.
 */

export const MOIS_INACTIVITE = 5;

/** Plafond par passage : le reste part au passage suivant (le lendemain). */
const LOT_MAX = 25;
/** Temps de travail par passage, sous la limite d'exécution d'une fonction Vercel. */
const BUDGET_MS = 45_000;

/** Auteur des entrées de journal écrites par la plateforme elle-même. */
const SYSTEME = 'SYSTEME';

/**
 * Premier tri, sur les tables hors RLS (boutique, comptes, paiements
 * d'abonnement, journal) : une seule requête pour toutes les boutiques.
 */
function preselection(limite: Date, now: Date): Prisma.BusinessWhereInput {
  const depuis = { gte: limite };
  return {
    createdAt: { lt: limite },
    AND: [
      // Abonnement payé encore en cours : on attend qu'il se termine.
      { OR: [{ subscriptionEndsAt: null }, { subscriptionEndsAt: { lte: now } }] },
      { OR: [{ trialEndsAt: null }, { trialEndsAt: { lte: now } }] },
    ],
    subscriptions: { none: { dateFin: { gt: now } } },
    subPayments: { none: { createdAt: depuis } },
    auditLogs: { none: { createdAt: depuis } },
    users: {
      none: {
        OR: [
          { createdAt: depuis },
          { lastSeenAt: depuis },
          { lastLoginAt: depuis },
          { onboarding: { updatedAt: depuis } },
        ],
      },
    },
  };
}

/**
 * Vérification complète, dans la transaction de la boutique (contexte tenant
 * posé : sans lui, les tables sous RLS répondraient « rien » et toute boutique
 * paraîtrait inactive). Refaite au moment même d'effacer, pour qu'une vente
 * enregistrée entre le tri et l'effacement sauve la boutique.
 */
async function aEuDeLActivite(tx: Prisma.TransactionClient, businessId: string, limite: Date): Promise<boolean> {
  const depuis = { gte: limite };
  const where = { businessId };
  const traces: Array<() => Promise<unknown>> = [
    () => tx.order.findFirst({ where: { ...where, OR: [{ createdAt: depuis }, { annuleeLe: depuis }] }, select: { id: true } }),
    () => tx.payment.findFirst({ where: { ...where, OR: [{ createdAt: depuis }, { annuleLe: depuis }] }, select: { id: true } }),
    () => tx.expense.findFirst({ where: { ...where, createdAt: depuis }, select: { id: true } }),
    () => tx.stockMovement.findFirst({ where: { ...where, createdAt: depuis }, select: { id: true } }),
    () => tx.stockReception.findFirst({ where: { ...where, createdAt: depuis }, select: { id: true } }),
    () => tx.stockCount.findFirst({ where: { ...where, createdAt: depuis }, select: { id: true } }),
    () =>
      tx.cashRegister.findFirst({ where: { ...where, OR: [{ ouverteLe: depuis }, { fermeeLe: depuis }] }, select: { id: true } }),
    () => tx.cashMovement.findFirst({ where: { ...where, createdAt: depuis }, select: { id: true } }),
    () => tx.customer.findFirst({ where: { ...where, createdAt: depuis }, select: { id: true } }),
    () => tx.product.findFirst({ where: { ...where, createdAt: depuis }, select: { id: true } }),
    () => tx.productCode.findFirst({ where: { ...where, createdAt: depuis }, select: { id: true } }),
    () => tx.commercial.findFirst({ where: { ...where, createdAt: depuis }, select: { id: true } }),
    // Déjà vu au tri, relu ici au cas où la boutique a bougé entre-temps.
    () => tx.auditLog.findFirst({ where: { ...where, createdAt: depuis }, select: { id: true } }),
    () => tx.subscriptionPayment.findFirst({ where: { ...where, createdAt: depuis }, select: { id: true } }),
    () =>
      tx.user.findFirst({
        where: { ...where, OR: [{ createdAt: depuis }, { lastSeenAt: depuis }, { lastLoginAt: depuis }] },
        select: { id: true },
      }),
  ];
  for (const trace of traces) {
    if (await trace()) return true;
  }
  return false;
}

export interface BoutiqueEffacee {
  businessId: string;
  nom: string;
  creeeLe: Date;
  lignes: Record<string, number>;
}

export interface PurgeInactiveResult {
  /** Boutiques inactives trouvées par le tri (au plus LOT_MAX). */
  candidates: number;
  effacees: BoutiqueEffacee[];
  /** Ont eu une activité trouvée à la vérification complète : gardées. */
  gardees: number;
  /** Échec d'effacement (transaction annulée, rien d'effacé pour elles). */
  erreurs: number;
  /** Mode simulation : rien n'a été effacé, la liste dit ce qui l'aurait été. */
  simulation: boolean;
}

export async function purgeInactiveBusinesses(
  opts: { now?: Date; simulation?: boolean } = {}
): Promise<PurgeInactiveResult> {
  const now = opts.now ?? new Date();
  const simulation = opts.simulation ?? false;
  const limite = subMonths(now, MOIS_INACTIVITE);
  const debut = Date.now();

  const candidates = await prisma.business.findMany({
    where: preselection(limite, now),
    select: { id: true, nom: true, createdAt: true },
    orderBy: { createdAt: 'asc' },
    take: LOT_MAX,
  });

  const result: PurgeInactiveResult = { candidates: candidates.length, effacees: [], gardees: 0, erreurs: 0, simulation };

  for (const b of candidates) {
    if (Date.now() - debut > BUDGET_MS) break;
    try {
      const sortie = await prisma.$transaction(
        async (tx) => {
          await setTenantContext(tx, b.id);
          if (await aEuDeLActivite(tx, b.id, limite)) return null;
          if (simulation) return { lignes: {}, imagesCloudinary: [] };
          return purgeBusinessData(tx, b.id, { nom: b.nom, garderCompta: true });
        },
        { timeout: 60_000, maxWait: 20_000 }
      );
      if (!sortie) {
        result.gardees++;
        continue;
      }
      result.effacees.push({ businessId: b.id, nom: b.nom, creeeLe: b.createdAt, lignes: sortie.lignes });
      if (simulation) continue;

      await deleteCloudinaryImages(sortie.imagesCloudinary);
      // Trace sans businessId : la boutique et son propre journal n'existent plus.
      await auditAdminAction({
        adminUserId: SYSTEME,
        action: 'BUSINESS_DELETED_INACTIVE',
        entite: 'Business',
        entiteId: b.id,
        nouvellesValeurs: {
          nom: b.nom,
          creeeLe: b.createdAt,
          moisInactivite: MOIS_INACTIVITE,
          lignesSupprimees: sortie.lignes,
          total: Object.values(sortie.lignes).reduce((a, n) => a + n, 0),
        },
      });
    } catch (error) {
      result.erreurs++;
      console.error(`Boutique inactive ${b.id} non effacée`, error);
    }
  }

  return result;
}
