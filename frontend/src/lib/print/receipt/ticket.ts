import type { Sale, ShopSettings, Versement } from '../../../types';
import { formatPaymentMethod } from '../../../utils/formatters';
import {
  generateReceiptWhatsAppText,
  receiptPhone,
  receiptVerifyUrl,
  resolveReceiptMessage,
  resolveReceiptNotes,
} from '../../../utils/receiptHelpers';
import { orderLabel, versementLabel, versementWhatsAppText, versementsOfSale } from '../../../utils/versements';
import { fcfa, groupDigits } from './text';

/** Le contenu d'un reçu, sans largeur ni imprimante : l'unique source des rendus. */
export type Block =
  | { k: 'text'; text: string; align?: 'left' | 'center'; bold?: boolean; big?: boolean }
  | { k: 'pair'; left: string; right: string; bold?: boolean; big?: boolean }
  | { k: 'rule' }
  | { k: 'qr'; data: string };

export interface Ticket {
  id: string;
  title: string;
  logoUrl: string | null;
  blocks: Block[];
  shareText: string;
  sharePhone: string;
}

export interface TicketOptions {
  isMerchantCopy?: boolean;
  customerDebt?: number;
}

export const TEST_TICKET_ID = 'ticket-test';

const two = (n: number) => String(n).padStart(2, '0');

