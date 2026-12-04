import type { PrintJob } from '../types';
import { columnsFor, layoutTicket } from './layout';
import { logoCanvas } from './logo';
import type { Ticket } from './ticket';

async function encodeOne(ticket: Ticket, job: PrintJob, openDrawer: boolean): Promise<Uint8Array> {
  // Chargé à la demande : celui qui n'imprime pas ne paie pas l'encodeur au démarrage.
  const { default: ReceiptPrinterEncoder } = await import('@point-of-sale/receipt-printer-encoder');
  const { prefs } = job;
  const columns = columnsFor(prefs.paper);
  const encoder = new ReceiptPrinterEncoder({ language: 'esc-pos', columns, codepageMapping: 'epson', feedBeforeCut: 4 });
  encoder.initialize().codepage(prefs.accents ? 'cp858' : 'cp437');

  const logo = prefs.logo ? await logoCanvas(ticket.logoUrl, prefs.paper === 80 ? 320 : 240) : null;
  if (logo) {
    encoder.align('center').image(logo, logo.width, logo.height, 'atkinson').align('left');
  }
  for (const line of layoutTicket(ticket, columns, prefs.accents)) {
    if (line.k === 'qr') {
      encoder.align('center').qrcode(line.data, { model: 2, size: 4, errorlevel: 'm' }).align('left');
      continue;
    }
    encoder
      .align(line.center ? 'center' : 'left')
      .bold(line.bold)
      .size(1, line.big ? 2 : 1)
      .line(line.text);
  }
  encoder.align('left').bold(false).size(1, 1);
  if (prefs.cut) encoder.cut('partial');
  else encoder.newline(4);
  if (openDrawer) encoder.pulse();
  return encoder.encode();
}

/** Tous les tickets, copies comprises, en un seul envoi. */
export async function encodeJob(job: PrintJob): Promise<Uint8Array> {
  const parts: Uint8Array[] = [];
  for (const ticket of job.tickets) {
    for (let copy = 0; copy < job.prefs.copies; copy++) {
      const drawer = Boolean(job.isNewSale && job.prefs.openDrawer && copy === 0);
      parts.push(await encodeOne(ticket, job, drawer));
    }
  }
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}
