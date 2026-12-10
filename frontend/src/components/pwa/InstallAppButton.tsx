import React, { useState } from 'react';
import { Download } from 'lucide-react';
import { useInstallPrompt } from '../../hooks/useInstallPrompt';
import { IosInstallGuide } from './IosInstallGuide';
import { AndroidInstallGuide } from './AndroidInstallGuide';

interface InstallAppButtonProps {
  variant?: 'floating' | 'inline';
  className?: string;
}

/**
 * Bouton "Installer l'application" (PWA) : déclenche le prompt natif sur
 * Chrome/Edge (desktop & Android). Sur iPhone, aucune API d'installation
 * n'existe — on affiche les gestes (Partager > Sur l'écran d'accueil). Sur un
 * Android sans fenêtre native, ce sont les gestes du menu du navigateur. Ne
 * s'affiche jamais si l'app tourne déjà en mode installé (standalone).
 */
export const InstallAppButton: React.FC<InstallAppButtonProps> = ({ variant = 'inline', className = '' }) => {
  const { canPromptInstall, canOfferInstall, isIosManualInstall, isInAppBrowser, promptInstall } =
    useInstallPrompt();
  const [guide, setGuide] = useState<'ios' | 'android' | null>(null);

  if (!canOfferInstall) return null;

  const baseClasses =
    variant === 'floating'
      ? // Téléphone seulement : sur ordinateur, c'est la bannière d'installation.
        // bottom-24 : au-dessus du gros bouton « + Créer » qui dépasse de la barre du bas.
        'md:hidden fixed bottom-24 right-4 z-30 shadow-xl'
      : '';

  const handleClick = () => {
    if (canPromptInstall) {
      void promptInstall();
    } else if (isIosManualInstall && !isInAppBrowser) {
      setGuide('ios');
    } else {
      // Android sans fenêtre native, ou navigateur de Facebook/Instagram.
      setGuide('android');
    }
  };

  return (
    <>
      <button
        id="btn-install-pwa"
        onClick={handleClick}
        className={`${baseClasses} ${className} inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-[#3B2FC9] hover:bg-mc-primary-dark text-white text-xs font-bold cursor-pointer transition-all active:scale-95 shadow-md`}
      >
        <Download className="w-4 h-4" />
        <span>Installer l'application</span>
      </button>

      {guide === 'ios' && <IosInstallGuide onClose={() => setGuide(null)} />}
      {guide === 'android' && (
        <AndroidInstallGuide inAppBrowser={isInAppBrowser} onClose={() => setGuide(null)} />
      )}
    </>
  );
};
