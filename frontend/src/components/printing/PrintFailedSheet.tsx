import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { printMessage } from '../../lib/print/messages';
import { canOfferPont } from '../../lib/print/pont';
import { needsChoice } from '../../lib/print/printManager';
import { TEST_TICKET_ID } from '../../lib/print/receipt/ticket';
import type { DriverId } from '../../lib/print/types';
import { DriverList } from './DriverList';
import { PontOffer } from './PontOffer';
import { PrintSheet, primaryBtn } from './PrintSheet';
import { chooseAndSend, closePrintUi, sendTo, type PrintUiState } from './printStore';
import { useDevice } from './useDevice';

/**
 * L'impression a échoué. On ne bascule pas tout seul sur un autre moyen : le
 * ticket est peut-être déjà à moitié sorti, et deux reçus valent un doute.
 */
export const PrintFailedSheet: React.FC<{ state: Extract<PrintUiState, { view: 'failed' }> }> = ({ state }) => {
  const { request, code, driver } = state;
  const found = useDevice();
  const isTest = request.tickets[0]?.id === TEST_TICKET_ID;
  const reconnect = needsChoice(driver) && (code === 'NEEDS_RECONNECT' || code === 'CANCELLED' || code === 'PERMISSION');
  const others = (found?.drivers ?? []).filter((d) => d !== driver && !(isTest && d === 'share'));

  const pick = (id: DriverId) => void (needsChoice(id) ? chooseAndSend(request, id) : sendTo(request, id));

  return (
    <PrintSheet title={isTest ? 'Le ticket test n’est pas sorti' : 'Le reçu n’est pas sorti'} onClose={closePrintUi}>
      {driver === 'webbluetooth' && (code === 'CANCELLED' || code === 'NOT_A_PRINTER') && canOfferPont(found?.device) ? (
        <PontOffer />
      ) : (
        <div role="alert" className="flex gap-3 rounded-xl bg-amber-50 border border-amber-200 p-3">
          <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <p className="text-[13.5px] font-medium leading-snug">{printMessage(code, driver, found?.device.windows)}</p>
        </div>
      )}
      <button
        type="button"
        className={primaryBtn}
        onClick={() => void (reconnect ? chooseAndSend(request, driver) : sendTo(request, driver))}
      >
        <RefreshCw className="w-[18px] h-[18px]" />
        {reconnect ? 'Reconnecter' : 'Réessayer'}
      </button>
      {found && others.length > 0 && (
        <div className="space-y-2">
          <p className="text-[12px] font-bold text-mc-soft">Ou choisis un autre moyen</p>
          <DriverList found={found} drivers={others} onPick={pick} />
        </div>
      )}
      {!isTest && (
        <p className="text-[12px] text-mc-soft">Rien n’est perdu. Le reçu reste gardé dans « Mes reçus ».</p>
      )}
    </PrintSheet>
  );
};
