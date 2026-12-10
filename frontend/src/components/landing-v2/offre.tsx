import { createContext, useContext } from 'react';
import { PLANS, TRIAL_DAYS } from '../../data/plans';

/**
 * Offre irrésistible (page /v4). TOUS les engagements commerciaux sont ici,
 * en un seul endroit : à valider par MoroCash avant toute mise en ligne
 * (garantie, bonus et leur valeur, date du prix fondateur).
 */

/** Activée seulement sur /v4 ; la page d'accueil reste sans ces sections. */
export const OffreContext = createContext(false);
export const useOffre = () => useContext(OffreContext);

export const GARANTIE = {
  nom: 'Garantie « argent retrouvé »',
  court: `Garantie ${TRIAL_DAYS} jours : argent retrouvé ou mois remboursé`,
  texte: `Si, après ${TRIAL_DAYS} jours, MoroCash ne t'a pas fait retrouver au moins un crédit oublié ou repérer un produit qui te fait perdre de l'argent, ton premier mois payé est remboursé. Un message WhatsApp suffit. Sans justification.`,
};

/** Bonus de démarrage, avec la valeur affichée (prix que coûterait le service seul). */
export const BONUS = [
  { titre: 'Tes reçus imprimés ou envoyés sur WhatsApp', detail: 'Ton client reçoit un vrai reçu à ton nom. Il te fait plus confiance et il revient.', valeur: 10000 },
  { titre: 'On relance les clients qui te doivent', detail: 'MoroCash leur envoie un rappel poli sur WhatsApp. Ton argent rentre, et tu n’as rien à réclamer toi-même.', valeur: 15000 },
  { titre: 'Ton stock se compte tout seul', detail: 'Chaque vente sort du stock. Tu reçois une alerte avant la rupture.', valeur: 10000 },
  { titre: 'Ton carnet de clients toujours avec toi', detail: 'Noms, numéros, achats et dettes de chaque client. Tout est rangé et rien ne se perd, même si tu changes de téléphone.', valeur: 10000 },
  { titre: 'Tes meilleurs produits', detail: 'Tu vois ce qui part le plus et ce qui dort dans le stock.', valeur: 5000 },
  { titre: 'Tes chiffres en fichier Excel', detail: 'Tu les télécharges en un clic pour ton comptable ou ta banque.', valeur: 5000 },
] as const;

export const PRIX_FONDATEUR = {
  dateLimite: '31 janvier 2027',
  texte: 'Prix fondateur : inscris-toi avant le 31 janvier 2027, ton prix mensuel ne bougera jamais, même quand les tarifs augmenteront.',
};

export const VALEUR_MOIS = PLANS.SOLO.prixMensuel;
export const VALEUR_TOTALE = VALEUR_MOIS + BONUS.reduce((t, b) => t + b.valeur, 0);

export const prixF = (n: number) => `${n.toLocaleString('fr-FR').replace(/\s/g, ' ')} F`;
