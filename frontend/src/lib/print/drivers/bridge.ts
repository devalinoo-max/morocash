import { encodeJob } from '../receipt/escpos';
import { PrintError, type PrintDriver, type PrintErrorCode, type PrinterInfo, type SearchUpdate } from '../types';
import { toBase64 } from './rawbt';

/** window.MoroPrint, fourni par l'application Android « MoroCash Pont ». */
interface MoroPrintApi {
  listPrinters(): string;
  selectPrinter(id: string): string;
  print(base64EscPos: string, optionsJson: string): string;
  status(): string;
  version(): string;
  printPage(): string;
  saveFile(name: string, mime: string, base64: string): string;
}

export const bridge = (): MoroPrintApi | null =>
  typeof window === 'undefined' ? null : ((window as any).MoroPrint ?? null);

const POLL_MS = 300;
/** Le pont a ses propres délais, plus courts : ceci ne sert que s'il se tait. */
const PRINT_MAX_MS = 90_000;
const SEARCH_MAX_MS = 60_000;

const CODES: Record<string, PrintErrorCode> = {
  NOT_FOUND: 'NOT_FOUND',
  DISCONNECTED: 'DISCONNECTED',
  NOT_A_PRINTER: 'NOT_A_PRINTER',
  BLUETOOTH_OFF: 'BLUETOOTH_OFF',
  PERMISSION: 'PERMISSION',
  NOT_CHOSEN: 'NEEDS_RECONNECT',
};
const failure = (code: unknown) => new PrintError(CODES[String(code)] ?? 'UNAVAILABLE', code);

function ask(work: (api: MoroPrintApi) => string): any {
  const api = bridge();
  if (!api) throw new PrintError('UNAVAILABLE');
  const answer = JSON.parse(work(api));
  if (answer.error) throw failure(answer.error);
  return answer;
}

const pause = () => new Promise((r) => setTimeout(r, POLL_MS));

export const bridgeDriver: PrintDriver = {
  id: 'bridge',
  isAvailable: async () => bridge() !== null,

  async search(onUpdate, stopped) {
    const end = Date.now() + SEARCH_MAX_MS;
    while (!stopped()) {
      const a = ask((api) => api.listPrinters());
      const done = !a.searching || Date.now() > end;
      const update: SearchUpdate = {
        searching: !done,
        bluetooth: a.bluetooth,
        printers: a.printers.map(
          (p: any): PrinterInfo => ({ driver: 'bridge', name: p.name || 'Imprimante', deviceId: p.id, link: p.type })
        ),
      };
      onUpdate(update);
      if (done) return;
      await pause();
    }
  },

  async connect(printer) {
    ask((api) => api.selectPrinter(printer?.deviceId ?? ''));
  },

  async print(job) {
    const printer = job.prefs.printer?.driver === 'bridge' ? job.prefs.printer.deviceId : undefined;
    if (!printer) throw new PrintError('NEEDS_RECONNECT');
    const data = toBase64(await encodeJob(job));
    const { job: id } = ask((api) => api.print(data, JSON.stringify({ printer })));
    const end = Date.now() + PRINT_MAX_MS;
    while (Date.now() < end) {
      const state = ask((api) => api.status()).jobs[id];
      if (!state) throw new PrintError('DISCONNECTED', 'travail perdu');
      if (state.state === 'done') return { status: 'printed' };
      if (state.state === 'error') throw failure(state.code);
      await pause();
    }
    throw new PrintError('DISCONNECTED', 'délai dépassé');
  },
};
