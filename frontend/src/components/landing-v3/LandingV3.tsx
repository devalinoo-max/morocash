import React, { useEffect } from 'react';
import { ScrollFilm, type ScrollFilmChapter } from '../scroll-film/ScrollFilm';
import { HeroCTA, LoginLink } from './buttons';
import { Nav } from './Nav';
import { Constat } from './Constat';
import { Journee } from './Journee';
import { Metiers } from './Metiers';
import { Citations } from './Citations';
import { Tarifs } from './Tarifs';
import { Faq } from './Faq';
import { Final } from './Final';
import './v3.css';

/** Chapitres du film (brief §Film). Constante de module : jamais recréée. */
const CHAPITRES: readonly ScrollFilmChapter[] = [
  {
    id: 'ouverture',
    title: 'Tu vends tous les jours.',
    body: 'Mais est-ce que tu gagnes vraiment ?',
    actions: (
      <div className="flex flex-wrap items-center gap-x-8 gap-y-5">
        <HeroCTA />
        <LoginLink />
      </div>
    ),
  },
  { id: 'vrac', title: 'Le tas ne dit rien.', body: 'Ventes, crédits, achats : tout est mélangé dans la caisse.' },
  {
    id: 'rangement',
    title: 'Chaque vente trouve sa place.',
    body: '10 secondes pour l’écrire. Le stock suit tout seul.',
    tags: ['Hors ligne', 'WhatsApp'],
  },
  {
    id: 'soir',
    title: 'Le soir, tu sais ce qui te reste.',
    body: 'Pas ce que tu as encaissé. Ce que tu as gagné.',
    align: 'right',
  },
];

const THEME = { bg: '#0F231D', ink: '#F0E9DA', muted: '#A8B5A9', accent: '#E3A63A' };
const FONTS_ID = 'lv3-fonts';
const FONTS_HREF =
  'https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wdth,wght@12..96,75..100,400..800&family=JetBrains+Mono:wght@500&display=swap';

/** Landing /v3 : identité neuve "Les pièces se rangent" (frontend/design/v3/design-brief.md). */
export const LandingV3: React.FC = () => {
  useEffect(() => {
    if (!document.getElementById(FONTS_ID)) {
      const link = document.createElement('link');
      link.id = FONTS_ID;
      link.rel = 'stylesheet';
      link.href = FONTS_HREF;
      document.head.appendChild(link);
    }
    const avant = document.title;
    document.title = 'MoroCash : compte ce qui te reste';
    document.body.style.backgroundColor = THEME.bg;
    // index.css met overflow-x: hidden sur html et body, ce qui casse le
    // position: sticky du film. "clip" coupe pareil sans casser le sticky.
    const html = document.documentElement;
    const overflowAvant = [html.style.overflowX, document.body.style.overflowX];
    html.style.overflowX = 'clip';
    document.body.style.overflowX = 'clip';
    const og = document.createElement('meta');
    og.setAttribute('property', 'og:image');
    og.content = `${window.location.origin}/assets/v3/og.png`;
    document.head.appendChild(og);
    return () => {
      og.remove();
      [html.style.overflowX, document.body.style.overflowX] = overflowAvant;
      document.title = avant;
      document.body.style.backgroundColor = '';
    };
  }, []);

  return (
    <div className="lv3 min-h-dvh">
      <Nav />
      <main>
        <ScrollFilm
          src="/assets/v3/film/film.mp4"
          mobileSrc="/assets/v3/film/film-mobile.mp4"
          poster="/assets/v3/film/film-poster.jpg"
          mobilePoster="/assets/v3/film/film-mobile-poster.jpg"
          chapters={CHAPITRES}
          theme={THEME}
          objectPosition="60% 50%"
          mobileObjectPosition="55% 45%"
        />
        <Constat />
        <Journee />
        <Metiers />
        <Citations />
        <Tarifs />
        <Faq />
        <Final />
      </main>
    </div>
  );
};
