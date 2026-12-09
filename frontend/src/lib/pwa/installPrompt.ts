/**
 * L'événement d'installation de Chrome (« beforeinstallprompt ») part une
 * seule fois, souvent très tôt, avant que l'app (chargée à part) soit montée.
 * On l'attrape donc dès le démarrage de la page (voir main.tsx) et on le garde
 * ici, partagé par tous les composants, pour qu'aucun ne le manque.
 */

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export interface InstallSnapshot {
  deferredPrompt: BeforeInstallPromptEvent | null;
  isInstalled: boolean;
}

function isStandaloneDisplay(): boolean {
  if (typeof window === 'undefined') return false;
  const iosStandalone = (window.navigator as unknown as { standalone?: boolean }).standalone;
  return window.matchMedia?.('(display-mode: standalone)').matches || iosStandalone === true;
}

let snapshot: InstallSnapshot = { deferredPrompt: null, isInstalled: isStandaloneDisplay() };
const listeners = new Set<() => void>();
let started = false;

function update(next: Partial<InstallSnapshot>): void {
  snapshot = { ...snapshot, ...next };
  listeners.forEach((listener) => listener());
}

export function startInstallPromptCapture(): void {
  if (started || typeof window === 'undefined') return;
  started = true;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    update({ deferredPrompt: e as BeforeInstallPromptEvent });
  });
  window.addEventListener('appinstalled', () => {
    update({ deferredPrompt: null, isInstalled: true });
  });
}

export function subscribeInstall(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getInstallSnapshot(): InstallSnapshot {
  return snapshot;
}

/** Ouvre la fenêtre d'installation du navigateur ; vrai si la personne accepte. */
export async function promptInstall(): Promise<boolean> {
  const event = snapshot.deferredPrompt;
  if (!event) return false;
  // Un événement ne sert qu'une fois : on le retire avant de l'utiliser.
  update({ deferredPrompt: null });
  await event.prompt();
  const { outcome } = await event.userChoice;
  return outcome === 'accepted';
}

const ua = () => (typeof navigator === 'undefined' ? '' : navigator.userAgent);

export function isIosDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  // iPadOS se présente comme un Mac : on le reconnaît à son écran tactile.
  const ipadOs = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  return /iphone|ipad|ipod/i.test(ua()) || ipadOs;
}

export function isAndroidDevice(): boolean {
  return /android/i.test(ua());
}

/** Navigateur intégré à Facebook, Instagram, TikTok… : il ne sait pas installer. */
export function isInAppBrowser(): boolean {
  return /FBAN|FBAV|FB_IAB|Instagram|Line\/|TikTok|musical_ly|Snapchat/i.test(ua());
}
