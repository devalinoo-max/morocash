import React from 'react';
import { Scissors, ShoppingBag, Store } from 'lucide-react';
import { Apparait } from './anim';

type Metier = {
  icone: typeof Store;
  titre: string;
  texte: string;
  tags: string[];
  illu: { src: string; w: number; h: number; alt: string };
};

const VENDEUSE: Metier = {
  icone: ShoppingBag,
  titre: 'La vendeuse WhatsApp',
  texte: 'Le message du client devient une vente et un reçu. Le stock suit tout seul.',
  tags: ['Commandes WhatsApp', 'Reçus envoyés', 'Crédits suivis'],
  illu: {
    src: '/assets/v2/il-vendeuse.webp',
    w: 980,
    h: 1020,
    alt: 'Illustration : une vendeuse de pagnes, téléphone en main, à côté de son portant de robes',
  },
};

const PETITS: Metier[] = [
  {
    icone: Store,
    titre: 'Le boutiquier',
    texte: "Ton vendeur encaisse. Ton prix d'achat et ton bénéfice restent cachés pour lui.",
    tags: ['Stock', 'Vendeurs'],
    illu: {
      src: '/assets/v2/il-epicier.webp',
      w: 900,
      h: 883,
      alt: 'Illustration : un épicier souriant derrière son comptoir, des légumes et des étagères de produits',
    },
  },
  {
    icone: Scissors,
    titre: 'La coiffeuse, le couturier',
    texte: 'Tu vends des services ? Tresses, retouches, coupes : tout se compte pareil.',
    tags: ['Services', 'Clientes'],
    illu: {
      src: '/assets/v2/il-coiffeuse.webp',
      w: 900,
      h: 1012,
      alt: "Illustration : une coiffeuse tresse les cheveux d'une cliente dans son salon",
    },
  },
];

const Icone: React.FC<{ m: Metier }> = ({ m }) => (
  <span className="grid place-items-center w-12 h-12 rounded-2xl bg-[var(--violet)] text-white">
    <m.icone className="w-5 h-5" aria-hidden />
  </span>
);

const Tags: React.FC<{ tags: string[] }> = ({ tags }) => (
  <ul className="flex flex-wrap gap-2 mt-6">
    {tags.map((t) => (
      <li key={t} className="rounded-full border border-[var(--line)] bg-[var(--surface)] px-3 py-1 text-[13px] font-bold">
        {t}
      </li>
    ))}
  </ul>
);

const Illu: React.FC<{ m: Metier; className: string }> = ({ m, className }) => (
  <img src={m.illu.src} width={m.illu.w} height={m.illu.h} alt={m.illu.alt} loading="lazy" decoding="async" className={className} />
);

/** Pour qui ? Bento (maquette b2-metiers) : grande carte vendeuse, deux cartes métier, illustrations dessinées. */
export const Metiers: React.FC = () => (
  <section id="solutions" className="px-5 md:px-10 py-24 md:py-32 scroll-mt-[76px]">
    <div className="max-w-[1240px] mx-auto">
      <Apparait className="text-center">
        <p className="kicker">Pour qui ?</p>
        <h2 className="display text-[clamp(2.1rem,4.4vw,3.5rem)] mt-4">
          Fait pour <span className="accent">ton métier</span>.
        </h2>
      </Apparait>

      <div className="mt-14 grid grid-cols-1 lg:grid-cols-[1.05fr_1fr] gap-5">
        <Apparait className="rounded-[var(--radius)] bg-[var(--disc)] overflow-hidden p-7 md:p-10 flex flex-col">
          <Icone m={VENDEUSE} />
          <h3 className="display text-[clamp(1.75rem,3vw,2.5rem)] mt-6">{VENDEUSE.titre}</h3>
          <p className="text-[16px] text-[var(--muted)] mt-3 max-w-[38ch]">{VENDEUSE.texte}</p>
          <Tags tags={VENDEUSE.tags} />
          <Illu m={VENDEUSE} className="mt-8 -mb-7 md:-mb-10 mx-auto w-full max-w-[440px] h-auto" />
        </Apparait>

        <div className="grid grid-cols-1 gap-5">
          {PETITS.map((m, i) => (
            <Apparait
              key={m.titre}
              delai={(i + 1) * 0.08}
              className="panel overflow-hidden p-7 md:p-8 grid grid-cols-1 sm:grid-cols-[1.15fr_1fr] gap-6 items-center"
            >
              <div>
                <Icone m={m} />
                <h3 className="display text-[clamp(1.5rem,2.3vw,1.9rem)] mt-5">{m.titre}</h3>
                <p className="text-[15px] text-[var(--muted)] mt-2">{m.texte}</p>
                <Tags tags={m.tags} />
              </div>
              <Illu m={m} className="w-full max-w-[260px] mx-auto h-auto" />
            </Apparait>
          ))}
        </div>
      </div>
    </div>
  </section>
);
