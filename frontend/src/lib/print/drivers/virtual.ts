import { encodeJob } from '../receipt/escpos';
import { ticketCss, ticketsBodyHtml } from '../receipt/html';
import type { PrintDriver } from '../types';

export const VIRTUAL_PRINT_EVENT = 'mc-impression-virtuelle';

export interface VirtualPrint {
  html: string;
  css: string;
  bytes: number;
}

/** Développement : passe par le vrai encodeur, puis montre le ticket à l'écran. */
export const virtualDriver: PrintDriver = {
  id: 'virtual',
  isAvailable: async () => Boolean(import.meta.env?.DEV),
  async print(job) {
    const bytes = await encodeJob(job);
    const detail: VirtualPrint = {
      html: await ticketsBodyHtml(job),
      css: ticketCss(job.prefs.paper, '#mc-ticket-virtuel'),
      bytes: bytes.length,
    };
    window.dispatchEvent(new CustomEvent(VIRTUAL_PRINT_EVENT, { detail }));
    return { status: 'printed' };
  },
};
