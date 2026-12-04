import React, { useState } from 'react';
import { ChevronDown, Copy, Printer, Search, Trash2 } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { usePrintDevicePrefs, writePrefs } from '../../lib/print/devicePrefs';
import { driverLabel } from '../../lib/print/messages';
import { buildTestTicket } from '../../lib/print/receipt/ticket';
import { DRIVER_ICONS } from './driverIcon';
import { PaperChoice, choiceBtn } from './PaperChoice';
import { PendingReceipts } from './PendingReceipts';
import { ghostBtn, primaryBtn } from './PrintSheet';
import { openPrinterSetup, usePrint } from './printStore';
import { useDevice } from './useDevice';

const Row: React.FC<{ label: string; help?: string; checked: boolean; onChange: (v: boolean) => void }> = ({
  label,
  help,
  checked,
  onChange,
}) => (
  <div className="mc-setting-row flex items-center justify-between gap-4 py-3">
    <div className="min-w-0">
      <p className="text-[14px] font-bold">{label}</p>
      {help && <p className="text-[12.5px] text-mc-soft">{help}</p>}
    </div>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`w-12 h-7 rounded-full shrink-0 p-0.5 transition-colors cursor-pointer ${checked ? 'bg-mc-primary' : 'bg-slate-300'}`}
    >
      <span className={`block w-6 h-6 rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-5' : ''}`} />
    </button>
  </div>
);

const WindowsGuide: React.FC = () => {
  const { showToast } = useApp();
  const [open, setOpen] = useState(false);
  const target = `--kiosk-printing --app=${window.location.origin}`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(target);
      showToast('Texte copié', 'success');
    } catch {
      showToast('Copie impossible sur cet appareil', 'error');
    }
  };
  return (
    <div className="rounded-xl border border-mc-line">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="w-full min-h-12 px-4 py-3 flex items-center justify-between gap-3 text-left text-[14px] font-bold cursor-pointer"
      >
        Imprimer sans la fenêtre de Windows
        <ChevronDown className={`w-4 h-4 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="px-4 pb-4 space-y-3 text-[13.5px]">
          <ol className="list-decimal pl-5 space-y-1.5">
            <li>Dans Windows, mets ton imprimante de reçus « par défaut ».</li>
            <li>Sur le bureau, copie le raccourci de Chrome, puis fais un clic droit et « Propriétés ».</li>
            <li>Dans « Cible », va tout à la fin, ajoute un espace et colle ce texte :</li>
          </ol>
          <code className="block rounded-lg bg-slate-100 p-3 text-[12px] break-all">{target}</code>
          <button type="button" className={ghostBtn} onClick={() => void copy()}>
            <Copy className="w-4 h-4" /> Copier le texte
          </button>
          <p>Ferme toutes les fenêtres de Chrome, puis ouvre MoroCash avec ce raccourci. Les reçus sortent alors tout seuls.</p>
        </div>
      )}
    </div>
  );
};

/** Réglages > Imprimantes. Tout ici vaut pour CET appareil seulement. */
export const PrintersSection: React.FC = () => {
  const { settings } = useApp();
  const prefs = usePrintDevicePrefs();
  const found = useDevice();
  const { print, isPrinting } = usePrint();
  const { printer } = prefs;
  const Icon = printer ? DRIVER_ICONS[printer.driver] : Printer;
  const phone = Boolean(found?.device.android || found?.device.ios);
  // La coupe et le tiroir sont des ordres directs : la fenêtre d'impression les ignore.
  const direct = printer !== null && printer.driver !== 'system';

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-[18px] font-extrabold">Imprimantes</h2>
        <p className="text-[13px] text-mc-soft">Ces réglages valent seulement pour cet appareil.</p>
      </div>

      <PendingReceipts />

      <div className="rounded-xl border border-mc-line p-4 space-y-3">
        <div className="flex items-center gap-3">
          <span className="w-11 h-11 rounded-xl bg-mc-primary-tint text-mc-primary flex items-center justify-center shrink-0">
            <Icon className="w-5 h-5" />
          </span>
          <div className="flex-1 min-w-0">
            <p className="text-[15px] font-bold truncate">{printer ? printer.name : 'Aucune imprimante choisie'}</p>
            <p className="text-[12.5px] text-mc-soft">
              {printer ? driverLabel(printer.driver, phone) : 'Trois étapes suffisent pour la régler.'}
            </p>
          </div>
          {printer && (
            <button
              type="button"
              onClick={() => writePrefs({ printer: null })}
              aria-label="Oublier cette imprimante"
              title="Oublier cette imprimante"
              className="w-11 h-11 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center cursor-pointer shrink-0"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
        {printer && (
          <button type="button" className={primaryBtn} disabled={isPrinting} onClick={() => print([buildTestTicket(settings)])}>
            <Printer className="w-[18px] h-[18px]" /> Ticket test
          </button>
        )}
        <button type="button" className={printer ? ghostBtn : primaryBtn} onClick={() => openPrinterSetup()}>
          <Search className="w-[18px] h-[18px]" /> {printer ? 'Changer d’imprimante' : 'Rechercher une imprimante'}
        </button>
      </div>

      <PaperChoice value={prefs.paper} onChange={(paper) => writePrefs({ paper })} />

      <div>
        <p className="text-[13px] font-bold mb-2">Nombre de copies</p>
        <div className="grid grid-cols-2 gap-2">
          {([1, 2] as const).map((n) => (
            <button
              key={n}
              type="button"
              aria-pressed={prefs.copies === n}
              onClick={() => writePrefs({ copies: n })}
              className={choiceBtn(prefs.copies === n)}
            >
              {n === 1 ? '1 copie' : '2 copies'}
            </button>
          ))}
        </div>
      </div>

      <div className="divide-y divide-mc-line">
        {printer && printer.driver !== 'rawbt' && (
          <Row
            label="Imprimer automatiquement"
            help="Le reçu sort dès que la vente est validée."
            checked={prefs.autoPrint}
            onChange={(autoPrint) => writePrefs({ autoPrint })}
          />
        )}
        <Row label="Logo sur le reçu" checked={prefs.logo} onChange={(logo) => writePrefs({ logo })} />
        <Row
          label="Accents"
          help="Désactive si les lettres é, è, ç sortent mal."
          checked={prefs.accents}
          onChange={(accents) => writePrefs({ accents })}
        />
        {direct && (
          <>
            <Row label="Couper le papier" checked={prefs.cut} onChange={(cut) => writePrefs({ cut })} />
            <Row
              label="Ouvrir le tiroir-caisse"
              help="Quand le reçu d’une nouvelle vente sort automatiquement ou avec « Imprimer le reçu »."
              checked={prefs.openDrawer}
              onChange={(openDrawer) => writePrefs({ openDrawer })}
            />
          </>
        )}
      </div>

      {found?.device.windows && <WindowsGuide />}
    </div>
  );
};
