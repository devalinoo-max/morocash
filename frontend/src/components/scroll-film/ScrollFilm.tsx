"use client";
/**
 * ScrollFilm : un film qui avance (et recule) avec le scroll, avec des chapitres en HTML par-dessus.
 * Moteur maison Faucon. Aucune dépendance. Compatible SSR (Next.js, TanStack Start, Vite).
 *
 * Ce que le moteur gère : chargement du clip en Blob (navigation fluide), lissage, avant/arrière,
 * source mobile, poster jusqu'à la 1re image réellement peinte, déblocage iOS, reduced-motion
 * (aucune vidéo chargée), nettoyage complet. Aucun état React par image : tout passe par le DOM.
 */
import { useEffect, useRef } from "react";
import type { CSSProperties, ReactNode } from "react";

import "./scroll-film.css";

export interface ScrollFilmChapter {
  id: string;
  title: string;
  body: string;
  kicker?: string;
  tags?: readonly string[];
  actions?: ReactNode;
  align?: "left" | "right";
}

export interface ScrollFilmTheme {
  bg: string;
  ink: string;
  muted: string;
  accent: string;
}

export interface ScrollFilmProps {
  /** Clip desktop encodé avec scripts/encode_scrub.sh */
  src: string;
  /** 1re image exacte du clip desktop */
  poster: string;
  mobileSrc?: string;
  /** 1re image exacte du clip mobile (obligatoire si mobileSrc) */
  mobilePoster?: string;
  /** Constante de module : ne pas recréer le tableau à chaque rendu */
  chapters: readonly ScrollFilmChapter[];
  theme: ScrollFilmTheme;
  /** Hauteur de scroll par chapitre, en % de la hauteur d'écran (défaut 130) */
  chapterHeight?: number;
  /** Cadrage de la vidéo, ex. "50% 40%" */
  objectPosition?: string;
  mobileObjectPosition?: string;
  /** Le 1er chapitre est-il le h1 de la page ? (défaut true) */
  firstIsH1?: boolean;
  className?: string;
}

const MOBILE_QUERY = "(max-width: 768px)";

function clamp(v: number, min: number, max: number) {
  return Math.min(max, Math.max(min, v));
}

function mountScrollFilm(root: HTMLElement, src: string, mobileSrc?: string): () => void {
  const video = root.querySelector<HTMLVideoElement>(".sf__video");
  const chapters = Array.from(root.querySelectorAll<HTMLElement>(".sf__chapter"));
  if (!video) return () => {};

  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    root.dataset.reduced = "true";
    return () => {};
  }

  const url = mobileSrc && window.matchMedia(MOBILE_QUERY).matches ? mobileSrc : src;
  const abort = new AbortController();
  const { signal } = abort;
  let alive = true;
  let blobUrl: string | null = null;
  let duration = 0;
  let current = 0;
  let raf = 0;
  let activeIndex = -1;

  const schedule = () => {
    if (!raf) raf = requestAnimationFrame(tick);
  };

  const progress = () => {
    const rect = root.getBoundingClientRect();
    const total = root.offsetHeight - window.innerHeight;
    return total > 0 ? clamp(-rect.top / total, 0, 1) : 0;
  };

  function tick() {
    raf = 0;
    const p = progress();
    root.style.setProperty("--sf-progress", p.toFixed(4));

    const idx = Math.min(chapters.length - 1, Math.floor(p * chapters.length));
    if (idx !== activeIndex) {
      chapters.forEach((c, i) => (c.dataset.active = String(i === idx)));
      activeIndex = idx;
    }

    if (duration > 0 && video) {
      const target = p * Math.max(0, duration - 0.05);
      current += (target - current) * 0.2;
      if (Math.abs(target - current) < 0.003) current = target;
      if (!video.seeking && Math.abs(video.currentTime - current) > 1 / 120) {
        video.currentTime = current;
      }
      if (current !== target) schedule();
    }
  }

  video.muted = true;
  video.playsInline = true;

  video.addEventListener(
    "loadedmetadata",
    () => {
      duration = Number.isFinite(video.duration) ? video.duration : 0;
      current = progress() * duration;
      video.currentTime = current;
      schedule();
    },
    { signal },
  );
  // Le poster reste visible tant qu'aucune image réelle n'a été peinte.
  const markPainted = () => {
    if (video.readyState >= 2) root.dataset.painted = "true";
  };
  video.addEventListener("seeked", () => { markPainted(); schedule(); }, { signal });
  video.addEventListener("loadeddata", markPainted, { signal });

  // iOS : une lecture/pause au 1er contact débloque le décodage pour les seeks.
  const prime = () => { video.play().then(() => video.pause()).catch(() => {}); };
  window.addEventListener("touchstart", prime, { once: true, passive: true, signal });
  window.addEventListener("scroll", schedule, { passive: true, signal });
  window.addEventListener("resize", schedule, { signal });

  fetch(url, { signal })
    .then((r) => {
      if (!r.ok) throw new Error(String(r.status));
      return r.blob();
    })
    .then((blob) => {
      if (!alive) return;
      blobUrl = URL.createObjectURL(blob);
      video.src = blobUrl;
      video.load();
    })
    .catch(() => {
      if (alive) { video.src = url; video.load(); } // repli : lecture directe
    });

  schedule();

  return () => {
    alive = false;
    abort.abort();
    if (raf) cancelAnimationFrame(raf);
    video.pause();
    video.removeAttribute("src");
    video.load();
    if (blobUrl) URL.revokeObjectURL(blobUrl);
    delete root.dataset.painted;
  };
}

