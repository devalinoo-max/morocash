import { useEffect, useRef } from 'react';
import { useApp } from '../../context/AppContext';
import { readPrefs } from '../../lib/print/devicePrefs';
import { buildSaleTicket } from '../../lib/print/receipt/ticket';
import type { Sale } from '../../types';
import { usePrint } from './printStore';

const WAIT_MS = 3000;
const isProvisional = (sale: Sale) => sale.reference.startsWith('EN-ATTENTE');

/**
 * Impression automatique après une vente, si le commerçant l'a choisie sur cet
 * appareil. En ligne, on attend un instant le vrai numéro ; hors ligne, le
 * reçu sort tout de suite avec son numéro provisoire.
 */
export function useAutoPrint(newSale: Sale | null): void {
  const { sales, settings, isOnline, recordReceiptDelivery } = useApp();
  const { print } = usePrint();
  const done = useRef(new Set<string>());
  const waiting = useRef<{ sale: Sale; timer: ReturnType<typeof setTimeout> } | null>(null);

  const run = (sale: Sale) => {
    if (waiting.current) clearTimeout(waiting.current.timer);
    waiting.current = null;
    print([buildSaleTicket(sale, settings)], {
      isNewSale: true,
      auto: true,
      onDone: () => recordReceiptDelivery(sale.id, 'IMPRESSION', sale.reference),
    });
  };

  useEffect(() => {
    if (!newSale) return;
    const key = newSale.clientUuid || newSale.id;
    const { autoPrint, printer } = readPrefs();
    // RawBT est une autre application : le navigateur ne l'ouvre que sur un clic.
    if (!autoPrint || !printer || printer.driver === 'rawbt' || done.current.has(key)) return;
    done.current.add(key);
    // Une vente précédente attendait encore son numéro : elle sort maintenant.
    if (waiting.current) run(waiting.current.sale);
    if (isProvisional(newSale) && isOnline) {
      waiting.current = { sale: newSale, timer: setTimeout(() => run(newSale), WAIT_MS) };
    } else {
      run(newSale);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [newSale]);

  // Le vrai numéro vient d'arriver. Suit la liste des ventes, pas la fenêtre :
  // la fermer avant la fin de l'attente n'annule pas l'impression.
  useEffect(() => {
    const uuid = waiting.current?.sale.clientUuid;
    const fresh = uuid ? sales.find((s) => s.clientUuid === uuid) : undefined;
    if (fresh && !isProvisional(fresh)) run(fresh);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sales]);

  useEffect(
    () => () => {
      if (waiting.current) clearTimeout(waiting.current.timer);
    },
    []
  );
}
