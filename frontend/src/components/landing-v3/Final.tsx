import React from 'react';
import { FinalCTA, FooterLink, WhatsAppLink } from './buttons';
import { MarqueV3 } from './Nav';

/** Bandeau safran plein + footer avec MOROCASH géant coupé par le bas (board-06, partie basse). */
export const Final: React.FC = () => (
  <>
    <section className="bg-[var(--saffron)] text-[var(--bg)] px-5 md:px-10 py-24 md:py-32">
      <div className="max-w-[1280px] mx-auto">
        <h2 className="display text-[clamp(3rem,9vw,8.5rem)] max-w-[12ch]">Ce soir, compte ce qui te reste.</h2>
        <div className="mt-12">
          <FinalCTA />
        </div>
      </div>
    </section>

    <footer className="relative overflow-hidden pt-16">
      <div className="px-5 md:px-10 max-w-[1280px] mx-auto grid grid-cols-2 md:grid-cols-12 gap-10 text-[15px]">
        <div className="col-span-2 md:col-span-4 flex items-start gap-4">
          <MarqueV3 size={40} />
          <p className="text-[var(--muted)] max-w-[30ch]">Ventes, stock, dettes et bénéfice, pour les commerçants d’Afrique de l’Ouest.</p>
        </div>
        <div className="md:col-span-2">
          <p className="mono text-[12px] tracking-[0.12em] text-[var(--saffron)] mb-3">Produit</p>
          <ul className="space-y-2">
            <li><FooterLink href="#tarifs">Tarifs</FooterLink></li>
            <li><FooterLink href="/affiliation">Affiliation</FooterLink></li>
          </ul>
        </div>
        <div className="md:col-span-2">
          <p className="mono text-[12px] tracking-[0.12em] text-[var(--saffron)] mb-3">Légal</p>
          <ul className="space-y-2">
            <li><FooterLink href="/confidentialite">Confidentialité</FooterLink></li>
          </ul>
        </div>
        <div className="col-span-2 md:col-span-4 md:text-right">
          <p className="mono text-[12px] tracking-[0.12em] text-[var(--saffron)] mb-3">Nous écrire</p>
          <WhatsAppLink />
        </div>
      </div>
      <p
        aria-hidden
        className="display select-none text-[var(--ink)] text-[21.5vw] leading-[0.8] text-center mt-14 -mb-[4.2vw] whitespace-nowrap"
      >
        MOROCASH
      </p>
    </footer>
  </>
);
