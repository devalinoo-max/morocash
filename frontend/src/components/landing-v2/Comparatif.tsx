import React from 'react';
import { Check, X } from 'lucide-react';

type Ton = 'bien' | 'mal' | 'neutre';
type Case = { texte: string; ton: Ton };
const c = (texte: string, ton: Ton = 'neutre'): Case => ({ texte, ton });

const LIGNES: { label: string; cahier: Case; excel: Case; morocash: Case }[] = [
  { label: 'Enregistrer une vente en 10 secondes', cahier: c('Oui', 'bien'), excel: c('Non', 'mal'), morocash: c('Oui', 'bien') },
  { label: 'Alerte quand un produit va manquer', cahier: c('Non', 'mal'), excel: c('Non', 'mal'), morocash: c('Automatique', 'bien') },
  { label: 'Cacher le bénéfice aux employés', cahier: c('Non', 'mal'), excel: c('Non', 'mal'), morocash: c('Oui', 'bien') },
  { label: 'Relancer une dette en 1 clic sur WhatsApp', cahier: c('Non', 'mal'), excel: c('Non', 'mal'), morocash: c('Oui', 'bien') },
  { label: 'Marcher sans internet', cahier: c('Oui', 'bien'), excel: c('Oui', 'bien'), morocash: c('Oui', 'bien') },
  { label: 'Survivre au vol, au feu, à la pluie', cahier: c('Non', 'mal'), excel: c('Si sauvegardé'), morocash: c('Oui', 'bien') },
  { label: 'Envoyer un reçu au client', cahier: c('Non', 'mal'), excel: c('Non', 'mal'), morocash: c('Sur WhatsApp', 'bien') },
  { label: 'Connaître son bénéfice chaque soir', cahier: c('Non', 'mal'), excel: c('Si tu sais faire'), morocash: c('Chaque soir', 'bien') },
  { label: 'Savoir qui doit, et depuis quand', cahier: c('Si tu y penses'), excel: c('À la main'), morocash: c('Toujours à jour', 'bien') },
];

const Valeur: React.FC<{ v: Case; bande?: boolean }> = ({ v, bande }) => {
  if (v.texte === 'Oui') {
    return <Check className={`w-5 h-5 mx-auto ${bande ? 'text-white' : 'text-[var(--green)]'}`} strokeWidth={3} aria-label="Oui" />;
  }
  if (v.texte === 'Non') {
    return <X className="w-4 h-4 mx-auto text-[var(--muted)]" strokeWidth={2.5} aria-label="Non" />;
  }
  return <span className={`mono text-[13px] ${bande ? 'text-white' : 'text-[var(--muted)]'}`}>{v.texte}</span>;
};

/** Tableau éditorial à filets, colonne MoroCash en bande violette (board-02). */
export const Comparatif: React.FC = () => (
  <section id="comparatif" className="px-5 md:px-10 py-24 md:py-32 bg-[var(--bg-alt)] border-y border-[var(--line)] scroll-mt-[76px]">
    <div className="max-w-[1240px] mx-auto overflow-x-auto">
      <div className="min-w-[680px] grid grid-cols-[minmax(0,1.9fr)_1fr_1fr_1.15fr]">
        <div className="pb-6 pr-6 self-end">
          <p className="kicker mb-4">Comparatif honnête</p>
          <h2 className="display text-[clamp(2rem,4.4vw,3.25rem)]">
            Cahier, Excel ou <span className="accent">MoroCash</span> ?
          </h2>
        </div>
        <div className="self-end pb-6 text-center font-extrabold text-[19px] text-[var(--muted)]">Cahier</div>
        <div className="self-end pb-6 text-center font-extrabold text-[19px] text-[var(--muted)]">Excel</div>
        <div className="bg-[var(--violet)] rounded-t-[var(--radius)] flex items-end justify-center pb-6 pt-10 font-extrabold text-[21px] text-white">
          MoroCash
        </div>

        {LIGNES.map((l, i) => {
          const dernier = i === LIGNES.length - 1;
          const filet = 'border-t border-[var(--line)]';
          return (
            <React.Fragment key={l.label}>
              <div className={`${filet} py-4 pr-6 font-semibold text-[16px]`}>{l.label}</div>
              <div className={`${filet} py-4 flex items-center justify-center text-center`}>
                <Valeur v={l.cahier} />
              </div>
              <div className={`${filet} py-4 flex items-center justify-center text-center`}>
                <Valeur v={l.excel} />
              </div>
              <div
                className={`bg-[var(--violet)] border-t border-white/15 py-4 flex items-center justify-center text-center ${dernier ? 'rounded-b-[var(--radius)] pb-6' : ''}`}
              >
                <Valeur v={l.morocash} bande />
              </div>
            </React.Fragment>
          );
        })}
      </div>
    </div>
  </section>
);
