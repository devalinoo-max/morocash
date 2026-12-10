import React, { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Check, Gift, MessageCircle, ShieldCheck, TrendingUp } from 'lucide-react';
import { TRIAL_DAYS } from '../../data/plans';
import { HeroCTA, HowLink } from './buttons';
import { Etincelle } from './anim';
import { GARANTIE, useOffre } from './offre';

const BARRES = [30, 42, 36, 52, 48, 66, 78, 100];

/** Carte « Bénéfice du jour » : reprise en grand dans le bloc final. */
export const BeneficeCarte: React.FC<{ montant: string; titre?: string; className?: string }> = ({
  montant,
  titre = 'Bénéfice du jour',
  className = '',
}) => (
  <div className={`panel p-4 md:p-5 shadow-[var(--card-shadow)] ${className}`}>
    <div className="flex items-center justify-between gap-4">
      <p className="font-bold text-[14px] md:text-[15px]">{titre}</p>
      <span className="grid place-items-center w-8 h-8 rounded-full bg-[var(--green)]/15 text-[var(--green-text)]">
        <TrendingUp className="w-4 h-4" strokeWidth={2.6} aria-hidden />
      </span>
    </div>
    <p className="mono text-[var(--green-text)] text-[22px] sm:text-[26px] md:text-[30px] leading-none mt-3 whitespace-nowrap">{montant}</p>
    <div className="flex items-end gap-1.5 h-12 md:h-14 mt-4" aria-hidden>
      {BARRES.map((h, i) => (
        <span key={i} className="flex-1 rounded-[3px] bg-[var(--green)]" style={{ height: `${h}%`, opacity: 0.35 + (i / BARRES.length) * 0.65 }} />
      ))}
    </div>
  </div>
);

const DetteCarte: React.FC = () => (
  <div className="panel p-4 shadow-[var(--card-shadow)] w-[200px] md:w-[230px]">
    <div className="flex items-center gap-3">
      <span className="grid place-items-center w-10 h-10 rounded-full bg-[var(--violet)] text-white font-extrabold" aria-hidden>
        A
      </span>
      <div>
        <p className="text-[13px] text-[var(--muted)] leading-tight">Awa doit</p>
        <p className="mono text-[20px] leading-tight">15 000 F</p>
      </div>
    </div>
    <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[var(--green)]/15 text-[var(--green-text)] px-3 py-1 text-[13px] font-bold">
      <MessageCircle className="w-3.5 h-3.5" strokeWidth={2.6} aria-hidden />
      Relancer sur WhatsApp
    </p>
  </div>
);

const FONDU = 'linear-gradient(to bottom, #000 82%, transparent)';

/** Les trois illustrations du héros, en fondu enchaîné. */
const DIAPOS = [
  {
    src: '/assets/v2/il-heros.webp',
    w: 761,
    h: 1525,
    alt: 'Illustration : une commerçante en robe pagne violette sourit en regardant son téléphone, la main sur la hanche',
    // coupée aux genoux : posée à gauche, le bas se fond dans le fond
    cadre: 'justify-start pl-[6%]',
    img: 'h-[106%] w-auto max-w-none',
    fondu: true,
  },
  {
    src: '/assets/v2/il-vendeuse.webp',
    w: 980,
    h: 1020,
    alt: 'Illustration : une vendeuse de pagnes, téléphone en main, à côté de son portant de robes',
    cadre: 'justify-center',
    img: 'w-[96%] h-auto',
    fondu: false,
  },
  {
    src: '/assets/v2/il-epicier.webp',
    w: 900,
    h: 883,
    alt: 'Illustration : un épicier souriant derrière son comptoir de légumes et de produits',
    cadre: 'justify-start pl-[2%]',
    img: 'w-[86%] h-auto mb-[4%]',
    fondu: false,
  },
] as const;

const DUREE = 4500;

const Diaporama: React.FC = () => {
  const [actif, setActif] = useState(0);
  const reduit = useReducedMotion();

  useEffect(() => {
    if (reduit) return;
    const t = window.setInterval(() => {
      if (!document.hidden) setActif((i) => (i + 1) % DIAPOS.length);
    }, DUREE);
    return () => window.clearInterval(t);
  }, [reduit, actif]);

  return (
    <>
      {DIAPOS.map((d, i) => (
        <motion.div
          key={d.src}
          className={`absolute inset-0 flex items-end ${d.cadre}`}
          initial={false}
          animate={{ opacity: i === actif ? 1 : 0, scale: i === actif ? 1 : 0.97 }}
          transition={{ duration: 0.8, ease: [0.2, 0.7, 0.2, 1] }}
          aria-hidden={i !== actif}
        >
          <img
            src={d.src}
            width={d.w}
            height={d.h}
            alt={i === actif ? d.alt : ''}
            fetchPriority={i === 0 ? 'high' : 'low'}
            decoding="async"
            className={d.img}
            style={d.fondu ? { maskImage: FONDU, WebkitMaskImage: FONDU } : undefined}
          />
        </motion.div>
      ))}
      <div className="absolute left-1/2 -translate-x-1/2 -bottom-9 flex gap-2.5" role="group" aria-label="Choisir l'illustration">
        {DIAPOS.map((d, i) => (
          <button
            key={d.src}
            type="button"
            aria-label={`Illustration ${i + 1} sur ${DIAPOS.length}`}
            aria-pressed={i === actif}
            onClick={() => setActif(i)}
            className={`h-2.5 rounded-full transition-all duration-300 ${i === actif ? 'w-7 bg-[var(--violet)]' : 'w-2.5 bg-[var(--line)] hover:bg-[var(--muted)]'}`}
          />
        ))}
      </div>
    </>
  );
};

