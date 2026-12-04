import React from 'react';
import { Download } from 'lucide-react';
import { PONT_PATH } from '../../lib/print/pont';
import { primaryBtn } from './PrintSheet';

export const PontOffer: React.FC<{ builtIn?: boolean }> = ({ builtIn }) => (
  <div className="rounded-xl bg-mc-primary-tint p-4 space-y-3">
    <p className="text-[13.5px] font-medium leading-snug">
      {builtIn
        ? 'Pour imprimer avec ton terminal, installe le pont MoroCash (gratuit, une seule fois).'
        : 'Ton imprimante utilise l’ancien Bluetooth. Installe le pont MoroCash (gratuit, une seule fois).'}
    </p>
    <a href={PONT_PATH} target="_blank" rel="noopener" className={primaryBtn}>
      <Download className="w-[18px] h-[18px]" /> Installer le pont
    </a>
  </div>
);
