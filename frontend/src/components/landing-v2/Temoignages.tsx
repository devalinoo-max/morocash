import React from 'react';
import { BadgeCheck } from 'lucide-react';
import { Apparait } from './anim';

/** Témoignages repris tels quels de la landing actuelle. */
const AVIS = [
  {
    texte: 'Un client me devait 60 000 F depuis huit mois, je l’avais complètement oublié. Le jour où j’ai vu la liste, j’ai récupéré mon argent.',
    nom: 'Awa T.',
    metier: 'Cosmétiques, Yopougon',
    photo: '/assets/v2/portrait-cosmetiques.webp',
  },
  {
    texte: 'Le réseau coupe souvent à Adjamé. Je continue à enregistrer mes ventes, et quand ça revient, tout est là.',
    nom: 'Kouassi Y.',
    metier: 'Alimentation, Adjamé',
    photo: '/assets/v2/portrait-alimentation.webp',
  },
  {
    texte: 'Je croyais gagner beaucoup parce que la caisse était pleine. En vrai je perdais sur deux produits.',
    nom: 'Fatou D.',
    metier: 'Prêt-à-porter, Cocody',
    // Les portraits prêt-à-porter générés montrent un homme : initiale en attendant un vrai portrait.
    photo: null,
  },
];

/** Rangée de cartes : défilement horizontal au doigt sur mobile, trois colonnes sur grand écran. */
export const Temoignages: React.FC = () => (
  <section className="py-24 md:py-32 bg-[var(--bg-alt)] border-y border-[var(--line)]">
    <div className="max-w-[1240px] mx-auto px-5 md:px-10">
      <Apparait className="max-w-[720px]">
        <p className="kicker">Témoignages</p>
        <h2 className="display text-[clamp(2.1rem,4.4vw,3.5rem)] mt-4">
          Recommandé par <span className="accent">ceux qui l&apos;utilisent</span>.
        </h2>
      </Apparait>
    </div>
    <ul className="mt-12 flex lg:grid lg:grid-cols-3 gap-5 overflow-x-auto snap-x snap-mandatory px-5 md:px-10 lg:max-w-[1240px] lg:mx-auto lg:overflow-visible pb-2">
      {AVIS.map((a, i) => (
        <li key={a.nom} className="snap-start shrink-0 w-[84%] sm:w-[60%] lg:w-auto">
          <Apparait delai={i * 0.08} className="panel h-full p-7 flex flex-col">
            <span className="accent text-[56px] leading-[0.6] h-7" aria-hidden>
              “
            </span>
            <blockquote className="text-[17px] leading-relaxed mt-4">{a.texte}</blockquote>
            <div className="flex items-center gap-4 mt-auto pt-7 border-t border-[var(--line)]">
              {a.photo ? (
                <img src={a.photo} alt="" width={96} height={96} loading="lazy" className="w-14 h-14 rounded-full object-cover" />
              ) : (
                <span className="grid place-items-center w-14 h-14 rounded-full bg-[var(--violet)] text-white font-extrabold text-[20px]" aria-hidden>
                  {a.nom[0]}
                </span>
              )}
              <div>
                <p className="font-extrabold flex items-center gap-1.5">
                  {a.nom}
                  <BadgeCheck className="w-4 h-4 text-[var(--green-text)]" aria-hidden />
                </p>
                <p className="text-[14px] text-[var(--muted)]">{a.metier}</p>
              </div>
            </div>
          </Apparait>
        </li>
      ))}
    </ul>
  </section>
);
