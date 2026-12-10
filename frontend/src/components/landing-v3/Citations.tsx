import React from 'react';

/** Une citation géante pleine largeur + deux petites (board-05, partie haute). Témoignages de la landing actuelle. */
export const Citations: React.FC = () => (
  <section className="px-5 md:px-10 py-28 md:py-36 border-t border-[var(--line)]">
    <div className="max-w-[1280px] mx-auto">
      <figure>
        <blockquote className="display text-[clamp(2.25rem,5.6vw,5rem)] leading-[1.02]">
          « Je croyais gagner beaucoup parce que la caisse était pleine. En vrai je perdais sur deux produits. »
        </blockquote>
        <figcaption className="flex items-center gap-4 mt-8">
          <img
            src="/assets/v3/portrait-pret-a-porter.webp"
            alt="Commerçant en prêt-à-porter à Cocody"
            width={240}
            height={240}
            loading="lazy"
            className="w-16 h-16 rounded-full object-cover border-2 border-[var(--saffron)]"
          />
          <span className="mono text-[14px] text-[var(--muted)]">Prêt-à-porter, Cocody</span>
        </figcaption>
      </figure>

      <div className="mt-16 md:mt-20 grid grid-cols-1 md:grid-cols-2 md:divide-x divide-[var(--line)] gap-y-12">
        <figure className="md:pr-12 flex gap-5">
          <span className="display text-[56px] leading-none text-[var(--saffron)]" aria-hidden>
            “
          </span>
          <div>
            <blockquote className="font-semibold text-[19px] leading-snug">
              Un client me devait 60 000 F depuis huit mois, je l’avais complètement oublié. Le jour où j’ai vu la liste, j’ai récupéré mon argent.
            </blockquote>
            <figcaption className="mono text-[13px] text-[var(--saffron)] mt-3">Cosmétiques, Yopougon</figcaption>
          </div>
        </figure>
        <figure className="md:pl-12 flex gap-5">
          <span className="display text-[56px] leading-none text-[var(--saffron)]" aria-hidden>
            “
          </span>
          <div>
            <blockquote className="font-semibold text-[19px] leading-snug">
              Le réseau coupe souvent à Adjamé. Je continue à enregistrer mes ventes, et quand ça revient, tout est là.
            </blockquote>
            <figcaption className="mono text-[13px] text-[var(--saffron)] mt-3">Alimentation, Adjamé</figcaption>
          </div>
        </figure>
      </div>
    </div>
  </section>
);
