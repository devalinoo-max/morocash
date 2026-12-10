import React from 'react';
import { BookX, Check, Sparkles, X } from 'lucide-react';
import { Apparait } from './anim';

const CAHIER = [
  'Tu comptes ta caisse le soir sans savoir si le compte est juste.',
  'Tu découvres une rupture quand le client est déjà devant toi.',
  'Tu oublies des crédits, parfois pendant des mois.',
  'Tu ne sais pas quel produit te rapporte vraiment.',
  'Ton vendeur note sur un bout de papier, ou pas du tout.',
  "Un cahier perdu, et tout l'historique disparaît.",
];

const MOROCASH = [
  'Tu sais au franc près ce que tu dois avoir en caisse.',
  'Tu es prévenu avant la rupture, pas après.',
  'Chaque crédit est noté, avec son ancienneté et un rappel WhatsApp.',
  'Tu vois quel produit te fait gagner, et lequel te fait travailler.',
  'Ton vendeur enregistre, sans jamais voir tes bénéfices.',
  "Ton historique est en sécurité, et il t'appartient à vie.",
];

/** Le même commerce, deux façons de le tenir : colonne terne contre colonne violette. */
export const AvantApres: React.FC = () => (
  <section className="px-5 md:px-10 py-24 md:py-32 bg-[var(--bg-alt)] border-y border-[var(--line)]">
    <div className="max-w-[1240px] mx-auto">
      <Apparait className="text-center max-w-[760px] mx-auto">
        <p className="kicker">Avant, après</p>
        <h2 className="display text-[clamp(2.1rem,4.4vw,3.5rem)] mt-4">
          Le même commerce. <span className="accent">Deux façons</span> de le tenir.
        </h2>
      </Apparait>

      <div className="mt-14 grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
        <Apparait className="panel p-7 md:p-10">
          <h3 className="flex items-center gap-3 font-extrabold text-[20px] text-[var(--muted)]">
            <BookX className="w-5 h-5" aria-hidden /> Avec ton cahier
          </h3>
          <ul className="mt-7 space-y-4">
            {CAHIER.map((t) => (
              <li key={t} className="flex gap-3 text-[16px] text-[var(--muted)]">
                <X className="w-5 h-5 mt-0.5 shrink-0" strokeWidth={2.4} aria-hidden />
                {t}
              </li>
            ))}
          </ul>
        </Apparait>

        <Apparait delai={0.1} className="panel p-7 md:p-10 border-[1.5px] !border-[var(--violet)] shadow-[var(--card-shadow)]">
          <h3 className="flex items-center gap-3 font-extrabold text-[20px] text-[var(--violet-text)]">
            <Sparkles className="w-5 h-5" aria-hidden /> Avec MoroCash
          </h3>
          <ul className="mt-7 space-y-4">
            {MOROCASH.map((t) => (
              <li key={t} className="flex gap-3 text-[16px] font-semibold">
                <span className="grid place-items-center w-5 h-5 mt-0.5 shrink-0 rounded-full bg-[var(--green)] text-[#06140d]">
                  <Check className="w-3 h-3" strokeWidth={3.5} aria-hidden />
                </span>
                {t}
              </li>
            ))}
          </ul>
        </Apparait>
      </div>
    </div>
  </section>
);
