import { encodeJob } from '../receipt/escpos';
import { PrintError, chooserError, toPrintError, withTimeout, type PrintDriver } from '../types';

const bluetooth = (): any => (navigator as any).bluetooth;

/** Services d'impression les plus répandus ; il faut les nommer pour y avoir droit. */
const SERVICES = [
  '000018f0-0000-1000-8000-00805f9b34fb',
  '49535343-fe7d-4ae5-8fa9-9fafd205e455',
  'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
  '0000ff00-0000-1000-8000-00805f9b34fb',
  '0000ffe0-0000-1000-8000-00805f9b34fb',
  '0000fee7-0000-1000-8000-00805f9b34fb',
  '0000ae30-0000-1000-8000-00805f9b34fb',
];
const CHUNK = 100;
const PAUSE_MS = 20;

let device: any = null;
let output: any = null;

async function open(d: any): Promise<any> {
  let services: any[];
  try {
    const server = await withTimeout<any>(d.gatt.connect(), 15_000);
    services = await withTimeout<any[]>(server.getPrimaryServices(), 10_000);
  } catch (e) {
    // Connecté mais aucun service connu : ce n'est pas une imprimante reconnue.
    const connected = d.gatt?.connected;
    d.gatt?.disconnect?.();
    throw new PrintError(connected && (e as Error)?.name === 'NotFoundError' ? 'NOT_A_PRINTER' : 'DISCONNECTED', e);
  }
  services.sort((a, b) => SERVICES.indexOf(a.uuid) - SERVICES.indexOf(b.uuid));
  for (const service of services) {
    const list: any[] = await withTimeout<any[]>(service.getCharacteristics(), 10_000).catch(() => []);
    const found = list.find((c) => c.properties.write || c.properties.writeWithoutResponse);
    if (found) return found;
  }
  d.gatt?.disconnect?.();
  throw new PrintError('NOT_A_PRINTER');
}

export const webbluetoothDriver: PrintDriver = {
  id: 'webbluetooth',
  async isAvailable() {
    if (!bluetooth()) return false;
    try {
      return (await bluetooth().getAvailability?.()) ?? true;
    } catch {
      return true;
    }
  },

  async discover() {
    let chosen: any;
    try {
      // Beaucoup d'imprimantes n'annoncent pas leur service : on montre tout.
      chosen = await bluetooth().requestDevice({ acceptAllDevices: true, optionalServices: SERVICES });
    } catch (e) {
      throw chooserError(e);
    }
    output = await open(chosen);
    device = chosen;
    return [{ driver: 'webbluetooth', name: chosen.name?.trim() || 'Imprimante Bluetooth', deviceId: chosen.id }];
  },

  async connect(printer) {
    if (device?.id !== printer?.deviceId) {
      const known: any[] = (await bluetooth().getDevices?.()) ?? [];
      device = known.find((d) => d.id === printer?.deviceId) ?? null;
    }
    // Beaucoup de navigateurs oublient l'appareil à la fermeture : un clic suffit.
    if (!device) throw new PrintError('NEEDS_RECONNECT');
    output = await open(device);
  },

  async print(job) {
    const bytes = await encodeJob(job);
    const printer = job.prefs.printer ?? undefined;
    if (device?.id !== printer?.deviceId || !device?.gatt?.connected || !output) {
      await webbluetoothDriver.connect!(printer);
    }
    try {
      for (let i = 0; i < bytes.length; i += CHUNK) {
        const part = bytes.slice(i, i + CHUNK);
        if (output.properties.write) {
          await withTimeout(output.writeValueWithResponse(part), 10_000);
        } else {
          await withTimeout(output.writeValueWithoutResponse(part), 10_000);
          await new Promise((r) => setTimeout(r, PAUSE_MS));
        }
      }
    } catch (e) {
      output = null;
      device?.gatt?.disconnect?.();
      throw toPrintError(e, 'DISCONNECTED');
    }
    return { status: 'printed' };
  },
};
