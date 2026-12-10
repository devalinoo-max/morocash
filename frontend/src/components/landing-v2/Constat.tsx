import React from 'react';
import { BookX, PackageSearch, Scale, UserMinus } from 'lucide-react';
import { Apparait } from './anim';

const PROBLEMES = [
  {
    icone: PackageSearch,
    titre: 'Tu ne sais pas ce qui te reste',
    texte: "Un client demande un article, tu vas voir au fond du magasin. Parfois il n'y en a plus depuis trois jours.",
  },
  {
    icone: UserMinus,
    titre: 'Tu ne sais plus qui te doit',
    texte: 'Tu fais crédit à des habitués sur WhatsApp. Six mois après, tu ne sais plus combien, ni depuis quand.',
  },
  {
    icone: Scale,
    titre: 'Tu confonds vendre et gagner',
    texte: 'La caisse est pleine le soir. Mais après les achats, le transport et le loyer, il reste quoi ?',
  },
  {
    icone: BookX,
    titre: 'Ton cahier finit par se perdre',
    texte: "Mouillé, déchiré, oublié chez toi. Et avec lui, tout l'historique de ton commerce.",
  },
];

/** Constat terrain : l'illustration du commerçant perdu à gauche, les quatre problèmes à droite. */
export const Constat: React.FC = () => (
  <section className="px-5 md:px-10 py-24 md:py-32">
    <div className="max-w-[1240px] mx-auto">
      <Apparait className="max-w-[720px]">
        <p className="kicker">Constat terrain</p>
        <h2 className="display text-[clamp(2.1rem,4.4vw,3.5rem)] mt-4">
          Ton commerce marche. Mais tu <span className="accent">pilotes à l&apos;aveugle</span>.
        </h2>
      </Apparait>

      <div className="mt-14 grid grid-cols-1 lg:grid-cols-[0.9fr_1.1fr] gap-12 lg:gap-16 items-center">
        <Apparait className="relative max-w-[480px] w-full mx-auto aspect-square">
          <div className="absolute inset-[3%] rounded-full bg-[var(--disc)]" aria-hidden />
          <img
            src="/assets/v2/il-constat.webp"
            width={900}
            height={868}
            loading="lazy"
            decoding="async"
            alt="Illustration : un boutiquier se gratte la tête devant son cahier, sa calculatrice et des tickets en désordre"
            className="absolute inset-0 m-auto w-[94%] h-auto"
          />
        </Apparait>

        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {PROBLEMES.map((p, i) => (
            <li key={p.titre}>
              <Apparait delai={i * 0.07} className="panel h-full p-6 md:p-7">
                <span className="grid place-items-center w-11 h-11 rounded-xl bg-[var(--bg-alt)] border border-[var(--line)] text-[var(--violet-text)]">
                  <p.icone className="w-5 h-5" aria-hidden />
                </span>
                <h3 className="font-extrabold text-[19px] mt-5 leading-snug">{p.titre}</h3>
                <p className="text-[15px] text-[var(--muted)] mt-2 leading-relaxed">{p.texte}</p>
              </Apparait>
            </li>
          ))}
        </ul>
      </div>
    </div>
  </section>
);
