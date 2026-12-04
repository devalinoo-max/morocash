import React from 'react';
import type { PaperWidth } from '../../lib/print/types';

export const choiceBtn = (on: boolean): string =>
  `h-12 rounded-xl border text-[13.5px] font-bold cursor-pointer transition-colors ${
    on ? 'border-mc-primary bg-mc-primary-tint text-mc-primary-dark' : 'border-mc-line text-slate-700 hover:bg-slate-50'
  }`;

export const PaperChoice: React.FC<{ value: PaperWidth; onChange: (v: PaperWidth) => void }> = ({ value, onChange }) => (
  <div className="mc-setting-row">
    <p className="text-[13px] font-bold mb-2">Largeur du papier</p>
    <div className="grid grid-cols-2 gap-2">
      {([58, 80] as const).map((w) => (
        <button key={w} type="button" aria-pressed={value === w} onClick={() => onChange(w)} className={choiceBtn(value === w)}>
          {w} mm {w === 58 ? '(petit)' : '(large)'}
        </button>
      ))}
    </div>
  </div>
);
