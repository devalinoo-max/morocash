import 'dotenv/config';
import { prisma } from '../src/server/database/client';
import { setTenantContext } from '../src/server/middleware/tenant';
import { hashPin } from '../src/server/modules/auth/pin';
import { defaultPermissionsForRole } from '../src/server/modules/users/permissions';
import type { PaymentMethod, PaymentStatus } from '@prisma/client';

/**
 * Boutique de démonstration pour essayer l'application à la main.
 *
 * Les données sont posées directement en base, avec des dates passées : c'est
 * le seul moyen d'obtenir ce que le cahier demande de vérifier — une vente d'il
 * y a trois semaines dont le client vient verser 10 000 F aujourd'hui. L'API
 * horodate toujours au moment de l'appel, elle ne peut pas fabriquer ce cas.
 *
 * Relancer le script efface la boutique précédente et la refait à neuf, en
 * repartant d'aujourd'hui : les « ventes du jour » restent le jour où on teste.
 */

const TELEPHONES = {
  proprietaire: '2250709000010',
  gestionnaire: '2250709000011',
  vendeuse: '2250709000012',
  vendeurBenefice: '2250709000013',
  vendeurInactif: '2250709000014',
};

const CODES = {
  proprietaire: '111111',
  gestionnaire: '222222',
  vendeuse: '333333',
  vendeurBenefice: '444444',
  vendeurInactif: '555555',
};

const NOM_BOUTIQUE = 'Boutique Test MoroCash';

