import React, { useId, useState } from 'react';
import { PLANS } from '../../data/plans';
import { Apparait } from './anim';
import { prixF } from './offre';

const Curseur: React.FC<{
  label: string;
  valeur: number;
  min: number;
  max: number;
  pas: number;
  affichage: string;
  onChange: (v: number) => void;
}> = ({ label, valeur, min, max, pas, affichage, onChange }) => {
  const id = useId();
  return (
    <div>
      <div className="flex items-baseline justify-between gap-4">
        <label htmlFor={id} className="font-bold text-[16px]">
          {label}
        </label>
        <output htmlFor={id} className="mono whitespace-nowrap text-[20px] text-[var(--violet-text)]">
          {affichage}
        </output>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={pas}
        value={valeur}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full mt-3 accent-[var(--violet)] h-2 cursor-pointer"
      />
    </div>
  );
};

/** Ce que te coûte le cahier : deux curseurs, la perte d'une année face au prix de MoroCash. */
export const CoutCahier: React.FC = () => {
  const [credits, setCredits] = useState(2);
  const [montant, setMontant] = useState(15000);
  const perteAn = credits * montant * 12;
  const prixAn = PLANS.SOLO.prix.ANNUEL;
  const joursPourRembourser = perteAn > 0 ? Math.max(1, Math.ceil(prixAn / (perteAn / 365))) : null;

  return (
    <section className="px-5 md:px-10 py-24 md:py-32">
      <div className="max-w-[1240px] mx-auto">
        <Apparait className="max-w-[760px]">
          <p className="kicker">Fais le calcul</p>
          <h2 className="display text-[clamp(2.1rem,4.4vw,3.5rem)] mt-4">
            Ce que ton cahier te <span className="accent">coûte vraiment</span>.
          </h2>
          <p className="text-[18px] text-[var(--muted)] mt-5 max-w-[52ch]">
            Bouge les curseurs avec tes vrais chiffres. Un seul crédit oublié de <span className="whitespace-nowrap">60 000 F</span>, c&apos;est déjà six mois de MoroCash.
          </p>
        </Apparait>

        <Apparait className="mt-12 grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="panel p-7 md:p-9 space-y-9">
            <Curseur
              label="Crédits oubliés par mois"
              valeur={credits}
              min={0}
              max={10}
              pas={1}
              affichage={String(credits)}
              onChange={setCredits}
            />
            <Curseur
              label="Montant moyen d'un crédit"
              valeur={montant}
              min={2000}
              max={100000}
              pas={1000}
              affichage={prixF(montant)}
              onChange={setMontant}
            />
            <p className="text-[14px] text-[var(--muted)]">
              Sans compter le stock qui manque, les produits vendus à perte et le cahier perdu.
            </p>
          </div>

          <div className="rounded-[var(--radius)] bg-[var(--disc)] p-7 md:p-9 flex flex-col justify-between gap-8" aria-live="polite">
            <div>
              <p className="font-bold text-[16px]">Avec ton cahier, tu perds environ</p>
              <p className="display text-[clamp(2.6rem,6vw,4.5rem)] mt-2 leading-none">
                {prixF(perteAn)}
                <span className="text-[0.4em] text-[var(--muted)] ml-2 tracking-normal font-medium">par an</span>
              </p>
            </div>
            <div className="border-t border-[var(--line)] pt-6 grid grid-cols-2 gap-6">
              <div>
                <p className="text-[14px] text-[var(--muted)]">MoroCash Solo, 12 mois</p>
                <p className="mono whitespace-nowrap text-[24px] mt-1">{prixF(prixAn)}</p>
              </div>
              <div>
                <p className="text-[14px] text-[var(--muted)]">Remboursé en</p>
                <p className="mono whitespace-nowrap text-[24px] mt-1 text-[var(--green-text)]">
                  {joursPourRembourser ? `${joursPourRembourser} jours` : '—'}
                </p>
              </div>
            </div>
          </div>
        </Apparait>
      </div>
    </section>
  );
};
