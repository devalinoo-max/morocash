import React from 'react';
import { Check, Gift, ShieldCheck } from 'lucide-react';
import { TRIAL_DAYS } from '../../data/plans';
import { HeroCTA } from './buttons';
import { Apparait } from './anim';
import { BONUS, GARANTIE, VALEUR_MOIS, VALEUR_TOTALE, prixF } from './offre';

/** Pile de valeur (« tout ce que tu reçois ») : MoroCash + bonus + garantie, face au prix d'aujourd'hui. */
export const OffreDemarrage: React.FC = () => (
  <section id="offre" className="px-5 md:px-10 py-24 md:py-32 bg-[var(--bg-alt)] border-y border-[var(--line)] scroll-mt-[76px]">
    <div className="max-w-[1000px] mx-auto">
      <Apparait className="text-center">
        <p className="kicker">L&apos;offre de démarrage</p>
        <h2 className="display text-[clamp(2.1rem,4.4vw,3.5rem)] mt-4">
          Tout ce que tu reçois <span className="accent">en t&apos;inscrivant</span>.
        </h2>
      </Apparait>

      <Apparait className="panel mt-12 overflow-hidden shadow-[var(--card-shadow)]">
        <ul className="divide-y divide-[var(--line)]">
          <li className="flex items-start justify-between gap-3 md:gap-6 p-6 md:px-9">
            <div className="flex gap-3 md:gap-4 min-w-0">
              <span className="grid place-items-center w-9 h-9 shrink-0 rounded-full bg-[var(--violet)] text-white">
                <Check className="w-4 h-4" strokeWidth={3} aria-hidden />
              </span>
              <div className="min-w-0">
                <p className="font-extrabold text-[18px]">La caisse MoroCash pendant {TRIAL_DAYS} jours</p>
                <p className="text-[15px] text-[var(--muted)] mt-1">Tu notes chaque vente en 2 secondes. Le soir, tu vois ton bénéfice.</p>
              </div>
            </div>
            <p className="mono text-[16px] text-[var(--muted)] whitespace-nowrap">{prixF(VALEUR_MOIS)}</p>
          </li>
          {BONUS.map((b) => (
            <li key={b.titre} className="flex items-start justify-between gap-3 md:gap-6 p-6 md:px-9">
              <div className="flex gap-3 md:gap-4 min-w-0">
                <span className="grid place-items-center w-9 h-9 shrink-0 rounded-full bg-[var(--green)] text-[#06140d]">
                  <Gift className="w-4 h-4" strokeWidth={2.6} aria-hidden />
                </span>
                <div className="min-w-0">
                  <p className="font-extrabold text-[18px]">
                    <span className="text-[var(--green-text)]">Bonus · </span>
                    {b.titre}
                  </p>
                  <p className="text-[15px] text-[var(--muted)] mt-1">{b.detail}</p>
                </div>
              </div>
              <p className="mono text-[16px] text-[var(--muted)] whitespace-nowrap">{prixF(b.valeur)}</p>
            </li>
          ))}
          <li className="flex items-start gap-3 md:gap-4 p-6 md:px-9">
            <span className="grid place-items-center w-9 h-9 shrink-0 rounded-full bg-[var(--violet)] text-white">
              <ShieldCheck className="w-4 h-4" strokeWidth={2.6} aria-hidden />
            </span>
            <div>
              <p className="font-extrabold text-[18px]">{GARANTIE.nom}</p>
              <p className="text-[15px] text-[var(--muted)] mt-1">Tu ne prends aucun risque : voir la garantie plus bas.</p>
            </div>
          </li>
        </ul>

        <div className="bg-[var(--disc)] p-6 md:px-9 md:py-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div>
            <p className="text-[15px] text-[var(--muted)]">
              Valeur totale : <s className="mono">{prixF(VALEUR_TOTALE)}</s>
            </p>
            <p className="display text-[clamp(1.8rem,3.4vw,2.6rem)] mt-1">
              Aujourd&apos;hui : <span className="text-[var(--green-text)]">0 F</span>
            </p>
            <p className="text-[14px] text-[var(--muted)] mt-1">Sans carte bancaire. Tu choisis ta formule seulement après.</p>
          </div>
          <HeroCTA />
        </div>
      </Apparait>
    </div>
  </section>
);

/** Bloc de garantie : sceau + promesse, placé juste après les tarifs. */
export const Garantie: React.FC = () => (
  <section className="px-5 md:px-10 pb-24 md:pb-32">
    <Apparait className="max-w-[1000px] mx-auto panel border-[1.5px] !border-[var(--green)] p-7 md:p-10 grid grid-cols-1 md:grid-cols-[auto_1fr] gap-7 items-center">
      <div className="mx-auto grid place-items-center w-32 h-32 rounded-full bg-[var(--green)] text-[#06140d] text-center shadow-[var(--card-shadow)]">
        <div>
          <ShieldCheck className="w-8 h-8 mx-auto" strokeWidth={2.4} aria-hidden />
          <p className="mono text-[13px] mt-1 leading-tight">
            {TRIAL_DAYS} jours
            <br />
            garantis
          </p>
        </div>
      </div>
      <div>
        <h2 className="display text-[clamp(1.7rem,3vw,2.4rem)]">{GARANTIE.nom}</h2>
        <p className="text-[17px] text-[var(--muted)] mt-3 max-w-[62ch]">{GARANTIE.texte}</p>
      </div>
    </Apparait>
  </section>
);
