import { encodeJob } from '../receipt/escpos';
import { PrintError, chooserError, toPrintError, withTimeout, type PrintDriver, type PrinterInfo } from '../types';

/** Port série, USB-série, ou Bluetooth classique déjà jumelé avec l'appareil. */
const serial = (): any => (navigator as any).serial;

const CHUNK = 512;
let port: any = null;

function infoOf(p: any): PrinterInfo {
  const i = p.getInfo?.() ?? {};
  return {
    driver: 'webserial',
    name: i.bluetoothServiceClassId ? 'Imprimante Bluetooth jumelée' : 'Imprimante par câble',
    vendorId: i.usbVendorId,
    productId: i.usbProductId,
    deviceId: i.bluetoothServiceClassId ? String(i.bluetoothServiceClassId) : undefined,
  };
}

async function open(p: any): Promise<void> {
  if (p.writable) return;
  try {
    await withTimeout(p.open({ baudRate: 9600, bufferSize: 4096 }), 15_000);
  } catch (e) {
    throw toPrintError(e, 'ACCESS_BLOCKED');
  }
}

export const webserialDriver: PrintDriver = {
  id: 'webserial',
  isAvailable: async () => Boolean(serial()),

  async discover() {
    let chosen: any;
    try {
      chosen = await serial().requestPort();
    } catch (e) {
      throw chooserError(e);
    }
    await open(chosen);
    port = chosen;
    return [infoOf(chosen)];
  },

  async connect(printer) {
    const ports: any[] = await serial().getPorts();
    const same = ports.filter((p) => {
      const i = infoOf(p);
      return i.vendorId === printer?.vendorId && i.productId === printer?.productId && i.deviceId === printer?.deviceId;
    });
    // Deux ports identiques : impossible de savoir lequel, on redemande.
    if (same.length !== 1) throw new PrintError('NEEDS_RECONNECT');
    port = same[0];
    await open(port);
  },

  async print(job) {
    const bytes = await encodeJob(job);
    if (!port?.writable) await webserialDriver.connect!(job.prefs.printer ?? undefined);
    const current = port;
    let writer: any = null;
    try {
      writer = current.writable.getWriter();
      for (let i = 0; i < bytes.length; i += CHUNK) {
        await withTimeout(writer.write(bytes.slice(i, i + CHUNK)), 15_000);
      }
      writer.releaseLock();
    } catch (e) {
      port = null;
      try {
        // Abandonner l'envoi : rien ne doit sortir plus tard en double.
        if (writer) await withTimeout(writer.abort(), 2000);
      } catch {
        // Port déjà perdu.
      }
      try {
        writer?.releaseLock();
        await withTimeout(current.close(), 3000);
      } catch {
        // Port déjà fermé.
      }
      throw toPrintError(e, 'DISCONNECTED');
    }
    return { status: 'printed' };
  },
};
