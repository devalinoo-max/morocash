import React from 'react';
import { TRIAL_DAYS } from '../../data/plans';
import { Apparait } from './anim';

const CHIFFRES = [
  { valeur: '10', unite: 's', legende: 'pour enregistrer une vente' },
  { valeur: '3', unite: 'min', legende: 'pour être prêt à vendre' },
  { valeur: '0', unite: 'F', legende: `pendant ${TRIAL_DAYS} jours d'essai` },
  { valeur: '0', unite: '', legende: 'carte bancaire demandée' },
];

/** Quatre chiffres géants séparés par des filets. */
export const Chiffres: React.FC = () => (
  <section aria-label="MoroCash en chiffres" className="px-5 md:px-10 py-20 md:py-28">
    <ul className="max-w-[1240px] mx-auto grid grid-cols-2 lg:grid-cols-4 gap-y-12">
      {CHIFFRES.map((c, i) => (
        <li key={c.legende} className={`px-4 lg:px-8 ${i % 2 === 1 ? 'border-l border-[var(--line)]' : ''} ${i === 2 ? 'lg:border-l lg:border-[var(--line)]' : ''}`}>
          <Apparait delai={i * 0.06}>
            <p className="display leading-none text-[clamp(3.5rem,8vw,7rem)]">
              {c.valeur}
              {c.unite ? <span className="text-[0.4em] ml-2 text-[var(--violet-text)]">{c.unite}</span> : null}
            </p>
            <p className="text-[15px] text-[var(--muted)] mt-4 max-w-[20ch]">{c.legende}</p>
          </Apparait>
        </li>
      ))}
    </ul>
  </section>
);
