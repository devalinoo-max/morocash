import { toWhatsAppNumber } from '../../../utils/receiptHelpers';
import type { PrintDriver } from '../types';

/** Le reçu en texte, vers le client s'il a un numéro. */
export const shareDriver: PrintDriver = {
  id: 'share',
  isAvailable: async () => true,
  async print(job) {
    const text = encodeURIComponent(job.tickets.map((t) => t.shareText).join('\n\n'));
    const phone = job.tickets.length === 1 ? toWhatsAppNumber(job.tickets[0].sharePhone) : '';
    window.open(`https://wa.me/${phone}?text=${text}`, '_blank');
    return { status: 'sent' };
  },
};
