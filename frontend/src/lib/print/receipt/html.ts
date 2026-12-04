import QRCode from 'qrcode';
import type { PaperWidth, PrintJob } from '../types';
import { columnsFor, layoutTicket } from './layout';
import { logoCanvas } from './logo';

export const escapeHtml = (s: string): string => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** 32 colonnes sur 48 mm, 48 sur 72 mm : 1,5 mm par caractère, soit 0,6 em. */
export const ticketCss = (paper: PaperWidth, root: string): string => `
${root}{margin:0;background:#fff;color:#000;font-family:'Courier New',Courier,monospace;font-size:2.45mm;line-height:1.3}
${root} .t{width:${paper === 80 ? 72 : 48}mm;margin:0 auto;padding:2mm 0 4mm}
${root} .t+.t{break-before:page;page-break-before:always}
${root} .l{white-space:pre;overflow:hidden;min-height:1.3em}
${root} .c{text-align:center}
${root} .b{font-weight:700}
${root} .g{transform:scaleY(1.5);margin:.9mm 0}
${root} .i{display:block;margin:1mm auto;max-width:40mm;max-height:22mm;filter:grayscale(1) contrast(1.4)}
${root} .q{display:block;margin:1.5mm auto;width:26mm;height:26mm}`;

export async function ticketsBodyHtml(job: PrintJob): Promise<string> {
  const { prefs } = job;
  let html = '';
  for (const ticket of job.tickets) {
    const logo = prefs.logo ? await logoCanvas(ticket.logoUrl, 320) : null;
    let body = logo ? `<img class="i" alt="" src="${logo.toDataURL('image/png')}">` : '';
    for (const line of layoutTicket(ticket, columnsFor(prefs.paper), prefs.accents)) {
      if (line.k === 'qr') {
        const svg = await QRCode.toString(line.data, { type: 'svg', margin: 0, errorCorrectionLevel: 'M' });
        body += svg.replace('<svg', '<svg class="q"');
      } else {
        const cls = `l${line.center ? ' c' : ''}${line.bold ? ' b' : ''}${line.big ? ' g' : ''}`;
        body += `<div class="${cls}">${escapeHtml(line.text)}</div>`;
      }
    }
    html += `<div class="t">${body}</div>`.repeat(prefs.copies);
  }
  return html;
}

export const pageCss = (paper: PaperWidth): string => `@page{size:${paper}mm auto;margin:0}`;
