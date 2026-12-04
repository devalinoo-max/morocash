/** Texte imprimable : seuls passent les caractères que l'ESC/POS en cp858 connaît. */

const REPLACEMENTS: [RegExp, string][] = [
  [/[   ]/g, ' '],
  [/[’‘`´]/g, "'"],
  [/[“”„]/g, '"'],
  [/[–—−‑]/g, '-'],
  [/…/g, '...'],
  [/œ/g, 'oe'],
  [/Œ/g, 'OE'],
  [/[•·]/g, '-'],
  [/[→➜]/g, '>'],
];

/** Lettres et signes de cp858 hors ASCII. */
const CP858 = new Set(
  'ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜø£Ø×áíóúñÑªº¿®¬½¼¡«»ÁÂÀ©¢¥ãÃðÐÊËÈ€ÍÎÏÌÓßÔÒõÕµþÞÚÛÙýÝ±¾¶§÷°¨¹³²'
);

const DIACRITICS = /[̀-ͯ]/g;

export function toPrintable(value: string, accents: boolean): string {
  let text = value.normalize('NFC');
  for (const [pattern, by] of REPLACEMENTS) text = text.replace(pattern, by);
  text = text.replace(/[\r\n\t]+/g, ' ');
  if (!accents) {
    text = text.replace(/«\s*|\s*»/g, '"').replace(/×/g, 'x').replace(/€/g, 'EUR').replace(/°/g, 'o');
  }
  let out = '';
  for (const char of text) {
    const code = char.codePointAt(0)!;
    if ((code >= 0x20 && code < 0x7f) || (accents && CP858.has(char))) {
      out += char;
      continue;
    }
    // Inconnu de l'imprimante : la lettre de base (ş -> s), sinon rien (émoji).
    const base = char.normalize('NFD').replace(DIACRITICS, '');
    if (/^[\x20-\x7e]+$/.test(base)) out += base;
  }
  return out.replace(/ {2,}/g, ' ').trim();
}

/** Coupe aux espaces ; un mot plus long que la ligne est coupé net. */
export function wrap(text: string, width: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (let word of text.split(' ').filter(Boolean)) {
    if (line && line.length + 1 + word.length <= width) {
      line += ` ${word}`;
      continue;
    }
    if (line) lines.push(line);
    while (word.length > width) {
      lines.push(word.slice(0, width));
      word = word.slice(width);
    }
    line = word;
  }
  if (line) lines.push(line);
  return lines;
}

/** Libellé à gauche, montant à droite. Un montant n'est jamais coupé. */
export function pair(left: string, right: string, width: number): string[] {
  if (left.length + 1 + right.length <= width) {
    return [left + ' '.repeat(width - left.length - right.length) + right];
  }
  // Valeur plus longue que la ligne (nom de client) : tout à la suite.
  if (right.length > width) return [...wrap(left, width), ...wrap(right, width)];
  const room = width - right.length - 1;
  const lines = wrap(left, room >= 12 ? room : width);
  const last = lines[lines.length - 1];
  if (last && last.length + 1 + right.length <= width) {
    lines[lines.length - 1] = last + ' '.repeat(width - last.length - right.length) + right;
  } else {
    lines.push(right.padStart(width));
  }
  return lines;
}

/** 12500 -> « 12 500 ». */
export function groupDigits(amount: number): string {
  const n = Math.round(Number(amount) || 0);
  return `${n < 0 ? '-' : ''}${String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')}`;
}

export const fcfa = (amount: number): string => `${groupDigits(amount)} FCFA`;