/** Minuit d'aujourd'hui, heure locale : toutes les dates se comptent depuis là. */
function aujourdhui(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

/** Il y a `jours` jours, à `heure` h `minute`. */
function ilYA(jours: number, heure = 10, minute = 0): Date {
  const d = aujourdhui();
  d.setDate(d.getDate() - jours);
  d.setHours(heure, minute, 0, 0);
  return d;
}

function jourCle(d: Date): string {
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
}

function minuit(d: Date): Date {
  const c = new Date(d);
  c.setHours(0, 0, 0, 0);
  return c;
}

function fmt(n: number): string {
  return n.toLocaleString('fr-FR').replace(/ | /g, ' ') + ' F';
}

// ─────────────── description des données ───────────────

type LigneVente = { produit: string; qte: number };

interface VenteDemo {
  ref: string;
  quand: Date;
  client: string;
  vendeur: keyof typeof TELEPHONES;
  lignes: LigneVente[];
  /** Versements : montant + date de réception. Vide = rien encaissé. */
  versements: { montant: number; quand: Date; methode: PaymentMethod }[];
  annulee?: string;
  commentaire: string;
}

const PRODUITS = [
  { nom: 'Sac de riz 25 kg', prixAchat: 14_000, prixVente: 18_000, stock: 40, unite: 'sac' },
  { nom: 'Bidon huile 5 L', prixAchat: 5_500, prixVente: 7_500, stock: 60, unite: 'bidon' },
  { nom: 'Carton de savon', prixAchat: 9_000, prixVente: 12_500, stock: 25, unite: 'carton' },
  { nom: 'Sucre 1 kg', prixAchat: 700, prixVente: 1_000, stock: 200, unite: 'paquet' },
  { nom: 'Lait en poudre 400 g', prixAchat: 2_200, prixVente: 3_000, stock: 80, unite: 'boîte' },
  { nom: 'Pack eau minérale', prixAchat: 1_800, prixVente: 2_500, stock: 120, unite: 'pack' },
  { nom: 'Sac de ciment 50 kg', prixAchat: 4_800, prixVente: 6_500, stock: 150, unite: 'sac' },
  { nom: 'Tôle bac alu 3 m', prixAchat: 11_000, prixVente: 15_000, stock: 18, unite: 'tôle' },
];

const CLIENTS = [
  { nom: 'Kouamé Jean', telephone: '0707010101' },
  { nom: 'Aya Bintou', telephone: '0707020202' },
  { nom: 'Diallo Mamadou', telephone: '0707030303' },
  { nom: 'Traoré Salif', telephone: '0707040404' },
  { nom: 'Konan Michel', telephone: '0707050505' },
  { nom: 'Client comptant', telephone: null },
];

function construireVentes(): VenteDemo[] {
  return [
    {
      // L'exemple exact du cahier : 75 000 F de vente, 22 500 F de marge, un
      // versement de 10 000 F aujourd'hui → 3 000 F de gain ce jour-là.
      ref: 'ancienne-dette',
      quand: ilYA(26, 11, 30),
      client: 'Kouamé Jean',
      vendeur: 'vendeuse',
      lignes: [
        { produit: 'Sac de ciment 50 kg', qte: 10 },
        { produit: 'Tôle bac alu 3 m', qte: 2 },
      ],
      versements: [{ montant: 10_000, quand: ilYA(0, 8, 45), methode: 'ESPECES' }],
      commentaire: "Vente d'il y a 26 jours, versement de 10 000 F reçu aujourd'hui (ancienne dette)",
    },
    {
      ref: 'jour-payee-1',
      quand: ilYA(0, 9, 15),
      client: 'Aya Bintou',
      vendeur: 'vendeuse',
      lignes: [{ produit: 'Sac de riz 25 kg', qte: 1 }],
      versements: [{ montant: 18_000, quand: ilYA(0, 9, 15), methode: 'ESPECES' }],
      commentaire: "Vente du jour, payée comptant",
    },
    {
      ref: 'jour-partielle',
      quand: ilYA(0, 11, 40),
      client: 'Diallo Mamadou',
      vendeur: 'vendeurBenefice',
      lignes: [
        { produit: 'Carton de savon', qte: 2 },
        { produit: 'Bidon huile 5 L', qte: 2 },
      ],
      versements: [{ montant: 20_000, quand: ilYA(0, 11, 40), methode: 'WAVE' }],
      commentaire: "Vente du jour, payée à moitié",
    },
    {
      ref: 'jour-petite',
      quand: ilYA(0, 16, 5),
      client: 'Client comptant',
      vendeur: 'vendeurBenefice',
      lignes: [{ produit: 'Pack eau minérale', qte: 3 }],
      versements: [{ montant: 7_500, quand: ilYA(0, 16, 5), methode: 'ESPECES' }],
      commentaire: "Vente du jour, payée comptant",
    },
    {
      ref: 'hier-grosse',
      quand: ilYA(1, 10, 20),
      client: 'Traoré Salif',
      vendeur: 'proprietaire',
      lignes: [
        { produit: 'Sac de riz 25 kg', qte: 5 },
        { produit: 'Carton de savon', qte: 2 },
        { produit: 'Sucre 1 kg', qte: 10 },
      ],
      versements: [{ montant: 113_000, quand: ilYA(1, 10, 20), methode: 'VIREMENT' }],
      commentaire: 'Vente d’hier, payée par virement',
    },
    {
      ref: 'hier-credit',
      quand: ilYA(1, 17, 30),
      client: 'Konan Michel',
      vendeur: 'vendeuse',
      lignes: [{ produit: 'Lait en poudre 400 g', qte: 3 }],
      versements: [],
      commentaire: 'Vente d’hier entièrement à crédit, rien encaissé',
    },
    {
      ref: 'j3',
      quand: ilYA(3, 12, 0),
      client: 'Aya Bintou',
      vendeur: 'vendeurBenefice',
      lignes: [{ produit: 'Sac de ciment 50 kg', qte: 5 }],
      versements: [{ montant: 32_500, quand: ilYA(3, 12, 0), methode: 'ORANGE_MONEY' }],
      commentaire: 'Vente dans les 7 derniers jours',
    },
    {
      ref: 'j5-deux-versements',
      quand: ilYA(5, 9, 0),
      client: 'Kouamé Jean',
      vendeur: 'vendeuse',
      lignes: [
        { produit: 'Tôle bac alu 3 m', qte: 2 },
        { produit: 'Carton de savon', qte: 2 },
      ],
      versements: [
        { montant: 30_000, quand: ilYA(5, 9, 0), methode: 'ESPECES' },
        { montant: 25_000, quand: ilYA(1, 15, 0), methode: 'WAVE' },
      ],
      commentaire: 'Vente d’il y a 5 jours, soldée par un 2ᵉ versement reçu hier',
    },
    {
      ref: 'j12-employe-inactif',
      quand: ilYA(12, 14, 15),
      client: 'Diallo Mamadou',
      vendeur: 'vendeurInactif',
      lignes: [{ produit: 'Sac de riz 25 kg', qte: 4 }],
      versements: [{ montant: 72_000, quand: ilYA(12, 14, 15), methode: 'MTN' }],
      commentaire: 'Vente d’un employé depuis désactivé — doit rester comptée',
    },
    {
      ref: 'j20-annulee',
      quand: ilYA(20, 11, 0),
      client: 'Konan Michel',
      vendeur: 'vendeuse',
      lignes: [{ produit: 'Bidon huile 5 L', qte: 3 }],
      versements: [],
      annulee: 'Erreur de saisie',
      commentaire: 'Vente annulée — ne doit compter nulle part',
    },
    {
      ref: 'mois-dernier',
      quand: ilYA(32, 10, 45),
      client: 'Traoré Salif',
      vendeur: 'vendeurBenefice',
      lignes: [
        { produit: 'Sac de ciment 50 kg', qte: 8 },
        { produit: 'Tôle bac alu 3 m', qte: 2 },
      ],
      versements: [{ montant: 82_000, quand: ilYA(32, 10, 45), methode: 'ESPECES' }],
      commentaire: 'Vente du mois dernier',
    },
    {
      ref: 'tres-ancienne',
      quand: ilYA(70, 15, 30),
      client: 'Aya Bintou',
      vendeur: 'vendeuse',
      lignes: [{ produit: 'Carton de savon', qte: 4 }],
      versements: [{ montant: 50_000, quand: ilYA(70, 15, 30), methode: 'ESPECES' }],
      commentaire: 'Vente d’il y a plus de 2 mois (hors « 30 jours »)',
    },
  ];
}

const DEPENSES = [
  { montant: 5_000, categorie: 'Transport', note: 'Taxi livraison marché', quand: ilYA(0, 13, 0) },
  { montant: 150_000, categorie: 'Achat marchandise', note: 'Réappro riz et huile', quand: ilYA(1, 8, 0) },
  { montant: 18_000, categorie: 'Électricité', note: 'Facture CIE', quand: ilYA(4, 9, 30) },
  { montant: 60_000, categorie: 'Loyer', note: 'Loyer boutique', quand: ilYA(23, 9, 0) },
];

// ─────────────── exécution ───────────────

async function main() {
  // 1. Repartir à neuf : la boutique de test est jetable.
  const ancien = await prisma.user.findFirst({
    where: { telephone: TELEPHONES.proprietaire, role: 'OWNER' },
    select: { businessId: true },
  });
  if (ancien) {
    const id = ancien.businessId;
    await prisma.$transaction(async (tx) => {
      await setTenantContext(tx, id);
      await tx.payment.deleteMany({ where: { businessId: id } });
      await tx.cashMovement.deleteMany({ where: { businessId: id } });
      await tx.orderItem.deleteMany({ where: { order: { businessId: id } } });
      await tx.order.deleteMany({ where: { businessId: id } });
      await tx.stockMovement.deleteMany({ where: { businessId: id } });
      await tx.expense.deleteMany({ where: { businessId: id } });
      await tx.dailyStats.deleteMany({ where: { businessId: id } });
      await tx.product.deleteMany({ where: { businessId: id } });
      await tx.customer.deleteMany({ where: { businessId: id } });
      await tx.category.deleteMany({ where: { businessId: id } });
      await tx.auditLog.deleteMany({ where: { businessId: id } });
      await tx.session.deleteMany({ where: { user: { businessId: id } } });
      await tx.onboarding.deleteMany({ where: { user: { businessId: id } } });
      await tx.commercial.deleteMany({ where: { businessId: id } });
      await tx.notification.deleteMany({ where: { businessId: id } });
      await tx.user.deleteMany({ where: { businessId: id } });
      await tx.business.delete({ where: { id } });
    }, { timeout: 30_000 });
    console.log('Ancienne boutique de test supprimée.');
  }

  // 2. La boutique : formule Business (employés illimités) et abonnement actif,
  //    pour qu'aucun quota ni blocage d'essai ne gêne les essais.
  const planBusiness = await prisma.plan.findUnique({ where: { code: 'BUSINESS' } });
  const business = await prisma.business.create({
    data: {
      nom: NOM_BOUTIQUE,
      ville: 'Abidjan',
      pays: 'CI',
      typeActivite: 'COMMERCE',
      statut: 'ACTIF',
      planId: planBusiness?.id ?? null,
      subscriptionEndsAt: new Date(Date.now() + 365 * 24 * 3600 * 1000),
      remiseMaxVendeur: 10,
      cashRegisterMode: 'LIBRE',
    },
  });
  const businessId = business.id;

  // 3. Les cinq comptes. Chacun son numéro et son code : jamais de compte partagé.
  const [hProprio, hGestion, hVendeuse, hVendeurBen, hInactif] = await Promise.all([
    hashPin(CODES.proprietaire),
    hashPin(CODES.gestionnaire),
    hashPin(CODES.vendeuse),
    hashPin(CODES.vendeurBenefice),
    hashPin(CODES.vendeurInactif),
  ]);

  const utilisateurs = {
    proprietaire: await prisma.user.create({
      data: {
        businessId,
        nom: 'Awa Koné',
        telephone: TELEPHONES.proprietaire,
        codeHash: hProprio,
        role: 'OWNER',
        createdAt: ilYA(120, 9, 0),
      },
    }),
    gestionnaire: await prisma.user.create({
      data: {
        businessId,
        nom: 'Ibrahim Traoré',
        telephone: TELEPHONES.gestionnaire,
        codeHash: hGestion,
        role: 'ACCOUNTANT',
        permissions: defaultPermissionsForRole('ACCOUNTANT'),
        createdAt: ilYA(90, 9, 0),
      },
    }),
    vendeuse: await prisma.user.create({
      data: {
        businessId,
        nom: 'Fatou Diallo',
        telephone: TELEPHONES.vendeuse,
        codeHash: hVendeuse,
        role: 'SELLER',
        permissions: defaultPermissionsForRole('SELLER'),
        createdAt: ilYA(75, 9, 0),
      },
    }),
    // Un vendeur à qui le patron a coché « Voir le bénéfice », et rien d'autre :
    // il voit son gain, mais toujours pas le prix d'achat.
    vendeurBenefice: await prisma.user.create({
      data: {
        businessId,
        nom: 'Moussa Bamba',
        telephone: TELEPHONES.vendeurBenefice,
        codeHash: hVendeurBen,
        role: 'SELLER',
        permissions: [...defaultPermissionsForRole('SELLER'), 'VOIR_BENEFICE'],
        createdAt: ilYA(60, 9, 0),
      },
    }),
    vendeurInactif: await prisma.user.create({
      data: {
        businessId,
        nom: "Yao N'Guessan",
        telephone: TELEPHONES.vendeurInactif,
        codeHash: hInactif,
        role: 'SELLER',
        permissions: defaultPermissionsForRole('SELLER'),
        actif: false,
        createdAt: ilYA(50, 9, 0),
      },
    }),
  };

  // 4. Catégories, produits, clients.
  await prisma.$transaction(async (tx) => {
    await setTenantContext(tx, businessId);
    await tx.category.createMany({
      data: [
        { businessId, nom: 'Achat marchandise', type: 'DEPENSE', systeme: true },
        { businessId, nom: 'Transport', type: 'DEPENSE' },
        { businessId, nom: 'Électricité', type: 'DEPENSE' },
        { businessId, nom: 'Loyer', type: 'DEPENSE' },
        { businessId, nom: 'Alimentaire', type: 'PRODUIT' },
        { businessId, nom: 'Matériaux', type: 'PRODUIT' },
      ],
    });
  }, { timeout: 30_000 });

  const categories = await prisma.$transaction(async (tx) => {
    await setTenantContext(tx, businessId);
    return tx.category.findMany({ where: { businessId } });
  });
  const catParNom = new Map(categories.map((c) => [c.nom, c]));
  const catAlimentaire = catParNom.get('Alimentaire')!;
  const catMateriaux = catParNom.get('Matériaux')!;

  await prisma.$transaction(async (tx) => {
    await setTenantContext(tx, businessId);
    await tx.product.createMany({
      data: PRODUITS.map((p) => ({
        businessId,
        nom: p.nom,
        prixAchat: p.prixAchat,
        prixVente: p.prixVente,
        cmp: p.prixAchat,
        stock: p.stock,
        seuilAlerte: 5,
        unite: p.unite,
        categoryId: /ciment|Tôle/.test(p.nom) ? catMateriaux.id : catAlimentaire.id,
        createdAt: ilYA(100, 9, 0),
      })),
    });
    await tx.customer.createMany({
      data: CLIENTS.map((c) => ({
        businessId,
        nom: c.nom,
        telephone: c.telephone,
        createdAt: ilYA(95, 9, 0),
      })),
    });
  }, { timeout: 30_000 });

  const { produits, clients } = await prisma.$transaction(async (tx) => {
    await setTenantContext(tx, businessId);
    return {
      produits: await tx.product.findMany({ where: { businessId } }),
      clients: await tx.customer.findMany({ where: { businessId } }),
    };
  });
  const prodParNom = new Map(produits.map((p) => [p.nom, p]));
  const clientParNom = new Map(clients.map((c) => [c.nom, c]));

  // 5. Les ventes, leurs lignes et leurs versements.
  const ventes = construireVentes();
  const compteurParJour = new Map<string, number>();
  const recap: {
    numero: string;
    quand: Date;
    total: number;
    marge: number;
    encaisse: number;
    encaisseAujourdhui: number;
    statut: PaymentStatus;
    annulee: boolean;
    commentaire: string;
  }[] = [];

  // Pour DailyStats : on agrège au fur et à mesure, exactement comme le serveur
  // le fait (le vendu à la date de la vente, le reçu à la date du versement).
  type Agg = {
    nbCommandes: number;
    totalVendu: number;
    recu: number;
    coutMarchandises: number;
    totalDepenses: number;
    depensesDeductibles: number;
  };
  const parJour = new Map<number, Agg>();
  const agg = (d: Date): Agg => {
    const k = minuit(d).getTime();
    let a = parJour.get(k);
    if (!a) {
      a = { nbCommandes: 0, totalVendu: 0, recu: 0, coutMarchandises: 0, totalDepenses: 0, depensesDeductibles: 0 };
      parJour.set(k, a);
    }
    return a;
  };

  for (const v of ventes) {
    const lignes = v.lignes.map((l) => {
      const p = prodParNom.get(l.produit);
      if (!p) throw new Error(`Produit inconnu dans les données de test : ${l.produit}`);
      return {
        libelle: p.nom,
        qte: l.qte,
        prixUnitaire: p.prixVente,
        coutUnitaire: p.prixAchat,
        totalLigne: p.prixVente * l.qte,
        productId: p.id,
      };
    });
    const total = lignes.reduce((s, l) => s + l.totalLigne, 0);
    const coutTotal = lignes.reduce((s, l) => s + l.coutUnitaire * l.qte, 0);
    const encaisse = v.versements.reduce((s, p) => s + p.montant, 0);
    const statutPaiement: PaymentStatus =
      encaisse >= total ? 'PAYEE' : encaisse > 0 ? 'PARTIELLE' : 'CREDIT';

    const cle = jourCle(v.quand);
    const seq = (compteurParJour.get(cle) ?? 0) + 1;
    compteurParJour.set(cle, seq);
    const numero = `CMD-${cle}-${String(seq).padStart(4, '0')}`;
    const vendeur = utilisateurs[v.vendeur];
    const client = clientParNom.get(v.client);
    if (!client) throw new Error(`Client inconnu dans les données de test : ${v.client}`);

    await prisma.$transaction(async (tx) => {
      await setTenantContext(tx, businessId);
      const order = await tx.order.create({
        data: {
          businessId,
          userId: vendeur.id,
          customerId: client.id,
          clientUuid: `test-${businessId.slice(-6)}-${v.ref}`,
          numero,
          sousTotal: total,
          remiseMontant: 0,
          total,
          coutTotal,
          statutPaiement,
          statut: v.annulee ? 'ANNULEE' : 'VALIDEE',
          motifAnnulation: v.annulee ?? null,
          annuleeParId: v.annulee ? utilisateurs.proprietaire.id : null,
          annuleeLe: v.annulee ? new Date(v.quand.getTime() + 3600_000) : null,
          createdAt: v.quand,
          syncedAt: v.quand,
          items: { create: lignes },
        },
      });

      let reste = total;
      for (const [i, p] of v.versements.entries()) {
        reste -= p.montant;
        await tx.payment.create({
          data: {
            businessId,
            orderId: order.id,
            customerId: client.id,
            clientUuid: `test-${businessId.slice(-6)}-${v.ref}-v${i + 1}`,
            montant: p.montant,
            methode: p.methode,
            // Un versement reçu après le jour de la vente est un remboursement
            // de dette ; celui encaissé à la vente est un paiement de commande.
            type: minuit(p.quand).getTime() > minuit(v.quand).getTime() ? 'REMBOURSEMENT_DETTE' : 'COMMANDE',
            statut: 'VALIDE',
            numero: i + 1,
            resteApres: Math.max(0, reste),
            numeroRecu: `REC-${cle}-${String(seq).padStart(4, '0')}-V${i + 1}`,
            userId: vendeur.id,
            createdAt: p.quand,
          },
        });
      }
    }, { timeout: 30_000 });

    if (!v.annulee) {
      const a = agg(v.quand);
      a.nbCommandes += 1;
      a.totalVendu += total;
      a.coutMarchandises += coutTotal;
      for (const p of v.versements) agg(p.quand).recu += p.montant;
    }

    const aujMinuit = aujourdhui().getTime();
    recap.push({
      numero,
      quand: v.quand,
      total,
      marge: total - coutTotal,
      encaisse,
      encaisseAujourdhui: v.versements
        .filter((p) => minuit(p.quand).getTime() === aujMinuit)
        .reduce((s, p) => s + p.montant, 0),
      statut: statutPaiement,
      annulee: !!v.annulee,
      commentaire: v.commentaire,
    });
  }

  // 6. Les dépenses.
  await prisma.$transaction(async (tx) => {
    await setTenantContext(tx, businessId);
    for (const [i, d] of DEPENSES.entries()) {
      const cat = catParNom.get(d.categorie);
      if (!cat) throw new Error(`Catégorie de dépense inconnue : ${d.categorie}`);
      await tx.expense.create({
        data: {
          businessId,
          userId: utilisateurs.proprietaire.id,
          clientUuid: `test-${businessId.slice(-6)}-dep-${i + 1}`,
          montant: d.montant,
          categoryId: cat.id,
          note: d.note,
          methode: 'ESPECES',
          date: d.quand,
          createdAt: d.quand,
        },
      });
      const a = agg(d.quand);
      a.totalDepenses += d.montant;
      // « Achat marchandise » ne se retranche pas du gain : la marchandise est
      // déjà comptée dans le coût des ventes.
      if (d.categorie !== 'Achat marchandise') a.depensesDeductibles += d.montant;
    }
  }, { timeout: 30_000 });

  // 7. DailyStats, aux mêmes formules que le serveur.
  const jours = [...parJour.entries()].sort((a, b) => a[0] - b[0]);
  let creances = 0;
  await prisma.$transaction(async (tx) => {
    await setTenantContext(tx, businessId);
    for (const [ts, a] of jours) {
      const aCredit = a.totalVendu - a.recu;
      creances += aCredit;
      await tx.dailyStats.create({
        data: {
          businessId,
          date: new Date(ts),
          nbCommandes: a.nbCommandes,
          totalVendu: a.totalVendu,
          recu: a.recu,
          aCredit,
          coutMarchandises: a.coutMarchandises,
          margeBrute: a.totalVendu - a.coutMarchandises,
          totalDepenses: a.totalDepenses,
          gagne: a.totalVendu - a.coutMarchandises - a.depensesDeductibles,
          creancesTotales: Math.max(0, creances),
        },
      });
    }
  }, { timeout: 30_000 });

  // ─────────────── récapitulatif lisible ───────────────
  const jourCourant = parJour.get(aujourdhui().getTime());
  console.log('');
  console.log('='.repeat(64));
  console.log(`  ${NOM_BOUTIQUE}  (businessId ${businessId})`);
  console.log('='.repeat(64));
  console.log('');
  console.log('  COMPTES  (chacun son numéro, chacun son code)');
  console.log('  ─────────────────────────────────────────────');
  console.log(`  Propriétaire   Awa Koné          ${TELEPHONES.proprietaire}  code ${CODES.proprietaire}`);
  console.log(`  Gestionnaire   Ibrahim Traoré    ${TELEPHONES.gestionnaire}  code ${CODES.gestionnaire}`);
  console.log(`  Vendeuse       Fatou Diallo      ${TELEPHONES.vendeuse}  code ${CODES.vendeuse}`);
  console.log(`  Vendeur (+bénéfice) Moussa Bamba ${TELEPHONES.vendeurBenefice}  code ${CODES.vendeurBenefice}`);
  console.log(`  Vendeur désactivé Yao N'Guessan  ${TELEPHONES.vendeurInactif}  code ${CODES.vendeurInactif}  (connexion refusée)`);
  console.log('');
  console.log("  CE QUE L'ÉCRAN D'ACCUEIL DOIT AFFICHER AUJOURD'HUI");
  console.log('  ──────────────────────────────────────────────────');
  // « Total vendu » de l'accueil = la somme des versements reçus aujourd'hui,
  // ceux faits à la vente comme ceux qui soldent une vieille dette.
  console.log(`  Total vendu  ${fmt(jourCourant?.recu ?? 0)}   (${jourCourant?.nbCommandes ?? 0} ventes du jour)`);
  console.log('');
  const anciennes = recap.filter(
    (r) => !r.annulee && r.encaisseAujourdhui > 0 && minuit(r.quand).getTime() < aujourdhui().getTime()
  );
  for (const r of anciennes) {
    console.log(`  Dont ${fmt(r.encaisseAujourdhui)} versés aujourd'hui sur ${r.numero},`);
    console.log(`    une vente du ${r.quand.toLocaleDateString('fr-FR')} de ${fmt(r.total)} prise à crédit.`);
  }
  console.log('');
  console.log(`  Dépenses du jour : ${fmt(jourCourant?.totalDepenses ?? 0)}`);
  console.log('');
  console.log('  VENTES POSÉES');
  console.log('  ─────────────');
  for (const r of recap) {
    const d = r.quand.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' });
    const etat = r.annulee ? 'ANNULÉE' : r.statut;
    console.log(
      `  ${d}  ${r.numero}  vendu ${fmt(r.total).padStart(11)}  encaissé ${fmt(r.encaisse).padStart(11)}  ${etat}`
    );
    console.log(`        ${r.commentaire}`);
  }
  console.log('');
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
