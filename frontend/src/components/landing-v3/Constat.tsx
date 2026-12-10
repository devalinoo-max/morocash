import React from 'react';

const PROBLEMES = [
  {
    icone: '/assets/v3/icons/stock.png',
    titre: 'Tu ne sais pas ce qui te reste',
    texte: 'Un client demande un article, tu vas voir au fond du magasin. Parfois il n’y en a plus.',
  },
  {
    icone: '/assets/v3/icons/credit.png',
    titre: 'Tu ne sais plus qui te doit',
    texte: 'Tu fais crédit à des habitués. Six mois après, tu ne sais plus combien, ni depuis quand.',
  },
  {
    icone: '/assets/v3/icons/vente.png',
    titre: 'Tu confonds vendre et gagner',
    texte: 'La caisse est pleine le soir. Mais après les achats, le transport et le loyer, il reste quoi ?',
  },
  {
    icone: '/assets/v3/icons/horsligne.png',
    titre: 'Ton cahier finit par se perdre',
    texte: 'Mouillé, déchiré, oublié chez toi. Et avec lui, tout l’historique de tes ventes.',
  },
];

/** Split photo à gauche, liste à filets à droite : la seule fois de la page (board-02). */
export const Constat: React.FC = () => (
  <section className="grid grid-cols-1 md:grid-cols-2 min-h-dvh">
    <div className="relative min-h-[60vh] md:min-h-0">
      <img
        src="/assets/v3/constat.webp"
        width={1000}
        height={1246}
        alt="Boutiquier qui compte ses pièces à la lampe à pétrole, le soir"
        loading="lazy"
        className="absolute inset-0 w-full h-full object-cover"
      />
    </div>
    <div className="px-5 md:px-14 lg:px-20 py-20 md:py-28 flex flex-col justify-center">
      <p className="mono text-[12px] tracking-[0.22em] text-[var(--saffron)]">CONSTAT TERRAIN</p>
      <h2 className="display text-[clamp(2.75rem,5.4vw,4.75rem)] mt-5 max-w-[12ch]">Ce que le cahier ne te dit pas</h2>
      <ul className="mt-12 divide-y divide-[var(--line)] border-y border-[var(--line)]">
        {PROBLEMES.map((p) => (
          <li key={p.titre} className="flex gap-6 py-6">
            <img src={p.icone} alt="" width={48} height={48} className="w-11 h-11 shrink-0 mt-1" />
            <div>
              <h3 className="font-bold text-[21px] leading-tight">{p.titre}</h3>
              <p className="text-[var(--muted)] text-[16px] mt-1.5 max-w-[46ch]">{p.texte}</p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  </section>
);
