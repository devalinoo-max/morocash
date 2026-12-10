import React from 'react';

const METIERS = [
  {
    src: '/assets/v3/metier-vendeuse.webp',
    alt: 'Vendeuse ivoirienne qui prend une commande sur son téléphone devant ses vêtements',
    titre: 'La vendeuse WhatsApp',
    texte: 'Le message du client devient une vente et un reçu.',
    decalage: 'md:mt-0',
  },
  {
    src: '/assets/v3/metier-boutiquier.webp',
    alt: 'Boutiquier bras croisés derrière le comptoir de son alimentation',
    titre: 'Le boutiquier',
    texte: 'Ton vendeur encaisse sans voir ton bénéfice.',
    decalage: 'md:mt-28',
  },
  {
    src: '/assets/v3/metier-couturiere.webp',
    alt: 'Couturière qui coud un pagne à sa machine dans son atelier',
    titre: 'La couturière',
    texte: 'Tes services se comptent comme des produits.',
    decalage: 'md:mt-14',
  },
];

/** Galerie de 3 grands portraits 4:5 décalés en hauteur (board-04). Sur mobile, défilement horizontal. */
export const Metiers: React.FC = () => (
  <section className="py-28 md:py-40">
    <h2 className="display text-[clamp(3rem,9vw,8.5rem)] text-center px-5">Fait pour ton métier</h2>
    <ul className="mt-14 md:mt-20 flex md:grid md:grid-cols-3 gap-5 md:gap-8 overflow-x-auto md:overflow-visible snap-x snap-mandatory px-5 md:px-10 max-w-[1280px] mx-auto pb-2">
      {METIERS.map((m) => (
        <li key={m.titre} className={`shrink-0 w-[78vw] md:w-auto snap-start ${m.decalage}`}>
          <img src={m.src} alt={m.alt} width={900} height={1122} loading="lazy" className="w-full aspect-[4/5] object-cover" />
          <h3 className="display text-[clamp(1.75rem,2.6vw,2.25rem)] mt-5">{m.titre}</h3>
          <p className="text-[var(--muted)] mt-1">{m.texte}</p>
        </li>
      ))}
    </ul>
  </section>
);
