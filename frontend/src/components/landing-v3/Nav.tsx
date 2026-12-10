import React from 'react';
import { LoginLink, NavStart } from './buttons';

/** Logo du client (M + point) recoloré os et safran pour cette identité. */
export const MarqueV3: React.FC<{ size?: number }> = ({ size = 30 }) => (
  <svg viewBox="0 0 36 36" width={size} height={size} fill="none" role="img" aria-label="MoroCash">
    <rect width="36" height="36" fill="#E3A63A" />
    <path d="M10 23V13L18 20L26 13V23" stroke="#0F231D" strokeWidth="3" strokeLinecap="square" strokeLinejoin="miter" />
    <circle cx="26" cy="9" r="3" fill="#0F231D" />
  </svg>
);

/** Barre du haut, une ligne, 72 px. */
export const Nav: React.FC = () => (
  <header className="fixed inset-x-0 top-0 z-50 h-[72px] px-5 md:px-10 flex items-center justify-between bg-gradient-to-b from-[#0f231d] via-[#0f231d]/70 to-transparent">
    <a href="/v3" className="flex items-center gap-3" aria-label="MoroCash, accueil">
      <MarqueV3 />
      <span className="display text-[24px] tracking-tight">MoroCash</span>
    </a>
    <nav className="flex items-center gap-5 md:gap-7">
      <span className="hidden sm:inline"><LoginLink /></span>
      <NavStart />
    </nav>
  </header>
);
