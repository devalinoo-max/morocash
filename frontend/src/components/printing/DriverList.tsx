import React from 'react';
import { ChevronRight } from 'lucide-react';
import { driverLabel } from '../../lib/print/messages';
import type { DriverId } from '../../lib/print/types';
import { DRIVER_ICONS } from './driverIcon';
import type { PrintDevice } from './useDevice';

function hint(id: DriverId, d: PrintDevice): string {
  switch (id) {
    case 'bridge':
      return 'Recherche toutes les imprimantes autour de toi';
    case 'webusb':
      return 'Branchée avec un câble USB';
    case 'webbluetooth':
      return 'Allume-la et garde-la près de toi';
    case 'webserial':
      return 'Déjà reliée à cet appareil';
    case 'rawbt':
      return d.device.builtInPrinter ? 'Pour l’imprimante de ton terminal' : 'Pour tout Bluetooth, avec l’application gratuite';
    case 'system':
      return d.device.ios ? 'Imprimante AirPrint' : 'Déjà installée sur cet appareil';
    case 'share':
      return 'Envoyer le reçu au client';
    default:
      return 'Voir le ticket à l’écran';
  }
}

export const DriverList: React.FC<{
  found: PrintDevice;
  drivers: DriverId[];
  onPick: (id: DriverId) => void;
}> = ({ found, drivers, onPick }) => (
  <ul className="space-y-2">
    {drivers.map((id) => {
      const Icon = DRIVER_ICONS[id];
      return (
        <li key={id}>
          <button
            type="button"
            onClick={() => onPick(id)}
            className="w-full min-h-[60px] px-3 py-2 rounded-xl border border-mc-line hover:border-mc-primary hover:bg-mc-primary-tint/40 flex items-center gap-3 text-left transition-colors cursor-pointer"
          >
            <span className="w-10 h-10 rounded-xl bg-mc-primary-tint text-mc-primary flex items-center justify-center shrink-0">
              <Icon className="w-5 h-5" />
            </span>
            <span className="flex-1 min-w-0">
              <span className="block text-[14px] font-bold">{driverLabel(id, found.device.android || found.device.ios)}</span>
              <span className="block text-[12px] text-mc-soft">{hint(id, found)}</span>
            </span>
            <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
          </button>
        </li>
      );
    })}
  </ul>
);
