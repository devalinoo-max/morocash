import React from 'react';
import { PLANS, TRIAL_DAYS, getSavings } from '../../data/plans';
import { PlanRowLink } from './buttons';

const prix = (n: number) => n.toLocaleString('fr-FR').replace(/\s/g, ' ');

const LIGNES = [
  { nom: 'Essai', prix: `0 F · ${TRIAL_DAYS} jours`, pourQui: 'Tout ce qui est dans Solo, sans carte bancaire.', label: "Choisir l'essai gratuit", fort: false },
  { nom: 'Solo', prix: `${prix(PLANS.SOLO.prixMensuel)} F / mois`, pourQui: `${PLANS.SOLO.baseline}. ${PLANS.SOLO.maxUsers} employés, ${prix(PLANS.SOLO.maxCommandesMois)} commandes par mois.`, label: 'Choisir la formule Solo', fort: false },
  { nom: 'Business', prix: `${prix(PLANS.BUSINESS.prixMensuel)} F / mois`, pourQui: `${PLANS.BUSINESS.baseline}. Employés et commandes illimités.`, label: 'Choisir la formule Business', fort: true },
];

/** Tarifs en lignes, une ligne par formule (board-05, partie basse). Prix lus dans data/plans.ts. */
export const Tarifs: React.FC = () => (
  <section id="tarifs" className="px-5 md:px-10 pb-28 md:pb-40 scroll-mt-24">
    <div className="max-w-[1280px] mx-auto">
      <p className="mono text-[12px] tracking-[0.22em] text-[var(--saffron)]">TARIFS</p>
      <h2 className="display text-[clamp(2.75rem,6vw,5.5rem)] mt-5 max-w-[14ch]">Trois formules, aucune surprise</h2>

      <div className="mt-14 border-t border-[var(--line)]">
        {LIGNES.map((l) => (
          <div
            key={l.nom}
            className={`lv3-row relative grid grid-cols-1 md:grid-cols-[1.1fr_1.2fr_1.6fr_auto] items-center gap-x-8 gap-y-2 px-5 md:px-8 py-8 border-b border-[var(--line)] ${l.fort ? 'bg-[var(--surface)]' : ''}`}
          >
            <h3 className="display text-[clamp(2.5rem,4.6vw,3.75rem)]">{l.nom}</h3>
            <p className="mono text-[clamp(1.15rem,1.8vw,1.5rem)]">{l.prix}</p>
            <p className="text-[var(--muted)] max-w-[44ch]">{l.pourQui}</p>
            <div className="md:justify-self-end mt-2 md:mt-0">
              <PlanRowLink label={l.label} />
            </div>
          </div>
        ))}
      </div>

      <p className="mono text-[13px] text-[var(--muted)] mt-6">
        Sur 12 mois : Solo {prix(PLANS.SOLO.prix.ANNUEL)} F, Business {prix(PLANS.BUSINESS.prix.ANNUEL)} F. Tu économises{' '}
        {prix(getSavings('SOLO', 'ANNUEL'))} F et {prix(getSavings('BUSINESS', 'ANNUEL'))} F.
      </p>
    </div>
  </section>
);
