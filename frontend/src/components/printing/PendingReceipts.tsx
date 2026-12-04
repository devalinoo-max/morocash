import React from 'react';
import { Printer, Trash2 } from 'lucide-react';
import { removeFromQueue, usePrintQueue } from '../../lib/print/printQueue';
import { usePrint } from './printStore';

/** Reçus qui ne sont pas sortis. Rien à l'écran quand tout est imprimé. */
export const PendingReceipts: React.FC = () => {
  const { print, isPrinting, businessId } = usePrint();
  const queue = usePrintQueue(businessId);
  if (queue.length === 0) return null;
  const many = queue.length > 1;

  return (
    <div className="rounded-mc border border-amber-200 bg-amber-50 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-[14px] font-bold text-mc-ink">
          {many ? `${queue.length} reçus à imprimer` : '1 reçu à imprimer'}
        </p>
        <button
          type="button"
          disabled={isPrinting}
          onClick={() => print(queue.map((q) => q.ticket))}
          className="h-11 px-4 rounded-xl bg-mc-primary hover:bg-mc-primary-dark text-white text-[13px] font-bold flex items-center gap-2 cursor-pointer disabled:opacity-60"
        >
          <Printer className="w-4 h-4" /> {many ? 'Tout imprimer' : 'Imprimer'}
        </button>
      </div>
      <ul className="divide-y divide-amber-200 max-h-56 overflow-y-auto">
        {queue.map((q) => (
          <li key={q.id} className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-medium truncate">{q.ticket.title}</span>
            <button
              type="button"
              onClick={() => void removeFromQueue([q.id])}
              aria-label={`Ne plus imprimer ${q.ticket.title}`}
              className="w-11 h-11 rounded-lg text-slate-500 hover:bg-amber-100 flex items-center justify-center cursor-pointer shrink-0"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
};
