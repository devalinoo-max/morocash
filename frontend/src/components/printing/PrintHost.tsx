import React, { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { VIRTUAL_PRINT_EVENT, type VirtualPrint } from '../../lib/print/drivers/virtual';
import { PrintFailedSheet } from './PrintFailedSheet';
import { PrintSheet } from './PrintSheet';
import { PrinterSetupSheet } from './PrinterSetupSheet';
import { usePrintUi } from './printStore';

/** Développement : ce que l'imprimante virtuelle vient de « sortir ». */
const VirtualTicket: React.FC = () => {
  const [ticket, setTicket] = useState<VirtualPrint | null>(null);
  useEffect(() => {
    const onPrint = (e: Event) => setTicket((e as CustomEvent<VirtualPrint>).detail);
    window.addEventListener(VIRTUAL_PRINT_EVENT, onPrint);
    return () => window.removeEventListener(VIRTUAL_PRINT_EVENT, onPrint);
  }, []);
  if (!ticket) return null;
  return (
    <PrintSheet title={`Imprimante virtuelle (${ticket.bytes} octets)`} onClose={() => setTicket(null)}>
      <style>{ticket.css}</style>
      <div className="bg-slate-100 p-3 overflow-x-auto">
        <div className="w-fit mx-auto">
          <div id="mc-ticket-virtuel" dangerouslySetInnerHTML={{ __html: ticket.html }} />
        </div>
      </div>
    </PrintSheet>
  );
};

/** Les fenêtres d'impression, montées une seule fois pour toute l'application. */
export const PrintHost: React.FC = () => {
  const ui = usePrintUi();
  return (
    <>
      {ui.view === 'busy' && (
        <div role="status" className="fixed bottom-24 md:bottom-6 inset-x-0 z-[120] flex justify-center pointer-events-none">
          <span className="rounded-full bg-mc-ink text-white text-[13px] font-bold px-4 py-2.5 shadow-lg flex items-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin" /> Impression en cours…
          </span>
        </div>
      )}
      {ui.view === 'failed' && <PrintFailedSheet state={ui} />}
      {ui.view === 'setup' && <PrinterSetupSheet request={ui.request} />}
      {import.meta.env?.DEV && <VirtualTicket />}
    </>
  );
};
