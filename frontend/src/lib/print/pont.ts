import type { DeviceInfo } from './detectDevice';
import { bridge } from './drivers/bridge';

export const PONT_PATH = '/pont';
export const PONT_APK_URL = '/morocash-pont.apk';

/** L'APK est-il publié avec cette version du site ? Sans lui, on ne propose rien. */
export const pontPublished = (): boolean => typeof __PONT_APK__ !== 'undefined' && __PONT_APK__;

export const canOfferPont = (device: DeviceInfo | undefined): boolean =>
  Boolean(device?.android) && bridge() === null && pontPublished();

export const PONT_LOGIN_PATH = '/pont/connexion';

/**
 * Lien qui ouvre l'application installée. Avec un code, elle arrive déjà
 * connectée. Sans l'application, Chrome reste sur la page du pont.
 */
export function pontOpenUrl(code: string | null, fallback: string): string {
  const query = code ? `?code=${encodeURIComponent(code)}` : '';
  return `intent://connexion${query}#Intent;scheme=morocashpont;package=net.morocash.pont;S.browser_fallback_url=${encodeURIComponent(fallback)};end`;
}
