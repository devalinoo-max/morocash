import type { PaperWidth } from '../types';
import { pair, toPrintable, wrap } from './text';
import type { Ticket } from './ticket';

export type Line =
  | { k: 'line'; text: string; bold: boolean; big: boolean; center: boolean }
  | { k: 'qr'; data: string };

export const columnsFor = (paper: PaperWidth): number => (paper === 80 ? 48 : 32);

/**
 * Met le ticket en lignes d'au plus `columns` caractères. `big` ne double que
 * la hauteur : la largeur, donc le nombre de colonnes, reste la même.
 */
export function layoutTicket(ticket: Ticket, columns: number, accents: boolean): Line[] {
  const lines: Line[] = [];
  const push = (text: string, o: { bold?: boolean; big?: boolean; center?: boolean } = {}) =>
    lines.push({ k: 'line', text, bold: !!o.bold, big: !!o.big, center: !!o.center });

  for (const block of ticket.blocks) {
    if (block.k === 'qr') {
      lines.push({ k: 'qr', data: block.data });
    } else if (block.k === 'rule') {
      push('-'.repeat(columns));
    } else if (block.k === 'pair') {
      const indent = block.left.length - block.left.trimStart().length;
      const left = ' '.repeat(indent) + toPrintable(block.left, accents);
      for (const t of pair(left, toPrintable(block.right, accents), columns)) {
        push(t, { bold: block.bold, big: block.big });
      }
    } else {
      for (const t of wrap(toPrintable(block.text, accents), columns)) {
        push(t, { bold: block.bold, big: block.big, center: block.align === 'center' });
      }
    }
  }
  return lines;
}
