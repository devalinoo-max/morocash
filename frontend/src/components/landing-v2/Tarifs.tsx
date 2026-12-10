import React, { useState } from 'react';
import { Check } from 'lucide-react';
import { PLANS, TRIAL_DAYS, getSavings } from '../../data/plans';
import { PeriodToggle, PlanButton } from './buttons';
import { Apparait } from './anim';
import { PRIX_FONDATEUR, useOffre } from './offre';

const prix = (n: number) => n.toLocaleString('fr-FR').replace(/\s/g, ' ');

const Liste: React.FC<{ items: readonly string[] }> = ({ items }) => (
  <ul className="mt-7 mb-9 space-y-3 text-[15px]">
    {items.map((f) => (
      <li key={f} className="flex gap-3">
        <span className="grid place-items-center w-5 h-5 mt-0.5 shrink-0 rounded-full bg-[var(--green)] text-[#06140d]">
          <Check className="w-3 h-3" strokeWidth={3.5} aria-hidden />
        </span>
        <span>{f}</span>
      </li>
    ))}
  </ul>
);

const Prix: React.FC<{ montant: number; periode: string }> = ({ montant, periode }) => (
  <p className="mt-6 flex items-baseline gap-2 flex-wrap">
    <span className="mono text-[44px] leading-none">{prix(montant)}</span>
    <span className="mono text-[18px]">F</span>
    <span className="text-[14px] text-[var(--muted)]">{periode}</span>
  </p>
);

const NOMS = { SOLO: 'Solo', BUSINESS: 'Business' } as const;

/** Tarifs en francs CFA, durée 1 mois ou 12 mois. Prix lus dans data/plans.ts. */
export const Tarifs: React.FC = () => {
  const [annuel, setAnnuel] = useState(false);
  const offre = useOffre();
  const periode = annuel ? 'ANNUEL' : 'MENSUEL';
  const libelle = annuel ? '/ 12 mois' : '/ mois';
  const formules = [
    { plan: PLANS.SOLO, phare: false },
    { plan: PLANS.BUSINESS, phare: true },
  ];

  return (
    <section id="tarifs" className="px-5 md:px-10 py-24 md:py-32 scroll-mt-[76px]">
      <div className="max-w-[1240px] mx-auto">
        <Apparait className="text-center">
          <p className="kicker">Tarifs</p>
          <h2 className="display text-[clamp(2.1rem,4.4vw,3.5rem)] mt-4">
            Un tarif clair, en <span className="accent">francs CFA</span>.
          </h2>
          <div className="mt-8 flex flex-col items-center gap-3">
            <PeriodToggle annuel={annuel} onChange={setAnnuel} />
            <p className="text-[14px] text-[var(--green-text)] font-bold">Sur 12 mois, deux mois sont offerts.</p>
          </div>
        </Apparait>

        {offre ? (
          <Apparait className="mt-10 rounded-[var(--radius)] bg-[var(--violet)] text-white px-6 py-4 text-center font-bold text-[16px]">
            {PRIX_FONDATEUR.texte}
          </Apparait>
        ) : null}

        <div className="mt-12 grid grid-cols-1 md:grid-cols-3 gap-5 items-stretch">
          <Apparait className="panel p-7 md:p-8 flex flex-col">
            <h3 className="font-extrabold text-[22px]">Essai</h3>
            <p className="text-[15px] text-[var(--muted)] mt-1">Pour essayer sur ta vraie caisse.</p>
            <Prix montant={0} periode={`/ ${TRIAL_DAYS} jours`} />
            <p className="h-5 mt-2" aria-hidden />
            <Liste items={['Tout ce que fait la formule Solo', 'Sans carte bancaire', 'Tu choisis ta formule ensuite']} />
            <div className="mt-auto">
              <PlanButton label="Commencer l'essai gratuit">Commencer l&apos;essai</PlanButton>
            </div>
          </Apparait>

          {formules.map(({ plan, phare }, i) => {
            const economie = getSavings(plan.id, 'ANNUEL');
            const nom = NOMS[plan.id];
            return (
              <Apparait
                key={plan.id}
                delai={(i + 1) * 0.08}
                className={`panel p-7 md:p-8 flex flex-col relative ${phare ? 'border-[1.5px] !border-[var(--violet)] shadow-[var(--card-shadow)]' : ''}`}
              >
                {phare ? (
                  <span className="absolute -top-3.5 left-7 rounded-full bg-[var(--violet)] text-white text-[12px] font-bold px-3 py-1">
                    Le plus complet
                  </span>
                ) : null}
                <h3 className="font-extrabold text-[22px]">{nom}</h3>
                <p className="text-[15px] text-[var(--muted)] mt-1">{plan.baseline}.</p>
                <Prix montant={plan.prix[periode]} periode={libelle} />
                <p className="text-[13px] text-[var(--green-text)] font-bold mt-2 h-5">
                  {annuel && economie > 0 ? `Tu économises ${prix(economie)} F` : ''}
                </p>
                <Liste items={plan.features.slice(0, 6)} />
                <div className="mt-auto">
                  <PlanButton tone={phare ? 'plein' : 'contour'} label={`Choisir la formule ${nom}`} />
                </div>
              </Apparait>
            );
          })}
        </div>
      </div>
    </section>
  );
};
