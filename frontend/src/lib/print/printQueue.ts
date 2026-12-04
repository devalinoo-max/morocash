import { useMemo, useSyncExternalStore } from 'react';
import { CACHE_STORE, idbDelete, idbGet, idbPut } from '../../offline/idb';
import { TEST_TICKET_ID, type Ticket } from './receipt/ticket';

/**
 * Reçus qui ne sont pas sortis. Rangés dans la table `cache` existante : la
 * version de la base ne change pas, la file des ventes n'est pas touchée.
 */
const KEY = 'printQueue';
const MAX = 50;

export interface QueuedReceipt {
  id: string;
  businessId: string;
  ticket: Ticket;
  failedAt: string;
}

let state: QueuedReceipt[] = [];
let loaded: Promise<void> | null = null;
let writes: Promise<void> = Promise.resolve();
const listeners = new Set<() => void>();

const emit = () => listeners.forEach((l) => l());

function set(next: QueuedReceipt[]): void {
  state = next;
  emit();
  writes = writes.then(() => idbPut(CACHE_STORE, next, KEY)).catch(() => undefined);
}

export function loadPrintQueue(): Promise<void> {
  loaded ??= idbGet<QueuedReceipt[]>(CACHE_STORE, KEY).then((rows) => {
    if (rows?.length) {
      state = rows;
      emit();
    }
  });
  return loaded;
}

export async function keepForLater(tickets: Ticket[], businessId: string): Promise<void> {
  await loadPrintQueue();
  const real = tickets.filter((t) => t.id !== TEST_TICKET_ID);
  if (real.length === 0) return;
  const ids = new Set(real.map((t) => t.id));
  const failedAt = new Date().toISOString();
  const added = real.map((ticket) => ({ id: ticket.id, businessId, ticket, failedAt }));
  set([...state.filter((q) => !ids.has(q.id)), ...added].slice(-MAX));
}

export async function removeFromQueue(ids: string[]): Promise<void> {
  await loadPrintQueue();
  if (state.some((q) => ids.includes(q.id))) set(state.filter((q) => !ids.includes(q.id)));
}

/** À la déconnexion : les reçus portent des noms et téléphones de clients. */
export async function clearPrintQueue(): Promise<void> {
  state = [];
  loaded = Promise.resolve();
  emit();
  writes = writes.then(() => idbDelete(CACHE_STORE, KEY)).catch(() => undefined);
  await writes;
}

function subscribe(l: () => void): () => void {
  listeners.add(l);
  void loadPrintQueue();
  return () => {
    listeners.delete(l);
  };
}

export const queuedReceipts = (): QueuedReceipt[] => state;

export function usePrintQueue(businessId: string): QueuedReceipt[] {
  const all = useSyncExternalStore(subscribe, queuedReceipts);
  return useMemo(() => all.filter((q) => q.businessId === businessId), [all, businessId]);
}