const ATOUTS = ['Sans carte bancaire', 'Marche sans réseau', 'Prêt en 3 minutes'];

const entree = (delai: number) => ({
  initial: { opacity: 0, y: 22 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.7, delay: delai, ease: [0.2, 0.7, 0.2, 1] as const },
});

/** Héros scindé (maquettes b2-hero-light / b2-hero-dark) : texte à gauche, commerçante dessinée sur un disque à droite. */
export const Heros: React.FC = () => {
  const offre = useOffre();
  return (
  <section className="relative px-5 md:px-10 pt-[112px] md:pt-[136px] pb-16 md:pb-24">
    <div className="max-w-[1240px] mx-auto grid grid-cols-1 lg:grid-cols-[1.05fr_1fr] gap-14 lg:gap-8 items-center">
      <div>
        <motion.p
          {...entree(0)}
          className="inline-flex items-center gap-2 rounded-full border border-[var(--line)] bg-[var(--surface)] px-4 py-1.5 text-[14px]"
        >
          <Gift className="w-4 h-4 text-[var(--violet-text)]" aria-hidden />
          <span className="font-bold text-[var(--violet-text)]">{TRIAL_DAYS} jours gratuits</span>
          <span className="text-[var(--muted)]">· sans carte bancaire</span>
        </motion.p>

        <motion.h1 {...entree(0.08)} className="display text-[clamp(2.5rem,5vw,4.4rem)] mt-7">
          Tu vends tous les jours. Mais <span className="whitespace-nowrap">est-ce</span> que tu{' '}
          <span className="lv2-souligne accent">
            gagnes
            <svg viewBox="0 0 200 12" preserveAspectRatio="none" aria-hidden>
              <path
                d="M3 8.5C38 3.5 92 2 197 6.5"
                pathLength={1}
                fill="none"
                stroke="var(--violet)"
                strokeWidth="4"
                strokeLinecap="round"
              />
            </svg>
          </span>{' '}
          ?
        </motion.h1>

        <motion.p {...entree(0.16)} className="text-[18px] md:text-[19px] text-[var(--muted)] mt-7 max-w-[44ch]">
          MoroCash te dit chaque soir ce que tu as vraiment gagné, ce qui reste en stock et qui te doit de l&apos;argent.
        </motion.p>

        <motion.div {...entree(0.24)} className="flex flex-wrap items-center gap-x-8 gap-y-5 mt-9">
          <HeroCTA />
          <HowLink target="comment-ca-marche" />
        </motion.div>

        <motion.ul {...entree(0.32)} className="flex flex-wrap gap-x-7 gap-y-3 mt-9 text-[15px]">
          {ATOUTS.map((a) => (
            <li key={a} className="flex items-center gap-2">
              <span className="grid place-items-center w-5 h-5 rounded-full bg-[var(--green)] text-[#06140d]">
                <Check className="w-3 h-3" strokeWidth={3.5} aria-hidden />
              </span>
              {a}
            </li>
          ))}
        </motion.ul>
        {offre ? (
          <motion.p {...entree(0.4)} className="mt-5 inline-flex items-center gap-2 text-[15px] font-bold text-[var(--green-text)]">
            <ShieldCheck className="w-5 h-5" aria-hidden />
            {GARANTIE.court}
          </motion.p>
        ) : null}
      </div>

      <div className="relative w-full max-w-[460px] lg:max-w-[580px] mx-auto aspect-square">
        <motion.div
          initial={{ scale: 0.85, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.9, ease: [0.2, 0.7, 0.2, 1] }}
          className="absolute inset-[4%] rounded-full bg-[var(--disc)]"
          aria-hidden
        />
        <Diaporama />

        <Etincelle className="absolute left-[2%] top-[30%] w-5 h-5 text-[var(--violet)] opacity-80" />
        <Etincelle className="absolute right-[6%] top-[2%] w-6 h-6 text-[var(--violet)] opacity-80" />
        <Etincelle className="absolute right-[-1%] bottom-[30%] w-4 h-4 text-[var(--violet)] opacity-70" />

        <motion.div
          initial={{ opacity: 0, y: 18, scale: 0.94 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.6, delay: 0.55, ease: [0.2, 0.7, 0.2, 1] }}
          className="absolute right-[-2%] md:right-[-6%] top-[8%]"
        >
          <div className="lv2-flotte">
            <BeneficeCarte montant="+ 21 350 F" className="w-[170px] sm:w-[210px] md:w-[240px]" />
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 18, scale: 0.94 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.6, delay: 0.75, ease: [0.2, 0.7, 0.2, 1] }}
          className="hidden sm:block absolute right-[-2%] md:right-[-4%] bottom-[12%]"
        >
          <div className="lv2-flotte" data-delai="1">
            <DetteCarte />
          </div>
        </motion.div>
      </div>
    </div>
  </section>
);
};
