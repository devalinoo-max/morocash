import { encodeJob } from '../receipt/escpos';
import type { PrintDriver } from '../types';

export function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

/** Android : l'application RawBT reçoit le ticket et l'imprime (absente, le Play Store s'ouvre). */
export const rawbtDriver: PrintDriver = {
  id: 'rawbt',
  isAvailable: async () => /android/i.test(navigator.userAgent),
  async print(job) {
    const data = toBase64(await encodeJob(job));
    window.location.href = `intent:base64,${data}#Intent;scheme=rawbt;package=ru.a402d.rawbtprinter;end;`;
    return { status: 'sent' };
  },
};
