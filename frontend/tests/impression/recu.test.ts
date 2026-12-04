import { describe, expect, it } from 'vitest';
import { initialSettings } from '../../src/data/mockInitialData';
import { detectFrom } from '../../src/lib/print/detectDevice';
import { DEFAULT_PREFS } from '../../src/lib/print/devicePrefs';
import { encodeJob } from '../../src/lib/print/receipt/escpos';
import { columnsFor, layoutTicket, type Line } from '../../src/lib/print/receipt/layout';
import { escapeHtml, ticketsBodyHtml } from '../../src/lib/print/receipt/html';
import { fcfa, pair, toPrintable, wrap } from '../../src/lib/print/receipt/text';
import { buildSaleTicket, buildTestTicket } from '../../src/lib/print/receipt/ticket';
import { withTimeout } from '../../src/lib/print/types';
import type { Sale, ShopSettings } from '../../src/types';

const settings = { ...initialSettings, businessId: 'b1', shopName: 'Boutique Étoile', receiptMessage: 'Merci' } as ShopSettings;

const sale = {
  id: 'o1',
  clientUuid: 'u1',
  reference: 'CMD-20261203-0042',
  items: [
    { productId: 'p1', name: 'Pagne wax hollandais double face motif traditionnel édition limitée', unitPrice: 12_500, quantity: 2, total: 25_000 },
    { productId: 'p2', name: 'Savon', unitPrice: 500, quantity: 1, total: 500 },
  ],
  subtotal: 25_500,
  discount: 500,
  totalAmount: 25_000,
  paidAmount: 10_000,
  remainingAmount: 15_000,
  paymentMethod: 'CASH',
  payments: [],
  customerName: 'Awa Marie-Christine Diallo Kouassi épouse Traoré',
  createdAt: '2026-12-03T10:00:00.000Z',
  sellerName: 'Moussa',
} as unknown as Sale;

const text = (lines: Line[]) => lines.map((l) => (l.k === 'line' ? l.text : '[QR]'));

describe('montants', () => {
  it('sépare les milliers par une espace simple', () => {
    expect(fcfa(12500)).toBe('12 500 FCFA');
    expect(fcfa(1234567)).toBe('1 234 567 FCFA');
    expect(fcfa(0)).toBe('0 FCFA');
    expect(fcfa(-500)).toBe('-500 FCFA');
  });
});

describe('texte imprimable', () => {
  it('garde les accents connus de l’imprimante', () => {
    expect(toPrintable('Reçu payé à l’été', true)).toBe("Reçu payé à l'été");
  });
  it('les remplace quand ils sont désactivés', () => {
    expect(toPrintable('Reçu payé à « Été » 2×5 €', false)).toBe('Recu paye a "Ete" 2x5 EUR');
  });
  it('remplace œ, les espaces insécables et retire les émojis', () => {
    expect(toPrintable('Bœuf\u202F500\u00A0F 🎉', true)).toBe('Boeuf 500 F');
  });
  it('garde la lettre de base d’un accent inconnu', () => {
    expect(toPrintable('Aşa Ọlá', true)).toBe('Asa Olá');
  });
});

describe('mise en lignes', () => {
  it('coupe aux mots, et un mot trop long net', () => {
    expect(wrap('un deux trois', 7)).toEqual(['un deux', 'trois']);
    expect(wrap('abcdefghij', 4)).toEqual(['abcd', 'efgh', 'ij']);
  });
  it('ne coupe jamais un montant', () => {
    for (const l of pair('Un libellé vraiment très long pour la ligne', '1 250 000 FCFA', 32)) expect(l.length).toBeLessThanOrEqual(32);
    expect(pair('Un libellé vraiment très long pour la ligne', '1 250 000 FCFA', 32).at(-1)).toMatch(/1 250 000 FCFA$/);
  });

  for (const [paper, columns] of [[58, 32], [80, 48]] as const) {
    it(`${paper} mm : aucune ligne ne dépasse ${columns} colonnes`, () => {
      expect(columnsFor(paper)).toBe(columns);
      const out = text(layoutTicket(buildSaleTicket(sale, settings), columns, true));
      for (const l of out) expect(l.length, l).toBeLessThanOrEqual(columns);
      const total = out.find((l) => l.startsWith('TOTAL'))!;
      expect(total).toHaveLength(columns);
      expect(total.endsWith('25 000 FCFA')).toBe(true);
      const all = out.join('\n');
      expect(all).toContain('CMD-20261203-0042');
      expect(all).toMatch(/Remise.*-500 FCFA/);
      expect(all).toMatch(/Reste à payer.*15 000 FCFA/);
      expect(all).toContain('Propulsé par MoroCash');
    });
  }

  it('sans accents, tout le reçu est en ASCII', () => {
    const out = text(layoutTicket(buildSaleTicket(sale, settings), 32, false)).join('');
    expect(out).toMatch(/^[\x20-\x7e]*$/);
  });

  it('une commande annulée ne réclame rien', () => {
    const out = text(layoutTicket(buildSaleTicket({ ...sale, isCancelled: true } as Sale, settings), 32, true)).join('\n');
    expect(out).toContain('ANNULÉE');
    expect(out).not.toContain('Reste à payer');
  });
});

