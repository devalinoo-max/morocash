import { encodeJob } from '../receipt/escpos';
import { PrintError, chooserError, toPrintError, withTimeout, type PrintDriver, type PrinterInfo } from '../types';

/**
 * Connexion USB directe, sans paquet tiers : ceux du marché ne reconnaissent
 * que quelques marques et taisent les échecs d'écriture. Ici tout appareil
 * déclaré « imprimante » est accepté, et un échec remonte.
 */
const usb = (): any => (navigator as any).usb;

const PRINTER_CLASS = 7;
const CHUNK = 4096;

let device: any = null;

function findOutput(d: any): { iface: number; alternate: number; endpoint: number } | null {
  for (const i of d.configuration?.interfaces ?? []) {
    for (const alt of i.alternates) {
      if (alt.interfaceClass !== PRINTER_CLASS) continue;
      const out = alt.endpoints.find((e: any) => e.direction === 'out' && e.type === 'bulk');
      if (out) return { iface: i.interfaceNumber, alternate: alt.alternateSetting, endpoint: out.endpointNumber };
    }
  }
  return null;
}

async function open(d: any): Promise<number> {
  try {
    if (!d.opened) await d.open();
    if (!d.configuration) await d.selectConfiguration(1);
  } catch (e) {
    throw new PrintError('ACCESS_BLOCKED', e);
  }
  const out = findOutput(d);
  if (!out) throw new PrintError('NOT_A_PRINTER');
  try {
    await d.claimInterface(out.iface);
    if (out.alternate) await d.selectAlternateInterface(out.iface, out.alternate);
  } catch (e) {
    throw new PrintError('ACCESS_BLOCKED', e);
  }
  return out.endpoint;
}

const same = (d: any, printer?: PrinterInfo): boolean =>
  Boolean(d) && d.vendorId === printer?.vendorId && d.productId === printer?.productId;

export const webusbDriver: PrintDriver = {
  id: 'webusb',
  isAvailable: async () => Boolean(usb()),

  async discover() {
    let chosen: any;
    try {
      chosen = await usb().requestDevice({ filters: [{ classCode: PRINTER_CLASS }] });
    } catch (e) {
      throw chooserError(e);
    }
    // Ouverte tout de suite : mieux vaut apprendre ici que Windows la bloque.
    await open(chosen);
    device = chosen;
    return [
      {
        driver: 'webusb',
        name: chosen.productName?.trim() || 'Imprimante USB',
        vendorId: chosen.vendorId,
        productId: chosen.productId,
        serialNumber: chosen.serialNumber || undefined,
      },
    ];
  },

  async connect(printer) {
    const known: any[] = (await usb().getDevices()).filter((d: any) => same(d, printer));
    device = known.find((d) => printer?.serialNumber && d.serialNumber === printer.serialNumber) ?? known[0] ?? null;
    if (!device) throw new PrintError('NEEDS_RECONNECT');
    await open(device);
  },

  async print(job) {
    const bytes = await encodeJob(job);
    const printer = job.prefs.printer ?? undefined;
    if (!same(device, printer) || !device.opened) await webusbDriver.connect!(printer);
    const current = device;
    try {
      const endpoint = await open(current);
      for (let i = 0; i < bytes.length; i += CHUNK) {
        const r: any = await withTimeout(current.transferOut(endpoint, bytes.slice(i, i + CHUNK)), 15_000);
        if (r.status !== 'ok') throw new PrintError('DISCONNECTED', r.status);
      }
    } catch (e) {
      device = null;
      // Fermer annule l'envoi en suspens : rien ne sortira plus tard en double.
      await withTimeout(Promise.resolve(current.close()), 3000).catch(() => undefined);
      throw toPrintError(e, 'DISCONNECTED');
    }
    return { status: 'printed' };
  },
};
