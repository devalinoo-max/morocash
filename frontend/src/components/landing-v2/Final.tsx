import React from 'react';
import { LogoMark } from '../common/Logo';
import { FinalCTA, FooterLink, WhatsAppLink } from './buttons';
import { BeneficeCarte } from './Heros';
import { Apparait, Etincelle } from './anim';
import { LIENS } from './Nav';
import { BONUS, GARANTIE, useOffre } from './offre';

/** Bloc final (la question du soir, et sa réponse en carte) puis footer toujours sombre. */
export const Final: React.FC = () => {
  const offre = useOffre();
  return (
  <>
    <section className="px-5 md:px-10 pb-24 md:pb-32">
      <Apparait className="max-w-[1240px] mx-auto rounded-[28px] bg-[var(--disc)] px-7 py-14 md:px-16 md:py-20 grid grid-cols-1 lg:grid-cols-[1.2fr_1fr] gap-12 items-center overflow-hidden">
        <div>
          <h2 className="display text-[clamp(2.3rem,5vw,4.25rem)]">
            Ce soir, <span className="whitespace-nowrap">sais-tu</span> ce que tu as <span className="accent">gagné</span> ?
          </h2>
          <p className="text-[18px] text-[var(--muted)] mt-6 max-w-[42ch]">
            Avec MoroCash, la réponse t&apos;attend chaque soir sur ton téléphone. Essaie gratuitement, sans carte bancaire.
          </p>
          {offre ? (
            <p className="text-[16px] font-bold text-[var(--green-text)] mt-4 max-w-[46ch]">
              + {BONUS.length} bonus offerts. {GARANTIE.court}.
            </p>
          ) : null}
          <div className="mt-9">
            <FinalCTA />
          </div>
        </div>
        <div className="relative w-full max-w-[520px] mx-auto lg:mr-0">
          <Etincelle className="absolute right-[4%] top-[6%] w-6 h-6 text-[var(--violet)]" />
          <Etincelle className="absolute left-[2%] bottom-[30%] w-4 h-4 text-[var(--violet)] opacity-70" />
          <img
            src="/assets/v2/il-final.webp"
            width={1000}
            height={757}
            alt="Illustration : un boutiquier lève les poings de joie derrière son comptoir"
            loading="lazy"
            decoding="async"
            className="w-full sm:w-[78%] sm:ml-auto h-auto"
          />
          <div className="relative mt-5 flex justify-center sm:block sm:mt-0 sm:absolute sm:bottom-[-6%] sm:-left-6">
            <div className="lv2-flotte">
              <BeneficeCarte titre="Ce soir, tu as gagné" montant="+ 21 350 F" className="w-[200px] md:w-[235px]" />
            </div>
          </div>
        </div>
      </Apparait>
    </section>

    <footer className="bg-[#0b0b12] text-[#f4f3fa] border-t border-[#24243a] px-5 md:px-10 pt-16 pb-10 text-[15px]">
      <div className="max-w-[1240px] mx-auto grid grid-cols-2 md:grid-cols-12 gap-10">
        <div className="col-span-2 md:col-span-4">
          <div className="flex items-center gap-2.5">
            <LogoMark size={38} />
            <span className="font-extrabold tracking-tight text-[20px]">MoroCash</span>
          </div>
          <p className="text-[#a3a1b8] mt-5 max-w-[30ch]">Ventes, stock, dettes et bénéfice, pour les commerçants d&apos;Afrique de l&apos;Ouest.</p>
        </div>
        <div className="md:col-span-3">
          <p className="font-bold mb-4">Produit</p>
          <ul className="space-y-2.5">
            {LIENS.map((l) => (
              <li key={l.id}>
                <FooterLink href={`#${l.id}`}>{l.label}</FooterLink>
              </li>
            ))}
          </ul>
        </div>
        <div className="md:col-span-2">
          <p className="font-bold mb-4">MoroCash</p>
          <ul className="space-y-2.5">
            <li><FooterLink href="/affiliation">Affiliation</FooterLink></li>
            <li><FooterLink href="/confidentialite">Confidentialité</FooterLink></li>
          </ul>
        </div>
        <div className="col-span-2 md:col-span-3">
          <p className="font-bold mb-4">Nous écrire</p>
          <WhatsAppLink />
        </div>
      </div>
      <p className="max-w-[1240px] mx-auto mt-14 pt-6 border-t border-[#24243a] text-[13px] text-[#a3a1b8]">
        © {new Date().getFullYear()} MoroCash. Côte d&apos;Ivoire, Sénégal, Burkina Faso, Mali.
      </p>
    </footer>
  </>
);
};