describe('ESC/POS', () => {
  const job = (prefs = {}, isNewSale = false) => ({
    tickets: [buildTestTicket(settings)],
    prefs: { ...DEFAULT_PREFS, logo: false, ...prefs },
    isNewSale,
  });
  const has = (bytes: Uint8Array, ...seq: number[]) => Buffer.from(bytes).includes(Buffer.from(seq));

  it('é sort en cp858 (0x82), ou en e simple', async () => {
    const withAccents = await encodeJob(job());
    expect(has(withAccents, 0x1b, 0x74, 19)).toBe(true);
    expect(has(withAccents, 0x82)).toBe(true);
    const plain = Buffer.from(await encodeJob(job({ accents: false }))).toString('latin1');
    expect(plain).toContain('Riz parfume');
  });
  it('coupe le papier seulement si demandé', async () => {
    expect(has(await encodeJob(job()), 0x1d, 0x56)).toBe(true);
    expect(has(await encodeJob(job({ cut: false })), 0x1d, 0x56)).toBe(false);
  });
  it('n’ouvre le tiroir qu’à la vente, une seule fois pour deux copies', async () => {
    const pulses = async (p: object, sold: boolean) =>
      Buffer.from(await encodeJob(job(p, sold))).toString('latin1').split('\x1bp').length - 1;
    expect(await pulses({ openDrawer: true, copies: 2 }, true)).toBe(1);
    expect(await pulses({ openDrawer: true }, false)).toBe(0);
    expect(await pulses({}, true)).toBe(0);
  });
  it('un reçu avec QR s’encode', async () => {
    const bytes = await encodeJob({ tickets: [buildSaleTicket(sale, settings)], prefs: { ...DEFAULT_PREFS, logo: false } });
    expect(bytes.length).toBeGreaterThan(300);
  });
});

describe('HTML', () => {
  it('un nom d’article ne peut pas injecter de balise', async () => {
    expect(escapeHtml('<b>&"')).not.toMatch(/[<"]/);
    const evil = { ...sale, items: [{ ...sale.items[0], name: '<img src=x onerror=1>' }] } as Sale;
    const html = await ticketsBodyHtml({ tickets: [buildSaleTicket(evil, settings)], prefs: { ...DEFAULT_PREFS, logo: false } });
    expect(html).not.toContain('<img');
  });
});

describe('appareils', () => {
  it('reconnaît iPhone, iPad déguisé en Mac, Windows et les terminaux', () => {
    expect(detectFrom('Mozilla (iPhone; CPU)', '', 5).ios).toBe(true);
    expect(detectFrom('Mozilla (Macintosh)', '', 5).ios).toBe(true);
    expect(detectFrom('Mozilla (Macintosh)', '', 0).ios).toBe(false);
    expect(detectFrom('Mozilla (Windows NT 10.0)', '', 0).windows).toBe(true);
    expect(detectFrom('Mozilla (Linux; Android 11; V2 PRO SUNMI)', '', 5).builtInPrinter).toBe(true);
    expect(detectFrom('Mozilla (Linux; Android 11; K)', 'iMin D1', 5).builtInPrinter).toBe(true);
    expect(detectFrom('Mozilla (Linux; Android 14; SM-A155F)', '', 5).builtInPrinter).toBe(false);
  });
});

describe('imprimante muette', () => {
  it('rend la main après le délai', async () => {
    await expect(withTimeout(new Promise(() => undefined), 10)).rejects.toMatchObject({ code: 'DISCONNECTED' });
  });
});
