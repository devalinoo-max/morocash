import { createContext, useContext, type MouseEvent } from 'react';

/**
 * Accès à l'app depuis la landing.
 * - Sur « / », App fournit `ouvrir` : les boutons ouvrent l'app sans recharger la page,
 *   et un commerçant déjà connecté voit « Mon tableau de bord ».
 * - Sur /v2 (page autonome), pas de fournisseur : les liens /inscription et /connexion suffisent.
 */
export type ModeAcces = 'login' | 'register';

export interface Acces {
  ouvrir?: (mode?: ModeAcces) => void;
  connecte: boolean;
}

export const AccesContext = createContext<Acces>({ connecte: false });

export const useAcces = () => useContext(AccesContext);

/** onClick pour un lien d'accès : intercepte seulement si App a fourni `ouvrir`. */
export function surClicAcces(acces: Acces, mode?: ModeAcces) {
  return (e: MouseEvent) => {
    if (!acces.ouvrir) return;
    e.preventDefault();
    acces.ouvrir(acces.connecte ? undefined : mode);
  };
}
