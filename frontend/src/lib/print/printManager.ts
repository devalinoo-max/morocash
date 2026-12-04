import { readPrefs, writePrefs } from './devicePrefs';
import type { DeviceInfo } from './detectDevice';
import { bridge, bridgeDriver } from './drivers/bridge';
import { rawbtDriver } from './drivers/rawbt';
import { shareDriver } from './drivers/share';
import { systemDriver } from './drivers/system';
import { virtualDriver } from './drivers/virtual';
import { webbluetoothDriver } from './drivers/webbluetooth';
import { webserialDriver } from './drivers/webserial';
import { webusbDriver } from './drivers/webusb';
import type { Ticket } from './receipt/ticket';
import { PrintError, toPrintError, type DriverId, type PrintDriver, type PrinterInfo, type PrintResult, type SearchUpdate } from './types';

/** Du plus direct au plus universel : l'ordre dans lequel les moyens sont proposés. */
const DRIVERS: PrintDriver[] = [
  bridgeDriver,
  webusbDriver,
  webbluetoothDriver,
  webserialDriver,
  rawbtDriver,
  systemDriver,
  shareDriver,
  virtualDriver,
];

export const driverById = (id: DriverId): PrintDriver | undefined => DRIVERS.find((d) => d.id === id);

/** Le moyen parle à l'imprimante elle-même, qu'il faut d'abord choisir. */
export const needsChoice = (id: DriverId): boolean => Boolean(driverById(id)?.discover ?? driverById(id)?.search);

/** Le moyen a sa propre liste d'imprimantes, montrée dans l'assistant. */
export const hasOwnList = (id: DriverId): boolean => Boolean(driverById(id)?.search);

/** Dans le pont, lui seul parle aux imprimantes : les moyens du navigateur n'y marchent pas. */
const IN_BRIDGE: DriverId[] = ['bridge', 'system', 'share', 'virtual'];

/** iPhone et iPad n'ouvrent aucune connexion directe : fenêtre d'impression ou WhatsApp. */
export function allowedOn(id: DriverId, device: DeviceInfo): boolean {
  if (bridge()) return IN_BRIDGE.includes(id);
  return device.ios ? id === 'system' || id === 'share' : true;
}

export async function availableDrivers(device: DeviceInfo): Promise<DriverId[]> {
  const list: DriverId[] = [];
  for (const d of DRIVERS) {
    if (allowedOn(d.id, device) && (await d.isAvailable().catch(() => false))) list.push(d.id);
  }
  // Terminal avec imprimante intégrée : RawBT sait lui parler, il passe devant.
  if (device.builtInPrinter && list.includes('rawbt')) return ['rawbt', ...list.filter((d) => d !== 'rawbt')];
  return list;
}

/** Ouvre la fenêtre de choix du navigateur : à appeler directement dans un clic. */
export async function choosePrinter(id: DriverId): Promise<PrinterInfo> {
  const driver = driverById(id);
  if (!driver?.discover) throw new PrintError('UNAVAILABLE');
  try {
    const [printer] = await driver.discover();
    if (!printer) throw new PrintError('NOT_FOUND');
    writePrefs({ printer });
    return printer;
  } catch (e) {
    throw toPrintError(e, 'NOT_FOUND');
  }
}

export async function searchPrinters(
  id: DriverId,
  onUpdate: (state: SearchUpdate) => void,
  stopped: () => boolean
): Promise<void> {
  const driver = driverById(id);
  if (!driver?.search) throw new PrintError('UNAVAILABLE');
  await driver.search(onUpdate, stopped);
}

/** Imprimante touchée dans la liste du pont. */
export async function selectPrinter(printer: PrinterInfo): Promise<void> {
  await driverById(printer.driver)?.connect?.(printer);
  writePrefs({ printer });
}

let busy: Promise<unknown> = Promise.resolve();

/** Un travail à la fois : deux envois mêlés donneraient un ticket illisible. */
export function printWith(id: DriverId, tickets: Ticket[], isNewSale = false): Promise<PrintResult> {
  const driver = driverById(id);
  const run = async (): Promise<PrintResult> => {
    if (!driver) throw new PrintError('UNAVAILABLE');
    try {
      return await driver.print({ tickets, prefs: readPrefs(), isNewSale });
    } catch (e) {
      throw toPrintError(e, 'DISCONNECTED');
    }
  };
  // WhatsApp part tout de suite : le navigateur n'ouvre un onglet que dans le clic.
  if (id === 'share') return run();
  const next = busy.then(run, run);
  busy = next.catch(() => undefined);
  return next;
}
