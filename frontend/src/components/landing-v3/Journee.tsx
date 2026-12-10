import React from 'react';

const ETAPES = [
  {
    icone: '/assets/v3/icons/matin.png',
    moment: 'Le matin',
    heure: '7 h',
    titre: 'Tu ouvres ta caisse',
    texte: 'Tu notes ton fond de caisse. MoroCash sait déjà ce qu’il te reste en stock.',
  },
  {
    icone: '/assets/v3/icons/vente.png',
    moment: 'Pendant la journée',
    heure: '12 h',
    titre: 'Tu vends en 10 secondes',
    texte: 'Le stock baisse tout seul, le reçu part sur WhatsApp, les crédits sont notés.',
  },
  {
    icone: '/assets/v3/icons/benefice.png',
    moment: 'Le soir',
    heure: '20 h',
    titre: 'Tu sais ce que tu as gagné',
    texte: 'Ventes moins achats et dépenses : ton vrai bénéfice du jour, sans calcul.',
  },
];

/** Frise horizontale en trois temps (board-03). Sur mobile, la frise devient verticale. */
export const Journee: React.FC = () => (
  <section className="px-5 md:px-10 py-28 md:py-40">
    <div className="max-w-[1280px] mx-auto">
      <h2 className="display text-[clamp(2.75rem,6vw,5.5rem)] max-w-[11ch]">Ta journée avec MoroCash</h2>

      <ol className="relative mt-16 md:mt-24 grid grid-cols-1 md:grid-cols-3 gap-14 md:gap-10 pl-8 md:pl-0">
        <span aria-hidden className="absolute bg-[var(--saffron)] left-[7px] top-0 bottom-0 w-px md:left-[-2.5rem] md:right-[-2.5rem] md:top-[92px] md:bottom-auto md:w-auto md:h-px" />
        {ETAPES.map((e) => (
          <li key={e.moment} className="relative md:text-center">
            <img src={e.icone} alt="" width={64} height={64} className="w-14 h-14 md:mx-auto" />
            <span
              aria-hidden
              className="absolute -left-8 top-5 md:static md:block md:mx-auto md:mt-4 w-[15px] h-[15px] rounded-full border-2 border-[var(--saffron)] bg-[var(--bg)]"
            />
            <p className="font-bold text-[var(--saffron)] mt-5">{e.moment}</p>
            <p className="mono text-[clamp(2.75rem,5vw,4rem)] leading-none mt-3">{e.heure}</p>
            <h3 className="font-bold text-[22px] mt-5">{e.titre}</h3>
            <p className="text-[var(--muted)] mt-2 max-w-[34ch] md:mx-auto">{e.texte}</p>
          </li>
        ))}
      </ol>
    </div>
  </section>
);
