import { useSyncExternalStore } from 'react';
import type { DevicePrintPrefs } from './types';

const KEY = 'morocash_impression_appareil';

export const DEFAULT_PREFS: DevicePrintPrefs = {
  printer: null,
  paper: 58,
  autoPrint: false,
  copies: 1,
  logo: true,
  accents: true,
  cut: true,
  openDrawer: false,
};

let current: DevicePrintPrefs | null = null;
const listeners = new Set<() => void>();

export function readPrefs(): DevicePrintPrefs {
  if (!current) {
    try {
      current = { ...DEFAULT_PREFS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
    } catch {
      current = DEFAULT_PREFS;
    }
  }
  return current!;
}

export function writePrefs(patch: Partial<DevicePrintPrefs>): void {
  current = { ...readPrefs(), ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    // Stockage plein ou interdit : le choix vaut au moins pour cette ouverture.
  }
  listeners.forEach((l) => l());
}

function subscribe(l: () => void): () => void {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export function usePrintDevicePrefs(): DevicePrintPrefs {
  return useSyncExternalStore(subscribe, readPrefs);
}
