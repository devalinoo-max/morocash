import { useCallback, useSyncExternalStore } from 'react';
import { useApp } from '../../context/AppContext';
import { detectFrom } from '../../lib/print/detectDevice';
import { readPrefs } from '../../lib/print/devicePrefs';
import { choosePrinter, hasOwnList, printWith } from '../../lib/print/printManager';
import { keepForLater, removeFromQueue } from '../../lib/print/printQueue';
import { TEST_TICKET_ID, type Ticket } from '../../lib/print/receipt/ticket';
import { toPrintError, type DriverId, type PrintErrorCode } from '../../lib/print/types';

export interface PrintRequest {
  tickets: Ticket[];
  businessId: string;
  isNewSale?: boolean;
  onDone?: () => void;
  notify: (text: string, type?: 'success' | 'error' | 'info') => void;
}

export type PrintUiState =
  | { view: 'idle' }
  | { view: 'busy' }
  | { view: 'failed'; request: PrintRequest; code: PrintErrorCode; driver: DriverId }
  /** Assistant ; `request` = le reçu demandé avant qu'une imprimante soit réglée. */
  | { view: 'setup'; request: PrintRequest | null };

let state: PrintUiState = { view: 'idle' };
const listeners = new Set<() => void>();

function set(next: PrintUiState): void {
  state = next;
  listeners.forEach((l) => l());
}

function subscribe(l: () => void): () => void {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export const usePrintUi = (): PrintUiState => useSyncExternalStore(subscribe, () => state);
export const closePrintUi = (): void => set({ view: 'idle' });
export const openPrinterSetup = (request: PrintRequest | null = null): void => set({ view: 'setup', request });

function successText(driver: DriverId, request: PrintRequest, printed: boolean): string {
  if (driver === 'share') return 'Reçu prêt dans WhatsApp';
  if (request.tickets[0]?.id === TEST_TICKET_ID) return 'Ticket test envoyé';
  const many = request.tickets.length > 1;
  if (printed) return many ? `${request.tickets.length} reçus imprimés` : 'Reçu imprimé';
  return many ? 'Reçus envoyés à l’impression' : 'Reçu envoyé à l’impression';
}

async function fail(request: PrintRequest, driver: DriverId, error: unknown): Promise<void> {
  set({ view: 'failed', request, driver, code: toPrintError(error, 'DISCONNECTED').code });
  // Rien n'est perdu : le reçu attend dans « Reçus à imprimer ».
  await keepForLater(request.tickets, request.businessId).catch(() => undefined);
}

export async function sendTo(request: PrintRequest, driver: DriverId): Promise<void> {
  set({ view: 'busy' });
  try {
    const result = await printWith(driver, request.tickets, request.isNewSale);
    set({ view: 'idle' });
    request.notify(successText(driver, request, result.status === 'printed'), 'success');
    if (driver !== 'share') request.onDone?.();
    void removeFromQueue(request.tickets.map((t) => t.id));
  } catch (e) {
    await fail(request, driver, e);
  }
}

/** Fenêtre de choix du navigateur, puis impression. À appeler dans un clic. */
export async function chooseAndSend(request: PrintRequest, driver: DriverId): Promise<void> {
  if (hasOwnList(driver)) {
    openPrinterSetup(request);
    return;
  }
  try {
    await choosePrinter(driver);
  } catch (e) {
    await fail(request, driver, e);
    return;
  }
  await sendTo(request, driver);
}

function start(request: PrintRequest): void {
  const { printer } = readPrefs();
  if (printer) void sendTo(request, printer.driver);
  // iPhone : un seul moyen existe, il n'y a rien à régler.
  else if (detectFrom(navigator.userAgent, '', navigator.maxTouchPoints ?? 0).ios) void sendTo(request, 'system');
  else openPrinterSetup(request);
}

/** Le seul point d'entrée des écrans : « imprime ceci », sans rien savoir de l'imprimante. */
export function usePrint() {
  const { settings, showToast } = useApp();
  const businessId = settings.businessId ?? '';
  const ui = usePrintUi();

  const print = useCallback(
    (tickets: Ticket[], options: { isNewSale?: boolean; auto?: boolean; onDone?: () => void } = {}) => {
      // Double appui : un seul ticket. L'automatique, lui, attend son tour.
      if (tickets.length === 0 || (state.view === 'busy' && !options.auto)) return;
      start({ tickets, businessId, isNewSale: options.isNewSale, onDone: options.onDone, notify: showToast });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [businessId]
  );

  return { print, isPrinting: ui.view === 'busy', businessId };
}
