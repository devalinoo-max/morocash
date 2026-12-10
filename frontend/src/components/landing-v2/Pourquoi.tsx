import React from 'react';
import { DownloadCloud, MessageSquare, WifiOff } from 'lucide-react';
import { Apparait } from './anim';

const PILIERS = [
  {
    icone: WifiOff,
    titre: 'Le réseau coupe ? Tu continues à vendre.',
    texte: "Tes ventes s'enregistrent sur ton téléphone, même sans internet. Tout se synchronise dès que le réseau revient.",
  },
  {
    icone: MessageSquare,
    titre: 'Si tu sais utiliser WhatsApp, tu sais utiliser MoroCash.',
    texte: 'Pas de jargon comptable. On écrit « ce que tu as gagné », jamais « bénéfice net d’exploitation ».',
  },
  {
    icone: DownloadCloud,
    titre: 'Tes données sont à toi. Même si tu arrêtes.',
    texte: 'Exporte tout en Excel ou PDF quand tu veux. Si tu arrêtes de payer, tu gardes un accès en lecture seule.',
  },
];

/** Notre philosophie : trois engagements, en colonnes numérotées. */
export const Pourquoi: React.FC = () => (
  <section id="pourquoi" className="px-5 md:px-10 py-24 md:py-32 bg-[var(--bg-alt)] border-y border-[var(--line)] scroll-mt-[76px]">
    <div className="max-w-[1240px] mx-auto">
      <Apparait className="max-w-[780px]">
        <p className="kicker">Notre philosophie</p>
        <h2 className="display text-[clamp(2.1rem,4.4vw,3.5rem)] mt-4">
          Fait pour ton commerce, pas pour un <span className="accent">bureau climatisé</span>.
        </h2>
      </Apparait>
      <ul className="mt-14 grid grid-cols-1 md:grid-cols-3 gap-5">
        {PILIERS.map((p, i) => (
          <li key={p.titre}>
            <Apparait delai={i * 0.08} className="panel h-full p-7 md:p-8">
              <div className="flex items-center justify-between">
                <span className="grid place-items-center w-12 h-12 rounded-2xl bg-[var(--violet)] text-white">
                  <p.icone className="w-5 h-5" aria-hidden />
                </span>
                <span className="mono text-[13px] text-[var(--muted)]">0{i + 1}</span>
              </div>
              <h3 className="font-extrabold text-[20px] leading-snug mt-7">{p.titre}</h3>
              <p className="text-[15px] text-[var(--muted)] mt-3 leading-relaxed">{p.texte}</p>
            </Apparait>
          </li>
        ))}
      </ul>
    </div>
  </section>
);
