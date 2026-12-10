import React, { useEffect, useMemo } from 'react';
import { MotionConfig } from 'motion/react';
import { useLandingTheme } from '../landing/useLandingTheme';
import { AccesContext, type ModeAcces } from './acces';
import { OffreContext } from './offre';
import { CoutCahier } from './CoutCahier';
import { Garantie, OffreDemarrage } from './OffreDemarrage';
import { Nav } from './Nav';
import { Heros } from './Heros';
import { Bande } from './Bande';
import { Constat } from './Constat';
import { AvantApres } from './AvantApres';
import { FilmRond } from './FilmRond';
import { Chiffres } from './Chiffres';
import { Pourquoi } from './Pourquoi';
import { Metiers } from './Metiers';
import { Temoignages } from './Temoignages';
import { Comparatif } from './Comparatif';
import { Tarifs } from './Tarifs';
import { Faq } from './Faq';
import { Final } from './Final';
import './v2.css';

const FOND = { dark: '#0b0b12', light: '#ffffff' } as const;

interface LandingV2Props {
  /** Fourni par App sur « / » : ouvre l'app (inscription, connexion, ou tableau de bord si connecté). */
  onOpenApp?: (mode?: ModeAcces) => void;
  isAuthenticated?: boolean;
  /** Page /v4 : ajoute l'offre irrésistible (calcul du coût du cahier, bonus, garantie, prix fondateur). */
  offre?: boolean;
}

/** Landing MoroCash : design system v2, en sombre et en clair (frontend/design/v2/design-brief.md). */
export const LandingV2: React.FC<LandingV2Props> = ({ onOpenApp, isAuthenticated = false, offre = false }) => {
  const { theme, toggleTheme } = useLandingTheme();
  const acces = useMemo(() => ({ ouvrir: onOpenApp, connecte: isAuthenticated }), [onOpenApp, isAuthenticated]);

  useEffect(() => {
    const avant = document.title;
    document.title = 'MoroCash : sache enfin ce que tu gagnes';
    // index.css met overflow-x: hidden sur html et body, ce qui casse le
    // position: sticky du film rond. "clip" coupe pareil sans casser le sticky.
    const html = document.documentElement;
    const overflowAvant = [html.style.overflowX, document.body.style.overflowX];
    html.style.overflowX = 'clip';
    document.body.style.overflowX = 'clip';
    const og = document.createElement('meta');
    og.setAttribute('property', 'og:image');
    og.content = `${window.location.origin}/assets/v2/og.png`;
    document.head.appendChild(og);
    return () => {
      og.remove();
      [html.style.overflowX, document.body.style.overflowX] = overflowAvant;
      document.title = avant;
      document.body.style.backgroundColor = '';
    };
  }, []);

  useEffect(() => {
    document.body.style.backgroundColor = FOND[theme];
  }, [theme]);

  return (
    <AccesContext.Provider value={acces}>
    <OffreContext.Provider value={offre}>
    <MotionConfig reducedMotion="user">
      <div className="lv2 min-h-dvh" data-theme={theme}>
        <Nav theme={theme} onToggleTheme={toggleTheme} />
        <main>
          <Heros />
          <Bande />
          <Constat />
          {offre ? <OffreDemarrage /> : null}
          {offre ? <CoutCahier /> : null}
          <AvantApres />
          <FilmRond />
          <Chiffres />
          <Pourquoi />
          <Metiers />
          <Temoignages />
          <Comparatif />
          <Tarifs />
          {offre ? <Garantie /> : null}
          <Faq />
          <Final />
        </main>
      </div>
    </MotionConfig>
    </OffreContext.Provider>
    </AccesContext.Provider>
  );
};
