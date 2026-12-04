import React, { useEffect, useState } from 'react';
import { Bluetooth, ChevronRight, Loader2, RefreshCw, Usb, Wifi } from 'lucide-react';
import { printMessage } from '../../lib/print/messages';
import { searchPrinters } from '../../lib/print/printManager';
import { toPrintError, type PrintErrorCode, type PrinterInfo, type SearchUpdate } from '../../lib/print/types';
import { ghostBtn } from './PrintSheet';

const LINKS = {
  bluetooth: { Icon: Bluetooth, label: 'Bluetooth' },
  usb: { Icon: Usb, label: 'Câble USB' },
  network: { Icon: Wifi, label: 'Wi-Fi ou câble réseau' },
};

/** Les imprimantes autour de soi, au fur et à mesure qu'elles répondent. */
export const BridgeSearch: React.FC<{
  onPick: (printer: PrinterInfo) => void;
  onError: (code: PrintErrorCode) => void;
  onOther: () => void;
}> = ({ onPick, onError, onOther }) => {
  const [state, setState] = useState<SearchUpdate>({ searching: true, printers: [] });
  const [round, setRound] = useState(0);

  useEffect(() => {
    let stopped = false;
    setState({ searching: true, printers: [] });
    searchPrinters('bridge', (s) => !stopped && setState(s), () => stopped).catch((e) => {
      if (!stopped) onError(toPrintError(e, 'NOT_FOUND').code);
    });
    return () => {
      stopped = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [round]);

  const blocked: PrintErrorCode | null =
    state.searching || !state.bluetooth ? null : state.bluetooth === 'off' ? 'BLUETOOTH_OFF' : state.bluetooth === 'denied' ? 'PERMISSION' : null;

  return (
    <div className="space-y-3">
      {state.printers.length > 0 && <p className="text-[14px]">Touche ton imprimante.</p>}
      <ul className="space-y-2">
        {state.printers.map((p) => {
          const { Icon, label } = LINKS[p.link ?? 'bluetooth'];
          return (
            <li key={p.deviceId}>
              <button
                type="button"
                onClick={() => onPick(p)}
                className="w-full min-h-[60px] px-3 py-2 rounded-xl border border-mc-line hover:border-mc-primary hover:bg-mc-primary-tint/40 flex items-center gap-3 text-left transition-colors cursor-pointer"
              >
                <span className="w-10 h-10 rounded-xl bg-mc-primary-tint text-mc-primary flex items-center justify-center shrink-0">
                  <Icon className="w-5 h-5" />
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block text-[14px] font-bold truncate">{p.name}</span>
                  <span className="block text-[12px] text-mc-soft">{label}</span>
                </span>
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
              </button>
            </li>
          );
        })}
      </ul>
      {state.searching ? (
        <p role="status" className="flex items-center gap-2 text-[13px] text-mc-soft">
          <Loader2 className="w-4 h-4 animate-spin" /> Recherche des imprimantes autour de toi…
        </p>
      ) : (
        <>
          {blocked && <p className="text-[13.5px] font-medium">{printMessage(blocked)}</p>}
          {!blocked && state.printers.length === 0 && (
            <p className="text-[13.5px] font-medium">
              Aucune imprimante trouvée. Allume-la. Si elle est en Bluetooth, relie-la d’abord dans les réglages du téléphone.
            </p>
          )}
          <button type="button" className={ghostBtn} onClick={() => setRound(round + 1)}>
            <RefreshCw className="w-4 h-4" /> Rechercher encore
          </button>
        </>
      )}
      <button type="button" className={ghostBtn} onClick={onOther}>
        Un autre moyen
      </button>
    </div>
  );
};
