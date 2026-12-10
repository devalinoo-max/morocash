import React from 'react';
import { ArrowRight, ChevronDown, Menu, Moon, Sun } from 'lucide-react';
import { LOGIN_PATH, REGISTER_PATH } from '../../utils/routes';
import { supportWhatsappUrl, SUPPORT_WHATSAPP } from '../../utils/support';
import type { LandingTheme } from '../landing/useLandingTheme';
import { surClicAcces, useAcces } from './acces';

/**
 * Boutons de la landing /v2 : un composant par bouton de l'inventaire du
 * brief, chacun avec sa forme et son interaction (styles dans v2.css).
 */

export function allerA(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

export const NavLink: React.FC<{ target: string; children: React.ReactNode; onGo?: () => void }> = ({ target, children, onGo }) => (
  <a
    href={`#${target}`}
    className="lv2-navlink"
    onClick={(e) => {
      e.preventDefault();
      onGo?.();
      allerA(target);
    }}
  >
    {children}
  </a>
);

/** Connecté : devient « Mon tableau de bord ». */
export const NavStart: React.FC<{ court?: boolean }> = ({ court }) => {
  const acces = useAcces();
  return (
    <a href={REGISTER_PATH} className="lv2-navstart" onClick={surClicAcces(acces, 'register')}>
      {acces.connecte ? 'Mon tableau de bord' : court ? 'Essayer' : 'Essayer gratuitement'}
    </a>
  );
};

/** Masqué quand le commerçant est déjà connecté. */
export const NavLogin: React.FC = () => {
  const acces = useAcces();
  if (acces.connecte) return null;
  return (
    <a href={LOGIN_PATH} className="lv2-navlogin" onClick={surClicAcces(acces, 'login')}>
      Se connecter
    </a>
  );
};

/** Bascule clair / sombre : la pastille violette glisse sous l'icône du thème actif. */
export const ThemeSwitch: React.FC<{ theme: LandingTheme; onToggle: () => void }> = ({ theme, onToggle }) => {
  const sombre = theme === 'dark';
  return (
    <button
      type="button"
      role="switch"
      aria-checked={sombre}
      aria-label={sombre ? 'Passer en mode clair' : 'Passer en mode sombre'}
      onClick={onToggle}
      className="lv2-bascule"
      data-theme={theme}
    >
      <span data-on={!sombre}>
        <Sun className="w-4 h-4" strokeWidth={2.4} aria-hidden />
      </span>
      <span data-on={sombre}>
        <Moon className="w-4 h-4" strokeWidth={2.4} aria-hidden />
      </span>
    </button>
  );
};

export const BurgerButton: React.FC<{ onOpen: () => void; open: boolean }> = ({ onOpen, open }) => (
  <button type="button" onClick={onOpen} aria-label="Ouvrir le menu" aria-expanded={open} className="lv2-burger">
    <Menu className="w-5 h-5" aria-hidden />
  </button>
);

export const HeroCTA: React.FC = () => {
  const acces = useAcces();
  return (
    <a href={REGISTER_PATH} className="lv2-herocta" onClick={surClicAcces(acces, 'register')}>
      {acces.connecte ? 'Ouvrir mon tableau de bord' : 'Essayer gratuitement'}
      <ArrowRight className="w-5 h-5" aria-hidden />
    </a>
  );
};

export const HowLink: React.FC<{ target: string }> = ({ target }) => (
  <a
    href={`#${target}`}
    className="lv2-howlink"
    onClick={(e) => {
      e.preventDefault();
      allerA(target);
    }}
  >
    Voir comment ça marche
  </a>
);

/** Choix de durée des tarifs : 1 mois ou 12 mois. */
export const PeriodToggle: React.FC<{ annuel: boolean; onChange: (annuel: boolean) => void }> = ({ annuel, onChange }) => (
  <div className="lv2-periode" data-annuel={annuel} role="group" aria-label="Durée de l'abonnement">
    <button type="button" aria-pressed={!annuel} onClick={() => onChange(false)}>
      1 mois
    </button>
    <button type="button" aria-pressed={annuel} onClick={() => onChange(true)}>
      12 mois
    </button>
  </div>
);

export const PlanButton: React.FC<{ tone?: 'contour' | 'plein'; label: string; children?: React.ReactNode }> = ({
  tone = 'contour',
  label,
  children = 'Choisir',
}) => {
  const acces = useAcces();
  return (
    <a href={REGISTER_PATH} className="lv2-planbtn" data-tone={tone} aria-label={label} onClick={surClicAcces(acces, 'register')}>
      {children}
    </a>
  );
};

/** Chevron de l'accordéon FAQ : tourne quand la question est ouverte. */
export const FaqToggle: React.FC = () => (
  <span className="lv2-faqbtn" aria-hidden>
    <ChevronDown className="w-5 h-5" strokeWidth={2.4} />
  </span>
);

export const FinalCTA: React.FC = () => {
  const acces = useAcces();
  return (
    <a href={REGISTER_PATH} className="lv2-finalcta" onClick={surClicAcces(acces, 'register')}>
      {acces.connecte ? 'Ouvrir mon tableau de bord' : 'Essayer gratuitement'}
      <ArrowRight className="w-5 h-5" aria-hidden />
    </a>
  );
};

/** Lien de colonne du footer (footer toujours sombre). */
export const FooterLink: React.FC<{ href: string; children: React.ReactNode }> = ({ href, children }) => (
  <a
    href={href}
    className="text-[#a3a1b8] hover:text-white transition-colors"
    onClick={(e) => {
      if (!href.startsWith('#')) return;
      e.preventDefault();
      allerA(href.slice(1));
    }}
  >
    {children}
  </a>
);

export const WhatsAppLink: React.FC = () => (
  <a href={supportWhatsappUrl('Bonjour, une question sur MoroCash')} className="lv2-walink" target="_blank" rel="noreferrer">
    wa.me/{SUPPORT_WHATSAPP}
  </a>
);
