import { useSyncExternalStore } from 'react';
import {
  getInstallSnapshot,
  isAndroidDevice,
  isInAppBrowser,
  isIosDevice,
  promptInstall,
  subscribeInstall,
} from '../lib/pwa/installPrompt';
import { bridge } from '../lib/print/drivers/bridge';

/**
 * État de l'installation, partagé par tous les composants (l'événement de
 * Chrome est capté dès le démarrage, voir lib/pwa/installPrompt).
 *
 * - Chrome/Edge (ordinateur et Android) : fenêtre d'installation native.
 * - iPhone/iPad : Apple n'offre aucune API, on montre les gestes (Partager >
 *   Sur l'écran d'accueil).
 * - Android sans fenêtre native (Samsung Internet, Firefox, Chrome qui ne l'a
 *   pas encore proposée, navigateur de Facebook…) : on montre les gestes du menu.
 */
export function useInstallPrompt() {
  const { deferredPrompt, isInstalled } = useSyncExternalStore(
    subscribeInstall,
    getInstallSnapshot,
    getInstallSnapshot
  );
  // Dans l'application Android « MoroCash Pont », l'installation n'a pas de sens.
  const inBridge = bridge() !== null;
  const available = !isInstalled && !inBridge;
  const isIos = isIosDevice();
  const isAndroid = isAndroidDevice();
  const canPromptInstall = available && deferredPrompt !== null;

  return {
    // Vrai bouton natif disponible (Chrome/Edge ordinateur & Android).
    canPromptInstall,
    // iOS : pas de fenêtre native possible, installable via instructions.
    isIosManualInstall: available && isIos,
    // Android sans fenêtre native : installable via le menu du navigateur.
    isAndroidManualInstall: available && isAndroid && !canPromptInstall,
    // Le bouton du téléphone a quelque chose à proposer.
    canOfferInstall: canPromptInstall || (available && (isIos || isAndroid)),
    // Navigateur intégré (Facebook, Instagram…) : il faut d'abord ouvrir la page ailleurs.
    isInAppBrowser: isInAppBrowser(),
    isInstalled,
    promptInstall,
  };
}
