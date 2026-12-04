import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Loader2, Printer } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { usePrintDevicePrefs, writePrefs } from '../../lib/print/devicePrefs';
import { driverLabel, printMessage } from '../../lib/print/messages';
import { canOfferPont } from '../../lib/print/pont';
import { choosePrinter, hasOwnList, needsChoice, printWith, selectPrinter } from '../../lib/print/printManager';
import { buildTestTicket } from '../../lib/print/receipt/ticket';
import { toPrintError, type DriverId, type PrintErrorCode, type PrinterInfo } from '../../lib/print/types';
import { BridgeSearch } from './BridgeSearch';
import { DriverList } from './DriverList';
import { PaperChoice } from './PaperChoice';
import { PontOffer } from './PontOffer';
import { PrintSheet, ghostBtn, primaryBtn } from './PrintSheet';
import { closePrintUi, sendTo, type PrintRequest } from './printStore';
import { useDevice } from './useDevice';

const STEPS = ['Rechercher', 'Choisir', 'Ticket test'];

const Steps: React.FC<{ current: number }> = ({ current }) => (
  <ol className="grid grid-cols-3 gap-2" aria-label="Étapes">
    {STEPS.map((label, i) => (
      <li key={label} aria-current={i === current ? 'step' : undefined}>
        <span className={`block h-1.5 rounded-full ${i <= current ? 'bg-mc-primary' : 'bg-slate-200'}`} />
        <span className={`block mt-1 text-[11.5px] font-bold ${i === current ? 'text-mc-primary' : 'text-mc-soft'}`}>
          {i + 1}. {label}
        </span>
      </li>
    ))}
  </ol>
);

export const PrinterSetupSheet: React.FC<{ request: PrintRequest | null }> = ({ request }) => {
  const { settings } = useApp();
  const prefs = usePrintDevicePrefs();
  const found = useDevice();
  const [step, setStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [printer, setPrinter] = useState<PrinterInfo | null>(null);
  const [testing, setTesting] = useState(false);
  const [tested, setTested] = useState(false);
  const [listing, setListing] = useState(false);
  const [oldBluetooth, setOldBluetooth] = useState(false);

  const explain = (code: PrintErrorCode, id: DriverId) => setError(printMessage(code, id, found?.device.windows));

  // Dans le pont, la recherche démarre toute seule.
  const opened = useRef(false);
  useEffect(() => {
    if (!found || opened.current) return;
    opened.current = true;
    if (found.drivers[0] === 'bridge') setListing(true);
  }, [found]);

  const take = async (chosen: PrinterInfo) => {
    setError(null);
    setTested(false);
    try {
      await selectPrinter(chosen);
      setPrinter(chosen);
      setListing(false);
      setStep(2);
    } catch (e) {
      explain(toPrintError(e, 'NOT_FOUND').code, chosen.driver);
    }
  };

  const pick = async (id: DriverId) => {
    setError(null);
    setOldBluetooth(false);
    setTested(false);
    if (hasOwnList(id)) {
      setListing(true);
      return;
    }
    if (!needsChoice(id)) {
      const chosen = { driver: id, name: driverLabel(id, Boolean(found?.device.android || found?.device.ios)) };
      writePrefs({ printer: chosen });
      setPrinter(chosen);
      setStep(2);
      return;
    }
    setStep(1);
    try {
      setPrinter(await choosePrinter(id));
      setStep(2);
    } catch (e) {
      const { code } = toPrintError(e, 'NOT_FOUND');
      explain(code, id);
      setOldBluetooth(id === 'webbluetooth' && (code === 'CANCELLED' || code === 'NOT_A_PRINTER'));
      setStep(0);
    }
  };

  const test = async () => {
    if (!printer) return;
    setTesting(true);
    setError(null);
    try {
      await printWith(printer.driver, [buildTestTicket(settings)]);
      setTested(true);
    } catch (e) {
      setError(printMessage(toPrintError(e, 'DISCONNECTED').code, printer.driver, found?.device.windows));
    } finally {
      setTesting(false);
    }
  };

  const again = () => {
    setError(null);
    setListing(printer !== null && hasOwnList(printer.driver));
    setStep(0);
  };

  const finish = () => {
    if (request && printer) void sendTo(request, printer.driver);
    else closePrintUi();
  };

  // WhatsApp n'est pas une imprimante ; il a déjà son bouton sur le reçu.
  const choices = (found?.drivers ?? []).filter((d) => d !== 'share');

  const offerPont = canOfferPont(found?.device) && (oldBluetooth || found?.device.builtInPrinter);

  return (
    <PrintSheet title="Ton imprimante" onClose={closePrintUi}>
      <Steps current={step} />
      {step === 0 && offerPont && (
        <PontOffer builtIn={found?.device.builtInPrinter && !oldBluetooth} />
      )}
      {error && !(offerPont && oldBluetooth) && (
        <div role="alert" className="flex gap-3 rounded-xl bg-amber-50 border border-amber-200 p-3">
          <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <p className="text-[13.5px] font-medium leading-snug">{error}</p>
        </div>
      )}

      {step === 0 && listing && (
        <BridgeSearch
          onPick={(p) => void take(p)}
          onError={(code) => explain(code, 'bridge')}
          onOther={() => {
            setError(null);
            setListing(false);
          }}
        />
      )}

      {step === 0 && !listing && (
        <>
          <p className="text-[14px]">Allume ton imprimante, puis dis comment elle est reliée.</p>
          {found ? (
            <DriverList found={found} drivers={choices} onPick={(id) => void pick(id)} />
          ) : (
            <p className="flex items-center gap-2 text-[13px] text-mc-soft">
              <Loader2 className="w-4 h-4 animate-spin" /> Recherche…
            </p>
          )}
          {request && (
            <button type="button" className={ghostBtn} onClick={() => void sendTo(request, 'system')}>
              Imprimer sans rien régler
            </button>
          )}
        </>
      )}

      {step === 1 && (
        <div className="py-6 text-center space-y-3">
          <Loader2 className="w-8 h-8 mx-auto text-mc-primary animate-spin" />
          <p className="text-[15px] font-bold">Choisis ton imprimante dans la fenêtre qui s’ouvre</p>
          <p className="text-[13px] text-mc-soft">Touche son nom, puis « Associer » ou « Connecter ».</p>
        </div>
      )}

      {step === 2 && printer && (
        <>
          <div className="flex items-center gap-3 rounded-xl bg-emerald-50 border border-emerald-200 p-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <p className="text-[14px] font-bold truncate">{printer.name}</p>
          </div>
          <PaperChoice value={prefs.paper} onChange={(paper) => writePrefs({ paper })} />
          <button type="button" className={tested ? ghostBtn : primaryBtn} disabled={testing} onClick={() => void test()}>
            {testing ? <Loader2 className="w-[18px] h-[18px] animate-spin" /> : <Printer className="w-[18px] h-[18px]" />}
            {tested ? 'Refaire un ticket test' : 'Ticket test'}
          </button>
          {tested && (
            <button type="button" className={primaryBtn} onClick={finish}>
              {request ? 'C’est bon, imprimer le reçu' : 'C’est bon, terminer'}
            </button>
          )}
          <button type="button" className={ghostBtn} onClick={again}>
            Choisir une autre imprimante
          </button>
        </>
      )}
    </PrintSheet>
  );
};
