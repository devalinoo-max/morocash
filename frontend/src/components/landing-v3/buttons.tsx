import React, { useRef } from 'react';
import { motion, useMotionValue, useReducedMotion, useSpring } from 'motion/react';
import { ArrowRight, ArrowUpRight } from 'lucide-react';
import { LOGIN_PATH, REGISTER_PATH } from '../../utils/routes';
import { supportWhatsappUrl, SUPPORT_WHATSAPP } from '../../utils/support';

/**
 * Boutons de la landing /v3 : un composant par bouton de l'inventaire du
 * brief, chacun avec sa forme et son interaction (styles dans v3.css).
 */

export const NavStart: React.FC = () => (
  <a href={REGISTER_PATH} className="lv3-navstart whitespace-nowrap">
    Essayer gratuitement
  </a>
);

export const LoginLink: React.FC = () => (
  <a href={LOGIN_PATH} className="lv3-login">
    Se connecter
  </a>
);

export const HeroCTA: React.FC = () => (
  <a href={REGISTER_PATH} className="lv3-herocta">
    Essayer gratuitement
    <ArrowRight className="w-5 h-5" aria-hidden />
  </a>
);

/** Lien "Choisir" d'une ligne de tarif : la ligne entière est cliquable. */
export const PlanRowLink: React.FC<{ label: string }> = ({ label }) => (
  <a href={REGISTER_PATH} className="lv3-rowlink after:absolute after:inset-0" aria-label={label}>
    Choisir
    <ArrowUpRight className="w-4 h-4" aria-hidden />
  </a>
);

export const FaqToggle: React.FC = () => <span className="lv3-faqtoggle" aria-hidden />;

/** Bouton vert bouteille géant sur safran : suit légèrement la souris. */
export const FinalCTA: React.FC = () => {
  const ref = useRef<HTMLAnchorElement>(null);
  const reduce = useReducedMotion();
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const sx = useSpring(x, { stiffness: 100, damping: 20 });
  const sy = useSpring(y, { stiffness: 100, damping: 20 });

  const onMove = (e: React.PointerEvent) => {
    if (reduce || e.pointerType !== 'mouse' || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    x.set((e.clientX - (r.left + r.width / 2)) * 0.2);
    y.set((e.clientY - (r.top + r.height / 2)) * 0.3);
  };

  return (
    <motion.a
      ref={ref}
      href={REGISTER_PATH}
      className="lv3-finalcta"
      style={{ x: sx, y: sy }}
      onPointerMove={onMove}
      onPointerLeave={() => {
        x.set(0);
        y.set(0);
      }}
    >
      Essayer gratuitement
    </motion.a>
  );
};

/** Lien de colonne du footer : os, safran au survol. */
export const FooterLink: React.FC<{ href: string; children: React.ReactNode }> = ({ href, children }) => (
  <a href={href} className="hover:text-[var(--saffron)] transition-colors">
    {children}
  </a>
);

export const WhatsAppLink: React.FC = () => (
  <a href={supportWhatsappUrl('Bonjour, une question sur MoroCash')} className="lv3-walink" target="_blank" rel="noreferrer">
    wa.me/{SUPPORT_WHATSAPP}
  </a>
);
