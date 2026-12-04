import React, { useEffect } from 'react';
import { X } from 'lucide-react';

/** Cadre commun des fenêtres d'impression : bas d'écran sur téléphone, centré ailleurs. */
export const PrintSheet: React.FC<{ title: string; onClose: () => void; children: React.ReactNode }> = ({
  title,
  onClose,
  children,
}) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center sm:p-4 bg-slate-900/60 backdrop-blur-xs font-jakarta text-mc-ink"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="print-sheet-title"
        className="w-full sm:max-w-md bg-white rounded-t-2xl sm:rounded-2xl shadow-2xl flex flex-col max-h-[92vh] animate-in fade-in slide-in-from-bottom-4 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-14 shrink-0 pl-5 pr-2 flex items-center justify-between border-b border-mc-line">
          <h3 id="print-sheet-title" className="text-[16px] font-extrabold truncate">
            {title}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="w-11 h-11 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="overflow-y-auto overscroll-contain p-5 space-y-4">{children}</div>
      </div>
    </div>
  );
};

export const primaryBtn =
  'w-full h-[52px] px-4 rounded-xl bg-mc-primary hover:bg-mc-primary-dark text-white text-[14.5px] font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-default';
export const ghostBtn =
  'w-full h-11 px-4 rounded-xl border border-mc-line bg-white hover:bg-slate-50 text-slate-700 text-[13px] font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60';