export function ticketDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${two(d.getDate())}/${two(d.getMonth() + 1)}/${d.getFullYear()} ${two(d.getHours())}:${two(d.getMinutes())}`;
}

function flags(settings: ShopSettings) {
  const rs = settings.receiptSettings;
  return {
    logo: (rs ? rs.showLogo : settings.showLogo) !== false,
    shopName: rs?.showShopName !== false,
    phone: rs ? rs.showPhone : settings.showPhone,
    address: rs ? rs.showAddress : Boolean(settings.adresse),
    seller: rs?.showSellerName !== false,
    customer: rs?.showCustomerName !== false,
    qr: rs?.showQrCode !== false,
    message: rs?.showMessage !== false,
    watermark: rs?.showWatermark !== false,
  };
}

function header(settings: ShopSettings): Block[] {
  const f = flags(settings);
  const blocks: Block[] = [];
  const name = settings.shopName?.trim();
  if (f.shopName && name) blocks.push({ k: 'text', text: name, align: 'center', bold: true, big: true });
  const place = (settings.adresse || settings.city)?.trim();
  if (f.address && place) blocks.push({ k: 'text', text: place, align: 'center' });
  const phone = receiptPhone(settings);
  if (f.phone && phone) blocks.push({ k: 'text', text: `Tél : ${phone}`, align: 'center' });
  blocks.push({ k: 'rule' });
  return blocks;
}

function footer(settings: ShopSettings, qrData: string): Block[] {
  const f = flags(settings);
  const blocks: Block[] = [{ k: 'rule' }];
  const message = resolveReceiptMessage(settings);
  if (f.message && message) blocks.push({ k: 'text', text: message, align: 'center' });
  for (const note of resolveReceiptNotes(settings)) blocks.push({ k: 'text', text: note, align: 'center' });
  if (f.qr && qrData) blocks.push({ k: 'qr', data: qrData });
  if (f.watermark) blocks.push({ k: 'text', text: 'Propulsé par MoroCash', align: 'center' });
  return blocks;
}

function itemBlocks(list: { name: string; quantity: number; unitPrice: number; total: number }[]): Block[] {
  return list.flatMap<Block>((it) => [
    { k: 'text', text: it.name },
    { k: 'pair', left: `  ${it.quantity} x ${groupDigits(it.unitPrice)}`, right: groupDigits(it.total) },
  ]);
}

const logoOf = (s: ShopSettings) => (flags(s).logo ? s.logoTransparentUrl || s.logoUrl || null : null);

export function buildSaleTicket(sale: Sale, settings: ShopSettings, options: TicketOptions = {}): Ticket {
  const f = flags(settings);
  const blocks = header(settings);

  if (sale.isCancelled) blocks.push({ k: 'text', text: '*** COMMANDE ANNULÉE ***', align: 'center', bold: true });
  if (options.isMerchantCopy) blocks.push({ k: 'text', text: 'COPIE COMMERÇANT', align: 'center', bold: true });
  blocks.push({ k: 'pair', left: 'Reçu', right: sale.reference });
  blocks.push({ k: 'pair', left: 'Date', right: ticketDate(sale.createdAt) });
  if (f.seller && sale.sellerName?.trim()) blocks.push({ k: 'pair', left: 'Caissier', right: sale.sellerName.trim() });
  if (f.customer) blocks.push({ k: 'pair', left: 'Client', right: sale.customerName?.trim() || 'Client de passage' });
  blocks.push({ k: 'rule' }, ...itemBlocks(sale.items), { k: 'rule' });

  const delivery = sale.deliveryFee || 0;
  const discount = sale.discount || 0;
  if (discount > 0 || delivery > 0) {
    blocks.push({ k: 'pair', left: 'Sous-total', right: fcfa(sale.subtotal || sale.totalAmount + discount - delivery) });
  }
  if (discount > 0) {
    const pct = sale.discountMode === 'PERCENTAGE' && sale.discountValue ? ` (${sale.discountValue} %)` : '';
    blocks.push({ k: 'pair', left: `Remise${pct}`, right: `-${fcfa(discount)}` });
  }
  if (delivery > 0) blocks.push({ k: 'pair', left: 'Livraison', right: fcfa(delivery) });
  blocks.push({ k: 'pair', left: 'TOTAL', right: fcfa(sale.totalAmount), bold: true, big: true });

  if (sale.isCancelled) {
    blocks.push({ k: 'text', text: 'Commande annulée : rien n’est dû', align: 'center', bold: true });
    // Note interne : jamais sur la copie remise au client.
    if (options.isMerchantCopy && sale.cancelReason) blocks.push({ k: 'text', text: `Motif : ${sale.cancelReason}` });
  } else {
    const versements = versementsOfSale(sale).filter((v) => !v.isCancelled);
    if (versements.length > 1) {
      for (const v of versements) {
        blocks.push({
          k: 'pair',
          left: `${ticketDate(v.createdAt).slice(0, 5)} ${formatPaymentMethod(v.method)}`,
          right: fcfa(v.amount),
        });
      }
      blocks.push({ k: 'pair', left: 'Payé', right: fcfa(sale.paidAmount) });
    } else if (sale.paidAmount > 0) {
      blocks.push({ k: 'pair', left: `Payé (${formatPaymentMethod(sale.paymentMethod)})`, right: fcfa(sale.paidAmount) });
    }
    if (sale.remainingAmount > 0) {
      blocks.push({ k: 'pair', left: 'Reste à payer', right: fcfa(sale.remainingAmount), bold: true });
    } else {
      blocks.push({ k: 'text', text: 'PAYÉ EN ENTIER', align: 'center', bold: true });
    }
  }
  if (options.isMerchantCopy && options.customerDebt) {
    blocks.push({ k: 'pair', left: 'Dette totale du client', right: fcfa(options.customerDebt), bold: true });
  }

  blocks.push(...footer(settings, receiptVerifyUrl(sale, settings)));
  return {
    id: `${sale.clientUuid || sale.id}${options.isMerchantCopy ? ':commercant' : ''}`,
    title: sale.reference,
    logoUrl: logoOf(settings),
    blocks,
    shareText: generateReceiptWhatsAppText(sale, settings),
    sharePhone: sale.customerPhone ?? '',
  };
}

export function buildVersementTicket(v: Versement, settings: ShopSettings, historique: Versement[] = []): Ticket {
  const f = flags(settings);
  const number = v.isPending || !v.receiptNumber ? 'En attente d’envoi' : v.receiptNumber;
  const blocks = header(settings);
  blocks.push({ k: 'text', text: 'REÇU DE PAIEMENT', align: 'center', bold: true });
  if (v.isCancelled) blocks.push({ k: 'text', text: '*** VERSEMENT ANNULÉ ***', align: 'center', bold: true });
  blocks.push({ k: 'pair', left: 'Reçu', right: number });
  blocks.push({ k: 'pair', left: 'Date', right: ticketDate(v.createdAt) });
  if (f.seller && v.collectedBy) blocks.push({ k: 'pair', left: 'Caissier', right: v.collectedBy });
  if (f.customer) blocks.push({ k: 'pair', left: 'Client', right: v.customerName?.trim() || 'Client' });
  if (v.orderReference) blocks.push({ k: 'text', text: orderLabel(v) });
  if (v.orderItems?.length) blocks.push({ k: 'rule' }, ...itemBlocks(v.orderItems));
  blocks.push({ k: 'rule' });
  if (historique.length > 1) {
    for (const h of historique) {
      blocks.push({
        k: 'pair',
        left: `${versementLabel(h.numero)} ${ticketDate(h.createdAt).slice(0, 5)}${h.isCancelled ? ' (annulé)' : ''}`,
        right: fcfa(h.amount),
      });
    }
    blocks.push({ k: 'rule' });
  }
  blocks.push({ k: 'pair', left: 'PAYÉ CE JOUR', right: fcfa(v.amount), bold: true, big: true });
  blocks.push({ k: 'pair', left: 'Mode', right: formatPaymentMethod(v.method) });
  if (v.orderTotal !== null) blocks.push({ k: 'pair', left: 'Commande', right: fcfa(v.orderTotal) });
  if (v.paidSoFar !== null) blocks.push({ k: 'pair', left: 'Déjà payé', right: fcfa(v.paidSoFar) });
  if (v.remainingAfter !== null) {
    blocks.push(
      v.remainingAfter > 0
        ? { k: 'pair', left: 'Reste à payer', right: fcfa(v.remainingAfter), bold: true }
        : { k: 'text', text: 'COMMANDE SOLDÉE', align: 'center', bold: true }
    );
  }
  blocks.push(...footer(settings, receiptVerifyUrl({ clientUuid: v.orderClientUuid ?? '' }, settings)));
  return {
    id: `versement-${v.id}`,
    title: number,
    logoUrl: logoOf(settings),
    blocks,
    shareText: versementWhatsAppText(v, settings, historique),
    sharePhone: v.customerPhone ?? '',
  };
}

/** Ticket test : accents, gros montant et nom long, pour juger d'un coup d'œil. */
export function buildTestTicket(settings: ShopSettings): Ticket {
  const list = [
    { name: 'Riz parfumé 5 kg', quantity: 2, unitPrice: 4500, total: 9000 },
    { name: 'Savon de Marseille grand format, lot de trois pains', quantity: 1, unitPrice: 2500, total: 2500 },
  ];
  return {
    id: TEST_TICKET_ID,
    title: 'Ticket test',
    logoUrl: logoOf(settings),
    blocks: [
      ...header(settings),
      { k: 'text', text: 'TICKET TEST', align: 'center', bold: true },
      { k: 'text', text: 'Accents : é è à ç ê ô ù', align: 'center' },
      { k: 'rule' },
      ...itemBlocks(list),
      { k: 'rule' },
      { k: 'pair', left: 'TOTAL', right: fcfa(11500), bold: true, big: true },
      { k: 'text', text: 'Si tu lis bien ce ticket, ton imprimante est prête.', align: 'center' },
      { k: 'rule' },
      { k: 'text', text: 'Propulsé par MoroCash', align: 'center' },
    ],
    shareText: 'Ticket test MoroCash',
    sharePhone: '',
  };
}
