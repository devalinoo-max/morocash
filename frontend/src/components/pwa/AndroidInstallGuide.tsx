import React from 'react';
import { ExternalLink, EllipsisVertical, SquarePlus, X } from 'lucide-react';

interface AndroidInstallGuideProps {
  onClose: () => void;
  /** Page ouverte dans Facebook, Instagram… : il faut d'abord passer au vrai navigateur. */
  inAppBrowser?: boolean;
}

/**
 * Gestes d'installation quand le navigateur n'offre pas sa propre fenêtre
 * (Samsung Internet, Firefox, Chrome qui ne l'a pas encore proposée) ou quand
 * la page est ouverte dans le navigateur d'un réseau social, qui ne sait pas
 * installer.
 */
export const AndroidInstallGuide: React.FC<AndroidInstallGuideProps> = ({ onClose, inAppBrowser = false }) => {
  const steps = inAppBrowser
    ? [
        {
          icon: <EllipsisVertical className="w-4 h-4 text-slate-700" />,
          text: 'Touche le menu ⋮ ou ⋯ en haut à droite',
        },
        {
          icon: <ExternalLink className="w-4 h-4 text-sky-600" />,
          text: 'Choisis « Ouvrir dans le navigateur » (Chrome ou Safari)',
        },
        {
          icon: <SquarePlus className="w-4 h-4 text-slate-700" />,
          text: 'Là, touche de nouveau « Installer l’application »',
        },
      ]
    : [
        {
          icon: <EllipsisVertical className="w-4 h-4 text-slate-700" />,
          text: 'Touche le menu ⋮ du navigateur (en haut à droite, ou ≡ en bas)',
        },
        {
          icon: <SquarePlus className="w-4 h-4 text-slate-700" />,
          text: 'Choisis « Installer l’application » ou « Ajouter à l’écran d’accueil »',
        },
        {
          icon: <SquarePlus className="w-4 h-4 text-sky-600" />,
          text: 'Confirme avec « Installer » ou « Ajouter »',
        },
      ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/70 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Installer MoroCash"
    >
      <div
        className="bg-white w-full max-w-sm rounded-t-3xl p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-4 shadow-2xl relative"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer"
          className="absolute top-2 right-2 w-12 h-12 flex items-center justify-center text-slate-400 hover:text-slate-600 cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
        <div className="flex items-center gap-3 pr-10">
          <img
            src="/icons/icon-192.png"
            alt=""
            className="w-10 h-10 rounded-xl shadow-sm"
            onError={(e) => {
              e.currentTarget.style.display = 'none';
            }}
          />
          <h3 className="font-extrabold text-base text-mc-ink">Installe MoroCash sur ton téléphone</h3>
        </div>
        <ol className="space-y-3 text-sm font-bold text-mc-ink">
          {steps.map((step, i) => (
            <li key={i} className="flex items-center gap-3">
              <span className="w-9 h-9 rounded-xl bg-slate-100 border border-mc-line flex items-center justify-center shrink-0">
                {step.icon}
              </span>
              <span>
                {i + 1}. {step.text}
              </span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
};
