import React from 'react';
import { TRIAL_DAYS } from '../../data/plans';
import { FaqToggle } from './buttons';

const QUESTIONS = [
  {
    q: 'Et si internet coupe ?',
    r: 'Tu continues à vendre. Tout s’enregistre sur ton téléphone et se synchronise dès que le réseau revient.',
  },
  {
    q: 'Mes employés vont voir mon bénéfice ?',
    r: 'Non. Tu choisis ce que chacun voit. Ton vendeur encaisse sans voir tes prix d’achat ni ton bénéfice.',
  },
  {
    q: 'Je dois payer pour essayer ?',
    r: `Non. ${TRIAL_DAYS} jours gratuits, sans carte bancaire. Tu choisis ta formule ensuite.`,
  },
  {
    q: 'Et si j’arrête de payer ?',
    r: 'Tes données restent à toi. Tu exportes tout en Excel ou PDF, et tu gardes un accès en lecture seule.',
  },
  {
    q: 'Ça marche dans mon pays ?',
    r: 'Côte d’Ivoire, Sénégal, Burkina Faso et Mali. Le Bénin et le Togo arrivent bientôt.',
  },
];

/** Accordéon de questions franches (board-06, partie haute), sur le vert de la page. */
export const Faq: React.FC = () => (
  <section className="px-5 md:px-10 pb-28 md:pb-40">
    <div className="max-w-[900px] mx-auto">
      <h2 className="display text-[clamp(2.5rem,5vw,4.25rem)]">Questions franches</h2>
      <div className="mt-10 border-t border-[var(--line)]">
        {QUESTIONS.map((item, i) => (
          <details key={item.q} className="border-b border-[var(--line)] group" open={i === 0}>
            <summary className="flex items-center justify-between gap-6 py-6 text-[19px] font-semibold">
              {item.q}
              <FaqToggle />
            </summary>
            <p className="text-[var(--muted)] pb-7 -mt-1 max-w-[60ch]">{item.r}</p>
          </details>
        ))}
      </div>
    </div>
  </section>
);
