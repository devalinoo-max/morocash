import React, { useEffect, useRef } from 'react';

/**
 * « Comment ça marche » : le film avance avec le scroll, dans un rond posé à
 * côté des étapes. La scène reste collée à l'écran (sticky) pendant que la
 * section défile ; l'étape active suit la progression du film.
 * Même moteur que scroll-film/ScrollFilm.tsx (blob, lissage, poster, iOS,
 * mouvement réduit), réduit à un média rond.
 */

const ETAPES = [
  { titre: 'Tu ranges le cahier.', detail: 'Tes produits et tes prix, entrés une seule fois, en 3 minutes.' },
  { titre: 'Tu notes la vente en 10 secondes.', detail: 'Même sans réseau. Le reçu part au client sur WhatsApp.' },
  { titre: 'Tout se met à jour seul.', detail: 'Stock, caisse et crédits suivent chaque vente, sans calcul.' },
  { titre: 'Le soir, tu vois ton bénéfice.', detail: 'Pas ce que tu as encaissé : ce qui te reste vraiment.' },
] as const;

const SRC = '/assets/v2/film/film.mp4';
const SRC_MOBILE = '/assets/v2/film/film-mobile.mp4';
const MOBILE = '(max-width: 768px)';

const borne = (v: number) => Math.min(1, Math.max(0, v));

function monterFilm(root: HTMLElement): () => void {
  const video = root.querySelector<HTMLVideoElement>('video');
  const etapes = Array.from(root.querySelectorAll<HTMLElement>('.lv2-etape'));
  const compteur = root.querySelector<HTMLElement>('[data-compteur]');
  if (!video) return () => {};

  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    root.dataset.reduced = 'true';
    etapes.forEach((e) => (e.dataset.active = 'true'));
    return () => {};
  }

  const url = window.matchMedia(MOBILE).matches ? SRC_MOBILE : SRC;
  const abort = new AbortController();
  const { signal } = abort;
  let vivant = true;
  let blob: string | null = null;
  let duree = 0;
  let courant = 0;
  let raf = 0;
  let actif = -1;

  const planifier = () => {
    if (!raf) raf = requestAnimationFrame(tick);
  };
  const progression = () => {
    const total = root.offsetHeight - window.innerHeight;
    return total > 0 ? borne(-root.getBoundingClientRect().top / total) : 0;
  };

  function tick() {
    raf = 0;
    const p = progression();
    root.style.setProperty('--p', p.toFixed(4));
    const idx = Math.min(etapes.length - 1, Math.floor(p * etapes.length));
    if (idx !== actif) {
      etapes.forEach((e, i) => (e.dataset.active = String(i === idx)));
      if (compteur) compteur.textContent = `0${idx + 1} / 0${etapes.length}`;
      actif = idx;
    }
    if (duree > 0 && video) {
      const cible = p * Math.max(0, duree - 0.05);
      courant += (cible - courant) * 0.2;
      if (Math.abs(cible - courant) < 0.003) courant = cible;
      if (!video.seeking && Math.abs(video.currentTime - courant) > 1 / 120) video.currentTime = courant;
      if (courant !== cible) planifier();
    }
  }

  video.muted = true;
  video.playsInline = true;
  video.addEventListener(
    'loadedmetadata',
    () => {
      duree = Number.isFinite(video.duration) ? video.duration : 0;
      courant = progression() * duree;
      video.currentTime = courant;
      planifier();
    },
    { signal },
  );
  const peint = () => {
    if (video.readyState >= 2) root.dataset.painted = 'true';
  };
  video.addEventListener('seeked', () => { peint(); planifier(); }, { signal });
  video.addEventListener('loadeddata', peint, { signal });
  window.addEventListener('touchstart', () => { video.play().then(() => video.pause()).catch(() => {}); }, { once: true, passive: true, signal });
  window.addEventListener('scroll', planifier, { passive: true, signal });
  window.addEventListener('resize', planifier, { signal });

  fetch(url, { signal })
    .then((r) => {
      if (!r.ok) throw new Error(String(r.status));
      return r.blob();
    })
    .then((b) => {
      if (!vivant) return;
      blob = URL.createObjectURL(b);
      video.src = blob;
      video.load();
    })
    .catch(() => {
      if (vivant) {
        video.src = url;
        video.load();
      }
    });

  planifier();
  return () => {
    vivant = false;
    abort.abort();
    if (raf) cancelAnimationFrame(raf);
    video.pause();
    video.removeAttribute('src');
    video.load();
    if (blob) URL.revokeObjectURL(blob);
    delete root.dataset.painted;
  };
}

export const FilmRond: React.FC = () => {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const root = ref.current;
    return root ? monterFilm(root) : undefined;
  }, []);

  return (
    <section ref={ref} id="comment-ca-marche" className="lv2-film" style={{ height: `${ETAPES.length * 75 + 100}dvh` }}>
      <div className="lv2-film__scene px-5 md:px-10">
        <div className="w-full max-w-[1240px] mx-auto pt-[76px] grid grid-cols-1 lg:grid-cols-[1fr_auto] gap-5 lg:gap-16 items-center">
          <div className="order-2 lg:order-1">
            <p className="kicker hidden lg:block">Comment ça marche</p>
            <h2 className="display text-[clamp(1.7rem,4.2vw,3.5rem)] lg:mt-4">
              Du cahier à ton bénéfice, <span className="accent">en quatre temps.</span>
            </h2>
            <ol className="relative mt-5 lg:mt-10 space-y-1.5 lg:space-y-3">
              <span className="absolute left-[19px] top-5 bottom-5 w-px bg-[var(--line)]" aria-hidden />
              {ETAPES.map((e, i) => (
                <li key={e.titre} className="lv2-etape relative flex items-center gap-4 lg:gap-5" data-active={i === 0}>
                  <span className="lv2-etape__num relative z-[1] grid place-items-center w-10 h-10 shrink-0 rounded-full border border-[var(--line)] bg-[var(--bg)] mono text-[14px]">
                    {i + 1}
                  </span>
                  <div className="lv2-etape__carte flex-1 rounded-xl border border-transparent px-4 py-2 lg:px-5 lg:py-3.5">
                    <h3 className="font-extrabold text-[16px] lg:text-[19px] leading-snug">{e.titre}</h3>
                    <p className="hidden lg:block text-[15px] text-[var(--muted)] mt-0.5">{e.detail}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>

          <div className="order-1 lg:order-2 relative mx-auto lv2-film__taille">
            <svg viewBox="0 0 100 100" className="lv2-film__anneau absolute -inset-[12px] w-[calc(100%+24px)] h-[calc(100%+24px)] -rotate-90" aria-hidden>
              <circle data-role="piste" cx="50" cy="50" r="49" fill="none" strokeWidth="0.3" />
              <circle
                data-role="avance"
                cx="50"
                cy="50"
                r="49"
                fill="none"
                strokeWidth="0.8"
                strokeLinecap="round"
                pathLength={1}
              />
            </svg>
            <div className="lv2-film__rond w-full">
              <video muted playsInline preload="auto" tabIndex={-1} aria-hidden />
              <img src="/assets/v2/film/film-poster.jpg" alt="" decoding="async" loading="lazy" />
            </div>
            <p
              data-compteur
              className="absolute left-1/2 -translate-x-1/2 -bottom-4 panel px-4 py-1.5 mono text-[13px] shadow-[var(--card-shadow)]"
              aria-hidden
            >
              01 / 04
            </p>
          </div>
        </div>
      </div>
    </section>
  );
};
