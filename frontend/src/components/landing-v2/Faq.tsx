import React from 'react';
import { TRIAL_DAYS } from '../../data/plans';
import { FaqToggle, WhatsAppLink } from './buttons';
import { Apparait } from './anim';
import { GARANTIE, PRIX_FONDATEUR, useOffre } from './offre';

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

const QUESTIONS_OFFRE = [
  { q: 'Comment marche la garantie ?', r: GARANTIE.texte },
  { q: 'Le prix fondateur, c’est quoi ?', r: PRIX_FONDATEUR.texte },
];

/** Questions franches : titre et aide WhatsApp à gauche, accordéon à droite. */
export const Faq: React.FC = () => {
  const offre = useOffre();
  const questions = offre ? [...QUESTIONS_OFFRE, ...QUESTIONS] : QUESTIONS;
  return (
  <section className="px-5 md:px-10 py-24 md:py-32">
    <div className="max-w-[1240px] mx-auto grid grid-cols-1 lg:grid-cols-[0.8fr_1.2fr] gap-12 lg:gap-20">
      <Apparait>
        <p className="kicker">Questions fréquentes</p>
        <h2 className="display text-[clamp(2.1rem,4.4vw,3.5rem)] mt-4">
          Questions <span className="accent">franches</span>.
        </h2>
        <p className="text-[var(--muted)] mt-6 max-w-[34ch]">Une autre question ? Écris-nous directement, on répond sur WhatsApp.</p>
        <p className="mt-4 inline-block rounded-xl bg-[#0b0b12] px-4 py-2.5">
          <WhatsAppLink />
        </p>
        <div className="relative mt-10 w-[260px] md:w-[300px] aspect-square rounded-full bg-[var(--disc)] overflow-hidden">
          <img
            src="/assets/v2/il-faq.webp"
            width={730}
            height={1019}
            alt="Illustration : une commerçante en pagne violet lit un message sur son téléphone en souriant"
            loading="lazy"
            decoding="async"
            className="absolute left-1/2 -translate-x-1/2 top-[8%] w-[78%] h-auto"
          />
        </div>
      </Apparait>

      <Apparait delai={0.08} className="space-y-3">
        {questions.map((item, i) => (
          <details key={item.q} className="panel px-6" open={i === 0}>
            <summary className="flex items-center justify-between gap-6 py-5 text-[18px] font-bold">
              {item.q}
              <FaqToggle />
            </summary>
            <p className="text-[var(--muted)] pb-6 -mt-1 max-w-[60ch]">{item.r}</p>
          </details>
        ))}
      </Apparait>
    </div>
  </section>
);
};