export function ScrollFilm({
  src,
  poster,
  mobileSrc,
  mobilePoster,
  chapters,
  theme,
  chapterHeight = 130,
  objectPosition = "50% 50%",
  mobileObjectPosition,
  firstIsH1 = true,
  className,
}: ScrollFilmProps) {
  const rootRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    return mountScrollFilm(root, src, mobileSrc);
  }, [src, mobileSrc]);

  const style = {
    "--sf-bg": theme.bg,
    "--sf-ink": theme.ink,
    "--sf-muted": theme.muted,
    "--sf-accent": theme.accent,
    "--sf-chapter": String(chapterHeight),
    "--sf-pos": objectPosition,
    "--sf-pos-mobile": mobileObjectPosition ?? objectPosition,
  } as CSSProperties;

  return (
    <section ref={rootRef} className={["sf", className].filter(Boolean).join(" ")} style={style}>
      <div className="sf__stage">
        <div className="sf__media" aria-hidden="true">
          <video className="sf__video" muted playsInline preload="auto" tabIndex={-1} />
          <picture className="sf__poster">
            {mobilePoster ? <source media={MOBILE_QUERY} srcSet={mobilePoster} /> : null}
            <img src={poster} alt="" decoding="async" fetchPriority="high" />
          </picture>
          <div className="sf__shade" />
        </div>
        <div className="sf__progress" aria-hidden="true"><span /></div>
      </div>

      <div className="sf__story">
        {chapters.map((c, i) => {
          const Heading = i === 0 && firstIsH1 ? "h1" : "h2";
          return (
            <article
              key={c.id}
              id={c.id}
              className="sf__chapter"
              data-align={c.align ?? "left"}
              data-active={i === 0 ? "true" : "false"}
            >
              <div className="sf__copy">
                {c.kicker ? <p className="sf__kicker">{c.kicker}</p> : null}
                <Heading className="sf__title">{c.title}</Heading>
                <p className="sf__body">{c.body}</p>
                {c.tags?.length ? (
                  <ul className="sf__tags">
                    {c.tags.map((t) => <li key={t}>{t}</li>)}
                  </ul>
                ) : null}
                {c.actions ? <div className="sf__actions">{c.actions}</div> : null}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}

export default ScrollFilm;
