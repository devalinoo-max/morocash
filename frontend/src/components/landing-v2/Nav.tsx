import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { LogoMark } from '../common/Logo';
import type { LandingTheme } from '../landing/useLandingTheme';
import { BurgerButton, NavLink, NavLogin, NavStart, ThemeSwitch } from './buttons';

/** Les cinq entrées de l'ancienne landing, mêmes ancres. */
export const LIENS = [
  { id: 'solutions', label: 'Pour qui ?' },
  { id: 'pourquoi', label: 'Pourquoi ?' },
  { id: 'comment-ca-marche', label: 'Comment ça marche ?' },
  { id: 'comparatif', label: 'Comparatif' },
  { id: 'tarifs', label: 'Tarifs' },
] as const;

const Marque: React.FC = () => (
  <a href="/" className="flex items-center gap-2.5 shrink-0" aria-label="MoroCash, accueil">
    <LogoMark size={34} />
    <span className="font-extrabold tracking-tight text-[20px]">MoroCash</span>
  </a>
);

/** Menu fixe, une ligne de 76 px, verre dépoli aux couleurs du thème. */
export const Nav: React.FC<{ theme: LandingTheme; onToggleTheme: () => void }> = ({ theme, onToggleTheme }) => {
  const [ouvert, setOuvert] = useState(false);

  useEffect(() => {
    if (!ouvert) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOuvert(false);
    const avant = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = avant;
      window.removeEventListener('keydown', onKey);
    };
  }, [ouvert]);

  return (
    <header className="fixed inset-x-0 top-0 z-50 h-[76px] border-b border-[var(--line)] bg-[var(--nav-bg)] backdrop-blur-xl">
      <div className="h-full max-w-[1280px] mx-auto px-5 md:px-10 flex items-center justify-between gap-6">
        <Marque />

        <nav aria-label="Sections" className="hidden lg:flex items-center gap-8">
          {LIENS.map((l) => (
            <NavLink key={l.id} target={l.id}>
              {l.label}
            </NavLink>
          ))}
        </nav>

        <div className="hidden lg:flex items-center gap-6">
          <ThemeSwitch theme={theme} onToggle={onToggleTheme} />
          <NavLogin />
          <NavStart />
        </div>

        <div className="flex lg:hidden items-center gap-2.5">
          <ThemeSwitch theme={theme} onToggle={onToggleTheme} />
          <span className="hidden sm:inline-flex">
            <NavStart />
          </span>
          <BurgerButton open={ouvert} onOpen={() => setOuvert(true)} />
        </div>
      </div>

      {ouvert && (
        <div className="lg:hidden fixed inset-0 z-50">
          <button
            type="button"
            aria-label="Fermer le menu"
            onClick={() => setOuvert(false)}
            className="absolute inset-0 bg-black/50 backdrop-blur-sm cursor-default"
          />
          <div className="absolute top-0 right-0 h-dvh w-[84%] max-w-xs bg-[var(--bg)] border-l border-[var(--line)] p-6 flex flex-col overflow-y-auto">
            <div className="flex justify-end">
              <button type="button" onClick={() => setOuvert(false)} aria-label="Fermer le menu" className="lv2-burger">
                <X className="w-5 h-5" aria-hidden />
              </button>
            </div>
            <nav aria-label="Sections" className="flex flex-col gap-5 mt-6 text-[17px]">
              {LIENS.map((l) => (
                <NavLink key={l.id} target={l.id} onGo={() => setOuvert(false)}>
                  {l.label}
                </NavLink>
              ))}
            </nav>
            <div className="border-t border-[var(--line)] mt-8 pt-6 flex flex-col gap-5 items-start">
              <NavLogin />
              <NavStart />
            </div>
          </div>
        </div>
      )}
    </header>
  );
};
