import { api, ApiError } from './client';
import { clearAffiliateCode } from '../utils/affiliateRef';
import type { ActivityType, UserRole } from '../types';
import type { EmployeePermission } from '../data/permissions';

export interface ApiUser {
  id: string;
  nom: string;
  telephone: string;
  role: UserRole;
  /**
   * Droits accordés à cette personne (vide pour le propriétaire, qui a tout).
   * Absent des réponses d'inscription, où le compte créé est forcément OWNER.
   */
  permissions?: EmployeePermission[];
  /** Case « Commercial » de la fiche employé. */
  estCommercial?: boolean;
}

export type CountryCode = 'CI' | 'SN' | 'BJ' | 'TG' | 'ML' | 'BF';

export interface ApiBusiness {
  id: string;
  nom: string;
  statut: string;
  typeActivite?: string;
  devise?: string;
  ville?: string | null;
  pays?: string | null;
  email?: string | null;
  planCode?: 'SOLO' | 'BUSINESS' | null;
  trialEndsAt?: string | null;
  subscriptionEndsAt?: string | null;
  trialDaysLeft?: number | null;
  /** Durée de l'essai offerte à l'inscription : 30 jours, ou plus avec un code d'affiliation. */
  dureeEssaiJours?: number;
  locked?: boolean;
  cashRegisterMode?: 'LIBRE' | 'STRICT';
  /** « Suivre les ventes par commercial » (Réglages), désactivé par défaut. */
  suiviCommercialActif?: boolean;
  /**
   * Réglages partagés entre les appareils de la boutique (GET /auth/me).
   * null : le propriétaire n'en a encore envoyé aucun. Absent (réponse de
   * connexion ou d'inscription) : inconnu, le prochain recalage le lira.
   */
  reglages?: Record<string, unknown> | null;
}

export interface MeResponse {
  user: ApiUser;
  business: ApiBusiness;
}

export interface RegisterInput {
  businessNom: string;
  ville?: string;
  pays: CountryCode;
  email?: string;
  telephone: string;
  pin: string;
  /** Produits / Services / Les deux : fixe le vocabulaire de l'app. */
  typeActivite: ActivityType;
  /** Code d'affiliation saisi à la main. Ignoré par le serveur si un lien d'affilié a été suivi. */
  affiliateCode?: string;
}

/** Numéro WhatsApp OU e-mail de la boutique (propriétaire seulement), au choix. */
export interface LoginInput {
  telephone?: string;
  email?: string;
  pin: string;
  businessId?: string;
}

export type LoginResult =
  | { requiresBusinessSelection: true; businesses: { businessId: string; businessNom: string }[] }
  | { requiresBusinessSelection?: false; userId: string; businessId: string };

/** GET /auth/me — renvoie null si aucune session valide (401 AUTH_SESSION_EXPIRED). */
export async function fetchCurrentSession(): Promise<MeResponse | null> {
  try {
    return await api.get<MeResponse>('/auth/me');
  } catch (error) {
    if (error instanceof ApiError && error.code === 'AUTH_SESSION_EXPIRED') {
      return null;
    }
    throw error;
  }
}

/**
 * Le code d'un lien d'affilié n'est pas envoyé ici : le serveur le lit dans
 * son propre cookie signé (voir claimReferral). Une fois la boutique créée,
 * l'indice local du lien s'efface.
 */
export async function registerBusiness(input: RegisterInput) {
  const result = await api.post<{ business: ApiBusiness; user: ApiUser }>('/auth/register', input);
  clearAffiliateCode();
  return result;
}

export function login(input: LoginInput) {
  return api.post<LoginResult>('/auth/login', input);
}

export function logout() {
  return api.post<{ loggedOut: true }>('/auth/logout');
}

/** Code à usage unique (2 minutes) qui ouvre le pont Android déjà connecté. */
export function createPontCode() {
  return api.post<{ code: string }>('/auth/pont/code').then((d) => d.code);
}

