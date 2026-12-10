import React from 'react';
import { Banknote, MapPin, Smartphone } from 'lucide-react';

const PAYS = ["Côte d'Ivoire", 'Sénégal', 'Burkina Faso', 'Mali', 'Bénin, bientôt', 'Togo, bientôt'];
const PAIEMENTS = ['Wave', 'Orange Money', 'MTN MoMo', 'Moov Money', 'Espèces'];

const Ligne: React.FC<{ items: readonly string[]; sens: 'gauche' | 'droite'; icone: 'pays' | 'paiement' }> = ({ items, sens, icone }) => {
  const doubles = [...items, ...items];
  return (
    <div className="lv2-defile-zone overflow-hidden">
      <ul className="lv2-defile" data-sens={sens}>
        {doubles.map((t, i) => {
          const bientot = t.endsWith('bientôt');
          const Icone = icone === 'pays' ? MapPin : t === 'Espèces' ? Banknote : Smartphone;
          return (
            <li
              key={`${t}-${i}`}
              aria-hidden={i >= items.length}
              className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-[14px] font-bold whitespace-nowrap border ${
                bientot ? 'border-dashed border-[var(--line)] text-[var(--muted)]' : 'border-[var(--line)] bg-[var(--surface)]'
              }`}
            >
              <Icone
                className={`w-4 h-4 ${icone === 'pays' ? 'text-[var(--violet-text)]' : 'text-[var(--green-text)]'}`}
                aria-hidden
              />
              {t}
            </li>
          );
        })}
      </ul>
    </div>
  );
};

/** Deux rangées qui défilent en sens opposés : pays desservis, moyens de paiement. */
export const Bande: React.FC = () => (
  <section aria-label="Pays et moyens de paiement" className="border-y border-[var(--line)] bg-[var(--bg-alt)] py-9">
    <div className="max-w-[1240px] mx-auto space-y-4">
      <p className="kicker px-5 md:px-10">Disponible en Afrique de l&apos;Ouest</p>
      <Ligne items={PAYS} sens="gauche" icone="pays" />
      <p className="kicker px-5 md:px-10 pt-2">Tes clients paient comme ils veulent</p>
      <Ligne items={PAIEMENTS} sens="droite" icone="paiement" />
    </div>
  </section>
);