/** Dans le pont : échange le code contre une session. */
export function redeemPontCode(code: string) {
  return api.post<{ userId: string; businessId: string }>('/auth/pont/connexion', { code });
}

export function closeAccount() {
  return api.post<{ closed: true }>('/auth/close-account');
}

export interface ApiSession {
  id: string;
  ip: string | null;
  userAgent: string | null;
  createdAt: string;
  isCurrent: boolean;
}

/** "Mes appareils connectés" (réglages > Mon compte). */
export function listMySessions() {
  return api.get<{ sessions: ApiSession[] }>('/auth/sessions').then((d) => d.sessions);
}

export function revokeSession(sessionId: string) {
  return api.delete<{ revoked: true }>(`/auth/sessions/${sessionId}`);
}

/** "Me déconnecter partout" : coupe toutes les autres sessions. */
export function revokeOtherSessions() {
  return api.delete<{ revoked: number }>('/auth/sessions').then((d) => d.revoked);
}

// ─── PIN oublié ────────────────────────────────────────────────────────────
// Parcours en 3 temps : demander le code, le vérifier (sans le consommer, pour
// que l'écran suivant puisse encore s'en servir), puis choisir le nouveau PIN.

export interface ResetBusinessChoice {
  businessId: string;
  businessNom: string;
}

/** Où part le code : WhatsApp du compte, ou e-mail renseigné à l'inscription de la boutique. */
export type ResetTarget = { canal: 'WHATSAPP'; telephone: string } | { canal: 'EMAIL'; email: string };

/**
 * Demande un code à 6 chiffres. La réponse est la même que le compte existe
 * ou non (« Si ce compte existe, un code vient d'être envoyé. »).
 */
export function requestPinReset(target: ResetTarget) {
  return api.post<{ sent: true; message: string }>('/auth/reset-code/request', target).then((d) => d.message);
}

/** Vérifie le code reçu et renvoie les boutiques concernées. */
export function verifyPinReset(target: ResetTarget, code: string) {
  return api
    .post<{ verified: true; businesses: ResetBusinessChoice[] }>('/auth/reset-code/verify', { ...target, code })
    .then((d) => d.businesses);
}

/** Enregistre le nouveau PIN. `businessId` n'est utile qu'en multi-boutiques. */
export function confirmPinReset(target: ResetTarget, input: { code: string; newPin: string; businessId?: string }) {
  return api.post<{ reset: true }>('/auth/reset-code/confirm', { ...target, ...input });
}

// ─── Connexion par code WhatsApp / mot de passe oublié (modèle Meta) ───────
// Le serveur décide de tout : limites, durée du code, nombre d'essais. Le code
// n'est jamais renvoyé par l'API.

export type OtpPurpose = 'LOGIN' | 'PASSWORD_RESET';

export type OtpVerifyResult =
  | { requiresBusinessSelection: true; businesses: ResetBusinessChoice[] }
  | { requiresBusinessSelection?: false; userId?: string; businessId?: string; resetToken?: string };

/** Demande un code. La réponse est la même que le numéro ait un compte ou non. */
export function requestWhatsappCode(phone: string, purpose: OtpPurpose) {
  return api.post<{ sent: true; message: string }>('/auth/otp/request', { phone, purpose }).then((d) => d.message);
}

/**
 * Vérifie le code. LOGIN : ouvre la session (cookie posé par le serveur).
 * PASSWORD_RESET : renvoie un resetToken. `businessId` seulement si le numéro
 * ouvre plusieurs boutiques (deuxième appel, même code).
 */
export function verifyWhatsappCode(input: { phone: string; purpose: OtpPurpose; code: string; businessId?: string }) {
  return api.post<OtpVerifyResult>('/auth/otp/verify', input);
}

/** Change le mot de passe avec le jeton ; ferme toutes les sessions du compte. */
export function resetPasswordWithToken(resetToken: string, newPin: string) {
  return api.post<{ reset: true }>('/auth/password/reset', { resetToken, newPin });
}
