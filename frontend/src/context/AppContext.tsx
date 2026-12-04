import React, { createContext, useContext, useState, useEffect, useMemo, useRef, ReactNode } from 'react';
import { matchPath, type MoreSubTab } from '../utils/routes';
import {
  Product,
  ProductCode,
  BarcodeFormat,
  CodeOrigin,
  Customer,
  Sale,
  Expense,
  ShopSettings,
  UIState,
  UserRole,
  ActivityType,
  PaymentMethod,
  CartItem,
  CashRegisterSession,
  CashMovement,
  NavigationTab,
  StockMovement,
  StockReception,
  StockCount,
  StockCountItem,
  StockReceptionLine,
  ReceiptDelivery,
  ReceiptDeliveryChannel,
  Versement,
} from '../types';
import {
  initialProducts,
  initialCustomers,
  initialSales,
  initialExpenses,
  initialSettings,
  initialCashSessions,
  initialCashMovements,
  initialStockMovements,
  initialStockReceptions,
  initialStockCounts,
} from '../data/mockInitialData';
import {
  formatMoney,
  generateUUID,
  getTerminology,
} from '../utils/formatters';
import { countLabel } from '../utils/plural';
import { validateBarcodeChecksum } from '../utils/barcodeEngine';
import { findProductByCode as lookupProductByCode } from '../utils/productCodeLookup';
import confetti from 'canvas-confetti';
import { PLANS, QUOTA_MESSAGES, TRIAL_DAYS } from '../data/plans';
import type { EmployeePermission } from '../data/permissions';
import * as authApi from '../api/auth';
import * as businessApi from '../api/business';
import * as productsApi from '../api/products';
import * as customersApi from '../api/customers';
import * as ordersApi from '../api/orders';
import * as cashApi from '../api/cash';
import * as expensesApi from '../api/expenses';
import * as stockApi from '../api/stock';
import * as usersApi from '../api/users';
import * as commerciauxApi from '../api/commerciaux';
import { ApiError, generateClientUuid } from '../api/client';
import * as paymentsApi from '../api/payments';
import {
  buildOptimisticProduct,
  buildOptimisticSale,
  haptic,
  revertSaleFromStock,
  applySaleToStock,
  applySaleToCustomerDebt,
  reconcileCustomerBalances,
} from '../offline/optimistic';
import {
  SERVER_DEDUPLICATED,
  dequeue,
  enqueue,
  listPending,
  markAttempt,
  pendingForBusiness,
  retryDelayMs,
  type PendingMutation,
} from '../offline/queue';
import {
  belongsToAnotherShop,
  decideAfterFailure,
  isMissingResource,
  isNetworkFailure,
  isUncertainOutcome,
  mergePending,
} from '../offline/replayPolicy';
import { findCustomerByNameAndPhone, findProductByName, isServerId } from '../offline/recovery';
import { loadIdMap, clearSnapshot, loadSnapshot, saveIdMap, saveSnapshot } from '../offline/cache';
import { CACHE_STORE, QUEUE_STORE, idbClear } from '../offline/idb';
import { clearPrintQueue } from '../lib/print/printQueue';
import { NO_CATEGORY_LABEL } from '../api/categories';
import { hasSessionHint, markSessionEnded, markSessionStarted } from '../utils/session';
import { setupAutoPush } from '../api/push';

/** Réglages propres à UNE boutique : remis à zéro quand l'appareil change de boutique. */
const SHOP_PROFILE_KEYS = [
  'telephone',
  'whatsapp',
  'adresse',
  'receiptMessage',
  'receiptNotes',
  'logoUrl',
  'logoTransparentUrl',
  'receiptSettings',
  'labelSettings',
  'productCategories',
  'expenseCategories',
  'lastInternalCodeNumber',
  'remiseMaxVendeur',
  'maxDiscountPercent',
  'autoriserStockNegatif',
  'seuilEcartComptage',
  'depenseAutoReception',
  'fondCaisseHabituel',
  'rappelFermetureCaisse',
  'currentSellerName',
] as const satisfies readonly (keyof ShopSettings)[];

/**
 * Réglages communs à TOUS les appareils de la boutique : enregistrés sur le
 * serveur (Business.reglages) et relus à chaque recalage. Avant, ils restaient
 * sur le téléphone où ils avaient été faits — le patron changeait son reçu, le
 * vendeur imprimait toujours l'ancien. Le reste (mode d'affichage du tableau
 * de bord, vendeur actif, compteur de codes...) reste propre à l'appareil.
 */
const SHARED_SETTINGS_KEYS = [
  'shopName',
  'activityType',
  'city',
  'telephone',
  'whatsapp',
  'adresse',
  'fuseauHoraire',
  'receiptMessage',
  'receiptNotes',
  'showLogo',
  'compactReceipt',
  'showPhone',
  'logoUrl',
  'logoTransparentUrl',
  'receiptSettings',
  'labelSettings',
  'remiseMaxVendeur',
  'maxDiscountPercent',
  'autoriserStockNegatif',
  'seuilEcartComptage',
  'depenseAutoReception',
  'fondCaisseHabituel',
  'rappelFermetureCaisse',
] as const satisfies readonly (keyof ShopSettings)[];
type SharedSettingKey = (typeof SHARED_SETTINGS_KEYS)[number];
const isSharedSettingKey = (key: string): key is SharedSettingKey =>
  (SHARED_SETTINGS_KEYS as readonly string[]).includes(key);

/**
 * Suivi local des réglages partagés, pour UNE boutique :
 * - `pending` : clés modifiées ici et pas encore acceptées par le serveur
 *   (survit à une fermeture de l'app : un réglage fait hors ligne part au
 *   retour du réseau au lieu d'être écrasé par l'ancienne version serveur) ;
 * - `seen` : dernière version serveur appliquée, pour ne réappliquer que ce
 *   qui a vraiment changé depuis.
 */
interface SharedSettingsSync {
  businessId: string | null;
  pending: SharedSettingKey[];
  seen: string | null;
}
const SHARED_SYNC_KEY = 'morocash_shared_settings_v1';

function readSharedSync(): SharedSettingsSync {
  try {
    const raw = localStorage.getItem(SHARED_SYNC_KEY);
    if (raw) return JSON.parse(raw) as SharedSettingsSync;
  } catch {
    // Stockage illisible : on repart de zéro, le serveur fait foi.
  }
  return { businessId: null, pending: [], seen: null };
}

function writeSharedSync(sync: SharedSettingsSync) {
  try {
    localStorage.setItem(SHARED_SYNC_KEY, JSON.stringify(sync));
  } catch {
    // Stockage plein ou bloqué : le prochain recalage renverra tout.
  }
}

function apiErrorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  return 'Impossible de joindre le serveur. Réessaie.';
}


/** Ce que « Encaisser » renvoie à l'écran pour afficher sa confirmation. */
export interface DebtPaymentResult {
  customerName: string;
  amount: number;
  /** Dette restante du client : celle du serveur, ou provisoire hors ligne. */
  remainingDebt: number;
  /** Un versement par commande touchée. */
  versements: Versement[];
  /** Gardé sur le téléphone : le serveur ne l'a pas encore reçu. */
  pending: boolean;
}

/**
 * Versement pas encore envoyé. Il n'a ni rang, ni commande, ni numéro de
 * reçu : c'est le serveur qui les attribuera en répartissant le montant.
 */
function pendingVersementFrom(
  clientUuid: string,
  customerId: string,
  amount: number,
  method: PaymentMethod,
  createdAt: string,
  customer?: { name?: string; phone?: string }
): Versement {
  return {
    id: clientUuid,
    clientUuid,
    numero: null,
    atOrder: false,
    orderId: null,
    orderReference: null,
    orderDate: null,
    orderTotal: null,
    orderClientUuid: null,
    orderItems: null,
    customerId,
    customerName: customer?.name ?? null,
    customerPhone: customer?.phone ?? null,
    amount,
    method,
    createdAt,
    remainingAfter: null,
    paidSoFar: null,
    receiptNumber: null,
    isCancelled: false,
    collectedBy: null,
    isPending: true,
  };
}

interface AppContextType {
  // Auth réel (étape 13) — remplace l'ancien onboarding local uniquement.
  authStatus: 'loading' | 'anonymous' | 'authenticated';
  currentUser: authApi.ApiUser | null;
  currentBusiness: authApi.ApiBusiness | null;
  registerBusinessAccount: (
    input: authApi.RegisterInput
  ) => Promise<{ success: boolean; message?: string }>;
  /**
   * Nom de la boutique tout juste créée, tant que l'écran de bienvenue n'a pas
   * été fermé. Null le reste du temps — une session retrouvée au démarrage ne
   * rejoue jamais cet écran.
   */
  justRegisteredShop: string | null;
  dismissWelcome: () => void;
  loginUser: (
    input: authApi.LoginInput
  ) => Promise<{ success: boolean; requiresBusinessSelection?: boolean; businesses?: { businessId: string; businessNom: string }[]; message?: string }>;
  /** Après une connexion par code WhatsApp : le serveur a posé le cookie, on charge la session comme loginUser. */
  completeCodeLogin: () => Promise<{ success: boolean; message?: string }>;
  logoutUser: () => Promise<void>;
  closeAccount: () => Promise<boolean>;

  // State
  uiState: UIState;
  setUiState: (state: UIState) => void;
  settings: ShopSettings;
  updateSettings: (newSettings: Partial<ShopSettings>) => void;
  updateCashRegisterMode: (mode: 'LIBRE' | 'STRICT') => Promise<boolean>;
  /** Réglages → « Suivre les ventes par commercial » (propriétaire). */
  updateSuiviCommercial: (actif: boolean) => Promise<boolean>;
  /** Relit la formule depuis le serveur (après un paiement d'abonnement). */
  refreshPlanStatus: () => Promise<void>;
  /** Relit tout de suite le serveur (bouton « Actualiser » de la barre haute). */
  refreshNow: () => Promise<void>;
  isRefreshing: boolean;
  products: Product[];
  customers: Customer[];
  sales: Sale[];
  expenses: Expense[];
  cart: CartItem[];
  cashSessions: CashRegisterSession[];
  activeCashSession: CashRegisterSession | null;
  cashMovements: CashMovement[];
  activeTab: NavigationTab;
  setActiveTab: (tab: NavigationTab) => void;
  activeMoreSubTab: MoreSubTab | null;
  setActiveMoreSubTab: (subTab: MoreSubTab | null) => void;
  // Piloté depuis l'extérieur de l'onglet Clients (liens "Qui me doit" du tableau
  // de bord, de la caisse, du menu Plus et de la barre latérale) pour ouvrir la
  // liste déjà filtrée sur les débiteurs plutôt que la liste complète des clients.
  customersDebtorsFilter: boolean;
  setCustomersDebtorsFilter: (value: boolean) => void;
  // Ouvre la liste des clients en avant sur un client precis (depuis le detail
  // d'une commande). La liste consomme la demande puis la remet a null.
  customerToFocus: string | null;
  focusCustomer: (customerId: string) => void;
  clearCustomerFocus: () => void;
  // Ouvre directement le formulaire « Saisir une dépense » (bouton Créer de la
  // barre du bas). L'écran Dépenses consomme la demande puis la remet à false.
  newExpenseRequested: boolean;
  openNewExpense: () => void;
  clearNewExpenseRequest: () => void;

  // Modals & Flows
  isNewSaleOpen: boolean;
  setIsNewSaleOpen: (open: boolean) => void;
  // Formulaire "nouveau produit" — pilote depuis l'adresse /produits/nouveau
  // autant que depuis le bouton de la liste, pour que l'adresse et l'ecran
  // affiche ne puissent pas diverger.
  isNewProductOpen: boolean;
  setIsNewProductOpen: (open: boolean) => void;
  // Ouvre la vente sauf abonnement expiré — redirige alors vers l'écran
  // d'abonnement au lieu d'ouvrir la modale (§ paywall).
  attemptNewSale: () => void;
  // true dès que l'abonnement est expiré : sert à griser (visuellement) tous
  // les boutons d'action qui créent/modifient des données, sans les cacher —
  // l'utilisateur doit voir qu'ils existent mais comprendre qu'ils sont bloqués.
  isWriteLocked: boolean;
  // Porte générique pour toute action de création/modification (ouvrir un
  // produit, une réception, la caisse, etc.) : bloque et redirige vers
  // l'abonnement si l'essai/l'abonnement est expiré, sinon exécute l'action.
  gateWrite: (action: () => void) => void;
  selectedSaleForReceipt: Sale | null;
  setSelectedSaleForReceipt: (sale: Sale | null) => void;
  saleSuccessReceipt: Sale | null;
  setSaleSuccessReceipt: (sale: Sale | null) => void;
  receiptDeliveries: ReceiptDelivery[];
  recordReceiptDelivery: (
    orderId: string,
    canal: ReceiptDeliveryChannel,
    orderReference?: string,
    destinataire?: { nom: string; telephone?: string }
  ) => void;
  toastMessage: { text: string; type: 'success' | 'warning' | 'error' | 'info' } | null;
  showToast: (text: string, type?: 'success' | 'warning' | 'error' | 'info') => void;
  
  // Cart Actions
  addToCart: (product: Product) => void;
  removeFromCart: (productId: string) => void;
  updateCartQuantity: (productId: string, delta: number) => void;
  setCartQuantity: (productId: string, quantity: number) => void;
  clearCart: () => void;
  cartTotal: number;
  cartItemCount: number;

  // Business Actions
  completeSale: (params: {
    paidAmount: number;
    paymentMethod: PaymentMethod;
    discount?: number;
    discountMode?: 'PERCENTAGE' | 'AMOUNT';
    discountValue?: number;
    deliveryFee?: number;
    customerId?: string;
    customerName?: string;
    customerPhone?: string;
    notes?: string;
  }) => Promise<Sale | null>;
  cancelSale: (saleId: string, reason?: string) => Promise<void>;
  collectSalePayment: (saleId: string, amount: number, paymentMethod: PaymentMethod) => Promise<boolean>;
  assignCustomerToSale: (saleId: string, customerId: string, customerName: string, customerPhone?: string) => void;

  addProduct: (product: Omit<Product, 'id' | 'salesCount' | 'createdAt'>) => Promise<Product | null>;
  updateProduct: (id: string, updates: Partial<Product>) => Promise<void>;
  deleteProduct: (id: string) => Promise<void>;
  
  // Scannable Product Codes Management
  findProductByCode: (code: string) => Product | undefined;
  addProductCode: (
    productId: string,
    code: string,
    format: BarcodeFormat,
    origin: CodeOrigin,
    isPrimary?: boolean
  ) => { success: boolean; conflictProduct?: Product; message?: string };
  transferProductCode: (fromProductId: string, toProductId: string, code: string) => void;
  removeProductCode: (productId: string, codeId: string) => { success: boolean; message?: string };
  setPrimaryProductCode: (productId: string, codeId: string) => void;

  addCustomer: (customer: Omit<Customer, 'id' | 'debtAgeDays' | 'lastActivity'>) => Promise<Customer | null>;
  updateCustomerPhone: (customerId: string, phone: string) => Promise<boolean>;
  /**
   * « Encaisser » depuis « Qui me doit ». Renvoie ce que le serveur a
   * enregistré (ou, hors ligne, le versement gardé sur le téléphone), ou null
   * si le serveur a refusé — le message a alors déjà été affiché.
   */
  recordDebtPayment: (
    customerId: string,
    amount: number,
    paymentMethod: PaymentMethod
  ) => Promise<DebtPaymentResult | null>;
  /** Annule un versement (propriétaire, motif obligatoire). Rien n'est supprimé. */
  cancelVersement: (paymentId: string, motif: string) => Promise<boolean>;
  /** Versements gardés sur le téléphone, pas encore envoyés au serveur. */
  pendingVersements: Versement[];
  /** Augmente à chaque relecture réussie du serveur : les écrans qui lisent
   *  un chiffre calculé par le serveur (total vendu…) le relisent alors. */
  dataVersion: number;
  /** Ouvre la page Commandes sur le détail d'une commande précise. */
  openOrder: (saleId: string) => void;
  orderToOpen: string | null;
  clearOrderToOpen: () => void;

  addExpense: (expense: Omit<Expense, 'id' | 'syncStatus'>) => Promise<Expense | null>;

  // Employees (BLOC 8) — écrit réellement sur le backend (étape 13).
  employees: usersApi.ApiEmployee[];
  fetchEmployees: () => Promise<void>;
  addEmployee: (input: {
    nom: string;
    telephone: string;
    pin: string;
    role: 'SELLER' | 'ACCOUNTANT';
    permissions: EmployeePermission[];
    estCommercial?: boolean;
  }) => Promise<boolean>;
  setEmployeeActive: (id: string, actif: boolean) => Promise<boolean>;
  setEmployeeCommercial: (id: string, estCommercial: boolean) => Promise<boolean>;
  /** Rôle et droits d'un employé — appliqués à sa prochaine connexion. */
  setEmployeeAccess: (
    id: string,
    changes: { role?: 'SELLER' | 'ACCOUNTANT'; permissions?: EmployeePermission[] }
  ) => Promise<boolean>;
  resetEmployeeCode: (id: string, pin: string) => Promise<boolean>;
  /** Correction du commercial d'une vente (propriétaire, en ligne). */
  setSaleCommercial: (saleId: string, commercialId: string | null) => Promise<boolean>;

  // "Mes appareils connectés" (réglages > Mon compte) — sessions réelles de l'utilisateur.
  mySessions: authApi.ApiSession[];
  fetchMySessions: () => Promise<void>;
  revokeMySession: (sessionId: string) => Promise<boolean>;
  revokeOtherMySessions: () => Promise<boolean>;

  // Cash Register Actions
  openCashRegister: (fondDepart: number) => Promise<void>;
  closeCashRegister: (montantCompte: number, commentaire?: string) => Promise<void>;
  addCashMovement: (params: {
    type: 'ENTREE' | 'SORTIE';
    origine: 'COMMANDE' | 'REMBOURSEMENT' | 'DEPENSE' | 'APPORT' | 'RETRAIT';
    montant: number;
    methode: PaymentMethod;
    motif?: string;
    referenceId?: string;
  }) => Promise<void>;

  // Stock Movements & Tracking
  stockMovements: StockMovement[];
  stockReceptions: StockReception[];
  stockCounts: StockCount[];
  /** `dateOperation` : jour déclaré de l'opération, en AAAA-MM-JJ. Absent, c'est aujourd'hui. */
  recordStockReception: (params: {
    fournisseur?: string;
    note?: string;
    justificatif_url?: string;
    dateOperation?: string;
    lines: StockReceptionLine[];
  }) => Promise<{ reception: StockReception; expense: Expense | null } | null>;
  recordStockBreakage: (params: {
    productId: string;
    quantity: number;
    motif: string;
    note?: string;
    photo?: string;
    dateOperation?: string;
  }) => Promise<StockMovement | null>;
  recordStockLoss: (params: {
    productId: string;
    quantity: number;
    motif: string;
    note?: string;
    photo?: string;
    dateOperation?: string;
  }) => Promise<StockMovement | null>;
  /** `items` ne contient que les articles réellement comptés. */
  recordStockCount: (params: {
    perimetre: string;
    items: { productId: string; countedQty: number; motif?: string }[];
    commentaire?: string;
    dateOperation?: string;
  }) => Promise<StockCount | null>;
  /** Relit un inventaire validé, article par article, pour l'afficher ou l'exporter. */
  fetchStockCountDetail: (countId: string) => Promise<StockCountItem[] | null>;
  cancelStockMovement: (
    movementId: string,
    reason: string
  ) => Promise<{ success: boolean; message?: string }>;

  // Sync & Offline Engine
  syncPendingOperations: () => Promise<void>;
  toggleOfflineMode: () => void;
  // Efface tout ce qui est garde sur cet appareil, puis recharge depuis la
  // base. Ne restaure plus une boutique de demonstration : il n'y en a plus.
  clearLocalData: () => Promise<void>;

  // ── Envoi differe (points 1 et 2) ─────────────────────────────────────
  /** Ecritures pas encore confirmees par le serveur. */
  pendingMutations: PendingMutation[];
  /** Vrai tant qu'une reprise de la file est en cours. */
  isSyncing: boolean;
  hasLoadedOnce: boolean;
  /** Etat reel du reseau, independant du bascule manuel des reglages. */
  isOnline: boolean;
  /**
   * Dernier refus du serveur : affiche en bande basse avec "Reessayer".
   * Aucune donnee n'est perdue tant que cette bande est la.
   */
  pendingFailure: { message: string; canRetry: boolean } | null;
  dismissPendingFailure: () => void;
  /** Nombre d'elements envoyes lors de la derniere reprise ("4 elements envoyes"). */
  lastSyncedCount: number | null;
  /** Vrai pour une commande encore dans la file (badge "En attente"). */
  isSalePending: (saleId: string) => boolean;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

const STORAGE_KEYS = {
  SETTINGS: 'morocash_settings_v3',
  PRODUCTS: 'morocash_products_v3',
  CUSTOMERS: 'morocash_customers_v3',
  SALES: 'morocash_sales_v3',
  EXPENSES: 'morocash_expenses_v3',
  CART: 'morocash_cart_v3',
  CASH_SESSIONS: 'morocash_cash_sessions_v3',
  CASH_MOVEMENTS: 'morocash_cash_movements_v3',
  STOCK_MOVEMENTS: 'morocash_stock_movements_v3',
  STOCK_RECEPTIONS: 'morocash_stock_receptions_v3',
  STOCK_COUNTS: 'morocash_stock_counts_v3',
  RECEIPT_DELIVERIES: 'morocash_receipt_deliveries_v3',
};

/*
 * Aucun envoi de recu pre-rempli.
 *
 * Ces cinq lignes de demonstration portaient de vraies references de commande
 * ("CMD-20260904-0046") et un nom de commercant invente : l'historique d'une
 * commande reelle affichait donc des envois qui n'avaient jamais eu lieu, au
 * nom de quelqu'un d'autre. L'historique ne montre desormais que ce qui s'est
 * reellement passe sur cet appareil.
 */
const defaultReceiptDeliveries: ReceiptDelivery[] = [];

/** Code-barres saisi dans un formulaire, prêt à partir au serveur. */
function codesToAdd(barcode: string | undefined, origine: CodeOrigin = 'MANUEL'): productsApi.CodeToAdd[] {
  const code = barcode?.trim();
  return code ? [{ code, format: validateBarcodeChecksum(code).format, origine }] : [];
}

export const AppProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  // 1. Settings State
  const [settings, setSettings] = useState<ShopSettings>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.SETTINGS);
      return saved ? JSON.parse(saved) : initialSettings;
    } catch {
      return initialSettings;
    }
  });

  // 1b. Auth réel (étape 13) — session cookie vérifiée auprès du vrai backend
  // au montage ; tant que 'loading', on n'affiche ni l'app ni l'écran de connexion.
  const [authStatus, setAuthStatus] = useState<'loading' | 'anonymous' | 'authenticated'>('loading');
  // Écran de bienvenue : posé par registerBusinessAccount, effacé au clic sur
  // « Aller à mon tableau de bord ». Jamais persisté — rouvrir l'app ne le
  // rejoue pas.
  const [justRegisteredShop, setJustRegisteredShop] = useState<string | null>(null);
  // Lu par les ecouteurs poses une seule fois au montage (retour au premier
  // plan), qui captureraient sinon la valeur du premier rendu.
  const authStatusRef = useRef(authStatus);
  authStatusRef.current = authStatus;
  const [currentUser, setCurrentUser] = useState<authApi.ApiUser | null>(null);
  const [currentBusiness, setCurrentBusiness] = useState<authApi.ApiBusiness | null>(null);

  // 2. UI State
  const [uiState, setUiState] = useState<UIState>(settings.isOfflineMode ? 'OFFLINE' : 'READY');

  // 3. Data Collections
  const [products, setProducts] = useState<Product[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.PRODUCTS);
      const loaded: Product[] = saved ? JSON.parse(saved) : initialProducts;
      const shopCode = settings.shopCode || 'A7K2X';

      return loaded.map((p, idx) => {
        // Le code interne vient du SERVEUR, qui le genere a la creation du
        // produit (INT-XXXXXXXXX) et garantit son unicite dans la boutique.
        // On n'en fabrique plus ici : un code invente localement n'existait
        // pour personne d'autre — il finissait imprime sur l'etiquette, puis
        // introuvable au scan des que le catalogue etait recharge du serveur.
        const internalCode = p.internalCode;
        const codes = p.productCodes ? [...p.productCodes] : [];

        const hasHouseCode =
          !internalCode || codes.some((c) => c.origine === 'GENERE' || c.code === internalCode);
        if (!hasHouseCode) {
          codes.unshift({
            id: `code-gen-${p.id || idx}`,
            business_id: shopCode,
            product_id: p.id,
            code: internalCode,
            format: 'INTERNE',
            origine: 'GENERE',
            est_principal: !p.barcode && codes.length === 0,
            created_at: p.createdAt || new Date().toISOString(),
          });
        }

        if (p.barcode && !codes.some((c) => c.code === p.barcode)) {
          codes.push({
            id: `code-fac-${p.id || idx}`,
            business_id: shopCode,
            product_id: p.id,
            code: p.barcode,
            format: validateBarcodeChecksum(p.barcode).format,
            origine: 'MANUEL',
            est_principal: true,
            created_at: p.createdAt || new Date().toISOString(),
          });
        }

        if (!codes.some((c) => c.est_principal) && codes.length > 0) {
          codes[0].est_principal = true;
        }

        return {
          ...p,
          internalCode,
          productCodes: codes,
        };
      });
    } catch {
      return initialProducts;
    }
  });

  const [customers, setCustomers] = useState<Customer[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.CUSTOMERS);
      return saved ? JSON.parse(saved) : initialCustomers;
    } catch {
      return initialCustomers;
    }
  });

  const [sales, setSales] = useState<Sale[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.SALES);
      const parsed: Sale[] = saved ? JSON.parse(saved) : initialSales;
      return parsed
        .filter((s) => !s.items?.some((it) => it.productId === 'debt-payment'))
        .map((s) => {
          let ref = s.reference;
          if (ref.startsWith('VNT-')) ref = ref.replace('VNT-', 'CMD-');
          if (ref.startsWith('LOC-')) ref = ref.replace('LOC-', 'CMD-');
          return { ...s, reference: ref };
        });
    } catch {
      return initialSales;
    }
  });

  const [expenses, setExpenses] = useState<Expense[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.EXPENSES);
      return saved ? JSON.parse(saved) : initialExpenses;
    } catch {
      return initialExpenses;
    }
  });

  // Employees — toujours rechargé depuis le backend (jamais persisté en local,
  // contrairement aux données ci-dessus qui datent de l'ère mock).
  const [employees, setEmployees] = useState<usersApi.ApiEmployee[]>([]);
  const [mySessions, setMySessions] = useState<authApi.ApiSession[]>([]);

  // 4. Cart State (Persists across crashes and reloads as per §3 & §8)
  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.CART);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // 5. Offline Sync Queue
  // 6. Cash Register State (BLOC 7)
  const [cashSessions, setCashSessions] = useState<CashRegisterSession[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.CASH_SESSIONS);
      return saved ? JSON.parse(saved) : initialCashSessions;
    } catch {
      return initialCashSessions;
    }
  });

  const [cashMovements, setCashMovements] = useState<CashMovement[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.CASH_MOVEMENTS);
      return saved ? JSON.parse(saved) : initialCashMovements;
    } catch {
      return initialCashMovements;
    }
  });

  const activeCashSession = cashSessions.find((s) => s.statut === 'OUVERTE') || null;

  // 7. Stock Movements State
  const [stockMovements, setStockMovements] = useState<StockMovement[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.STOCK_MOVEMENTS);
      return saved ? JSON.parse(saved) : initialStockMovements;
    } catch {
      return initialStockMovements;
    }
  });

  const [stockReceptions, setStockReceptions] = useState<StockReception[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.STOCK_RECEPTIONS);
      return saved ? JSON.parse(saved) : initialStockReceptions;
    } catch {
      return initialStockReceptions;
    }
  });

  const [stockCounts, setStockCounts] = useState<StockCount[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.STOCK_COUNTS);
      return saved ? JSON.parse(saved) : initialStockCounts;
    } catch {
      return initialStockCounts;
    }
  });

  // 8. Navigation and Modals
  // L'onglet ouvert au démarrage vient de l'URL : un permalien (/products,
  // /more/settings...) doit rouvrir exactement l'écran qu'il désigne.
  const initialRoute = typeof window !== 'undefined' ? matchPath(window.location.pathname) : null;
  const [activeTab, setActiveTab] = useState<NavigationTab>(initialRoute?.tab ?? 'home');
  const [activeMoreSubTab, setActiveMoreSubTab] = useState<MoreSubTab | null>(
    initialRoute?.subTab ?? null
  );
  const [customersDebtorsFilter, setCustomersDebtorsFilter] = useState(
    initialRoute?.debtorsOnly ?? false
  );
  const [customerToFocus, setCustomerToFocus] = useState<string | null>(null);
  const [orderToOpen, setOrderToOpen] = useState<string | null>(null);
  const [dataVersion, setDataVersion] = useState(0);
  const [newExpenseRequested, setNewExpenseRequested] = useState(false);
  const [isNewSaleOpen, setIsNewSaleOpen] = useState(initialRoute?.modal === 'new-sale');
  const [isNewProductOpen, setIsNewProductOpen] = useState(initialRoute?.modal === 'new-product');

  // ── Envoi differe ───────────────────────────────────────────────────────
  // Tout ce qui n'a pas encore ete confirme par le serveur vit ici ET dans
  // IndexedDB : l'etat React sert a l'affichage, IndexedDB survit a la
  // fermeture de l'app (c'est ce qui rend le mode avion utilisable).
  const [pendingMutations, setPendingMutations] = useState<PendingMutation[]>([]);
  const [isSyncing, setIsSyncing] = useState(false);
  // Premier chargement termine ? Sert aux ecrans a choisir entre un squelette
  // et un vrai etat vide — les deux se ressemblent, et les confondre fait dire
  // "aucune commande" a une app qui n'a simplement pas fini de charger.
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
  const [isOnline, setIsOnline] = useState(
    typeof navigator === 'undefined' ? true : navigator.onLine
  );
  const [pendingFailure, setPendingFailure] = useState<{ message: string; canRetry: boolean } | null>(
    null
  );
  const [lastSyncedCount, setLastSyncedCount] = useState<number | null>(null);
  // Une seule reprise a la fois : deux boucles concurrentes rejoueraient la
  // meme ecriture et, pour un produit (non dedoublonne en base), la creeraient
  // deux fois.
  const replayRunning = useRef(false);
  const replayTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Ecriture refusee par le serveur : la reprise automatique s'arrete la, en
  // attendant un clic sur "Reessayer" (voir replayQueue).
  const blockedId = useRef<string | null>(null);
  const replayRef = useRef<((opts?: { silent?: boolean; force?: boolean }) => Promise<void>) | null>(
    null
  );
  // Recalage périodique sur le serveur (voir resyncFromServer).
  const resyncRef = useRef<(() => Promise<unknown>) | null>(null);
  const lastRealLoadAt = useRef(0);
  const [selectedSaleForReceipt, setSelectedSaleForReceipt] = useState<Sale | null>(null);
  const [saleSuccessReceipt, setSaleSuccessReceipt] = useState<Sale | null>(null);
  const [receiptDeliveries, setReceiptDeliveries] = useState<ReceiptDelivery[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.RECEIPT_DELIVERIES);
      return saved ? JSON.parse(saved) : defaultReceiptDeliveries;
    } catch {
      return defaultReceiptDeliveries;
    }
  });
  const [toastMessage, setToastMessage] = useState<{ text: string; type: 'success' | 'warning' | 'error' | 'info' } | null>(null);

  // Persistence effects
  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(settings));
  }, [settings]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.RECEIPT_DELIVERIES, JSON.stringify(receiptDeliveries));
  }, [receiptDeliveries]);

  // Detection reseau : au retour de la connexion, la file repart toute seule
  // (point 2, "la reprise se declenche sur l'evenement online").
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      setSettings((prev) => ({ ...prev, isOfflineMode: false }));
      setUiState('READY');
      // Via la référence, jamais directement : cet écouteur n'est posé qu'une
      // fois, il capturerait sinon la toute première version de replayQueue,
      // avec la session pas encore chargée.
      void replayRef.current?.();
    };

    const handleOffline = () => {
      setIsOnline(false);
      setSettings((prev) => ({ ...prev, isOfflineMode: true }));
      setUiState('OFFLINE');
    };

    // Retour au premier plan : sur telephone, l'app est mise en veille par le
    // systeme et l'evenement `online` peut ne jamais arriver (reseau revenu
    // pendant que l'ecran etait eteint, bascule 4G/Wi-Fi...). On retente donc
    // aussi a chaque fois que le commercant revient sur l'app.
    const handleVisible = () => {
      if (document.visibilityState !== 'visible') return;
      if (!navigator.onLine) return;
      if (authStatusRef.current !== 'authenticated') return;
      void resyncRef.current?.();
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    document.addEventListener('visibilitychange', handleVisible);

    // Les dettes, la caisse et le stock bougent aussi depuis les autres
    // appareils de la boutique (vendeur, patron) : sans ce battement, un écran
    // resté ouvert affichait des soldes figés jusqu'au prochain rechargement.
    // 45 s : une vente faite sur un autre téléphone apparaît en moins d'une
    // minute, sans relire le serveur en boucle (chaque recalage = une dizaine
    // de requêtes) ; le bouton « Actualiser » sert quand on ne peut pas attendre.
    const resyncTimer = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      if (authStatusRef.current !== 'authenticated') return;
      void resyncRef.current?.();
    }, 45_000);

    // État réel du réseau au démarrage, dans les deux sens : `isOfflineMode`
    // est persisté avec les réglages, et sans cette remise à plat une app
    // fermée hors ligne rouvrait avec le bandeau « Hors ligne » alors que la
    // connexion était revenue.
    const offline = typeof navigator !== 'undefined' && !navigator.onLine;
    setSettings((prev) => ({ ...prev, isOfflineMode: offline }));
    setUiState(offline ? 'OFFLINE' : 'READY');

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      document.removeEventListener('visibilitychange', handleVisible);
      clearInterval(resyncTimer);
      if (replayTimer.current) clearTimeout(replayTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.PRODUCTS, JSON.stringify(products));
  }, [products]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.CUSTOMERS, JSON.stringify(customers));
  }, [customers]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.SALES, JSON.stringify(sales));
  }, [sales]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.EXPENSES, JSON.stringify(expenses));
  }, [expenses]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.CART, JSON.stringify(cart));
  }, [cart]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.CASH_SESSIONS, JSON.stringify(cashSessions));
  }, [cashSessions]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.CASH_MOVEMENTS, JSON.stringify(cashMovements));
  }, [cashMovements]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.STOCK_MOVEMENTS, JSON.stringify(stockMovements));
  }, [stockMovements]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.STOCK_RECEPTIONS, JSON.stringify(stockReceptions));
  }, [stockReceptions]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.STOCK_COUNTS, JSON.stringify(stockCounts));
  }, [stockCounts]);

  const showToast = (text: string, type: 'success' | 'warning' | 'error' | 'info' = 'info') => {
    setToastMessage({ text, type });
    setTimeout(() => {
      setToastMessage(null);
    }, 4000);
  };

  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const sharedFlushTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sharedFlushRunning = useRef(false);

  const updateSettings = (newSettings: Partial<ShopSettings>) => {
    setSettings((prev) => ({ ...prev, ...newSettings }));
    // Réglage commun à la boutique : noté « à envoyer », puis envoyé au
    // serveur une fois la saisie posée (un curseur ou une frappe = une seule
    // requête, pas une par mouvement).
    const shared = Object.keys(newSettings).filter(isSharedSettingKey);
    if (shared.length === 0) return;
    const sync = readSharedSync();
    writeSharedSync({ ...sync, pending: Array.from(new Set([...sync.pending, ...shared])) });
    if (sharedFlushTimer.current) clearTimeout(sharedFlushTimer.current);
    sharedFlushTimer.current = setTimeout(() => void flushSharedSettings(), 800);
  };

  /**
   * Applique la version serveur des réglages partagés, sauf les clés modifiées
   * ici et pas encore envoyées (elles sont plus récentes que le serveur).
   */
  const applyServerSettings = (reglages: Record<string, unknown>) => {
    const pending = new Set(readSharedSync().pending);
    setSettings((prev) => {
      const next = { ...prev } as unknown as Record<string, unknown>;
      for (const key of SHARED_SETTINGS_KEYS) {
        if (pending.has(key)) continue;
        // Clé absente côté serveur : jamais réglée par le propriétaire, la
        // valeur de l'appareil reste.
        if (key in reglages) next[key] = reglages[key];
      }
      return next as unknown as ShopSettings;
    });
  };

  /**
   * Envoie au serveur les réglages partagés modifiés sur cet appareil. Seul le
   * propriétaire peut les écrire (le serveur refuse les autres rôles) : chez
   * un vendeur, un réglage d'impression reste sur son téléphone jusqu'au
   * prochain changement fait par le patron.
   */
  const flushSharedSettings = async () => {
    if (sharedFlushTimer.current) {
      clearTimeout(sharedFlushTimer.current);
      sharedFlushTimer.current = null;
    }
    if (sharedFlushRunning.current) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    if (authStatusRef.current !== 'authenticated') return;
    const sync = readSharedSync();
    if (sync.pending.length === 0) return;
    if (settingsRef.current.role !== 'OWNER') {
      writeSharedSync({ ...sync, pending: [] });
      return;
    }

    const sent = [...sync.pending];
    const current = settingsRef.current as unknown as Record<string, unknown>;
    // `null` et non `undefined` : JSON.stringify perdrait la clé, et le
    // serveur ne saurait pas qu'un réglage (le logo...) a été effacé.
    const patch = Object.fromEntries(sent.map((key) => [key, current[key] ?? null]));

    sharedFlushRunning.current = true;
    try {
      const business = await businessApi.updateBusinessSettings({ reglages: patch });
      const after = readSharedSync();
      // Ce qui a été modifié PENDANT l'envoi reste à envoyer.
      writeSharedSync({
        ...after,
        pending: after.pending.filter((key) => !sent.includes(key) || current[key] !== settingsRef.current[key]),
        seen: JSON.stringify(business.reglages ?? {}),
      });
      // Le serveur remplace un logo en data URL par son lien Cloudinary :
      // l'appareil reprend ce lien, plus léger à garder et à afficher.
      if (business.reglages) applyServerSettings(business.reglages);
    } catch (error) {
      // Hors ligne ou serveur injoignable : les clés restent « à envoyer »,
      // le prochain recalage réessaie. Un refus réel est signalé.
      if (!isNetworkFailure(error)) showToast(apiErrorMessage(error), 'error');
    } finally {
      sharedFlushRunning.current = false;
    }
    if (readSharedSync().pending.length > 0 && sharedFlushTimer.current === null) {
      sharedFlushTimer.current = setTimeout(() => void flushSharedSettings(), 800);
    }
  };

  /**
   * Réglages partagés lus dans GET /auth/me : on envoie d'abord ce qui attend
   * ici, sinon on applique la version serveur si elle a changé. Le propriétaire
   * d'une boutique qui n'a encore rien en base y envoie les siens : ce sont
   * ceux que la boutique utilisait jusqu'ici.
   */
  const syncSharedSettings = async (session: authApi.MeResponse, opts: { force?: boolean } = {}) => {
    let sync = readSharedSync();
    if (sync.businessId !== session.business.id) {
      sync = { businessId: session.business.id, pending: [], seen: null };
      writeSharedSync(sync);
    }

    const reglages = session.business.reglages;
    if (reglages === undefined) return; // réponse sans réglages : rien à conclure
    if (reglages === null) {
      if (session.user.role !== 'OWNER') return;
      const current = settingsRef.current as unknown as Record<string, unknown>;
      const toSeed = SHARED_SETTINGS_KEYS.filter((key) => current[key] !== undefined);
      writeSharedSync({ ...sync, pending: Array.from(new Set([...sync.pending, ...toSeed])) });
      await flushSharedSettings();
      return;
    }

    if (sync.pending.length > 0 && session.user.role === 'OWNER') {
      await flushSharedSettings();
      return;
    }
    const serialized = JSON.stringify(reglages);
    // Au démarrage (force), on réapplique même une version déjà vue : la
    // session vient de remettre le nom de la boutique tiré de la base.
    if (!opts.force && serialized === sync.seen) return;
    applyServerSettings(reglages);
    writeSharedSync({ ...readSharedSync(), seen: serialized });
  };

  // Contrairement au reste de updateSettings (purement local, jamais persisté
  // côté serveur — limite pré-existante de ce prototype), le mode de caisse a
  // un vrai impact serveur (createOrder/createManualMovement en dépendent) :
  // il doit donc être écrit en base, pas seulement en mémoire locale.
  // Suivi des ventes par commercial : réglage de la boutique, écrit en base
  // (le serveur attribue d'office les ventes d'un vendeur commercial).
  const updateSuiviCommercial = async (actif: boolean): Promise<boolean> => {
    try {
      const business = await businessApi.updateBusinessSettings({ suiviCommercialActif: actif });
      updateSettings({ suiviCommercialActif: business.suiviCommercialActif });
      setCurrentBusiness((prev) => (prev ? { ...prev, suiviCommercialActif: business.suiviCommercialActif } : prev));
      showToast(
        business.suiviCommercialActif
          ? 'Suivi par commercial activé : choisis qui a vendu à chaque vente.'
          : 'Suivi par commercial désactivé. Les attributions passées sont gardées.',
        'success'
      );
      return true;
    } catch (error) {
      showToast(apiErrorMessage(error), 'error');
      return false;
    }
  };

  const updateCashRegisterMode = async (mode: 'LIBRE' | 'STRICT'): Promise<boolean> => {
    try {
      const business = await businessApi.updateBusinessSettings({ cashRegisterMode: mode });
      updateSettings({ cashRegisterMode: business.cashRegisterMode });
      showToast(
        business.cashRegisterMode === 'LIBRE'
          ? 'Caisse libre : plus besoin d’ouvrir/fermer, tu encaisses directement.'
          : 'Caisse stricte : ouverture/fermeture requises avant tout encaissement.',
        'success'
      );
      return true;
    } catch (error) {
      showToast(apiErrorMessage(error), 'error');
      return false;
    }
  };

  /**
   * Porte d'entrée unique pour ouvrir "Nouvelle vente" (TopBar, BottomNav,
   * tableau de bord) — bloque et redirige vers l'Abonnement si le compte est
   * en lecture seule, au lieu de laisser la modale s'ouvrir sans effet réel.
   */
  const isWriteLocked = settings.planStatus === 'EXPIRED';

  const gateWrite = (action: () => void) => {
    if (isWriteLocked) {
      showToast("Abonnement expiré : réactive ton compte pour continuer à enregistrer des données.", 'warning');
      setActiveTab('more');
      setActiveMoreSubTab('subscription');
      return;
    }
    action();
  };

  // Quota mensuel de commandes (Solo et essai : 900). Vérifié ici, AVANT la
  // vente : une commande est enregistrée sur l'appareil puis envoyée, un refus
  // du serveur après coup ferait perdre une vente déjà faite au comptoir.
  const attemptNewSale = () =>
    gateWrite(() => {
      const max =
        settings.planStatus === 'BUSINESS' ? PLANS.BUSINESS.maxCommandesMois : PLANS.SOLO.maxCommandesMois;
      if (max > 0) {
        const now = new Date();
        const debutDuMois = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
        const ceMois = salesRef.current.filter((s) => new Date(s.createdAt).getTime() >= debutDuMois).length;
        if (ceMois >= max) {
          showToast(QUOTA_MESSAGES.ORDER_LIMIT_REACHED(max), 'warning');
          setActiveTab('more');
          setActiveMoreSubTab('subscription');
          return;
        }
      }
      setIsNewSaleOpen(true);
    });

  /**
   * Recharge produits/clients/commandes/caisse depuis le vrai backend et
   * remplace l'état local correspondant (étape 13). Appelée au bootstrap de
   * session puis après chaque action qui mute des données côté serveur — le
   * plus simple à raisonner correctement vu l'échelle d'une boutique, quitte à
   * multiplier les allers-retours réseau par rapport à une mise à jour locale
   * optimiste.
   */
  /** Vrai si tout a été relu ; faux si le réseau ou le serveur a fait défaut. */
  const loadRealData = async (userName: string): Promise<boolean> => {
    lastRealLoadAt.current = Date.now();
    try {
      // Toutes ces requêtes sont indépendantes les unes des autres (seul le
      // calcul des soldes clients, vague 2 ci-dessous, dépend de la liste des
      // clients) : on les lance donc en une seule vague parallèle plutôt qu'en
      // 8+ appels séquentiels, ce qui divisait par un facteur important le
      // temps de rechargement déclenché après chaque action (créer un produit,
      // un client, valider une commande...). Les routes réservées
      // OWNER/ACCOUNTANT (403 FORBIDDEN_ROLE pour un SELLER, spec §0 règle 7)
      // gardent leur repli existant via `.catch()`.
      const [
        apiProducts,
        apiCustomers,
        apiOrders,
        currentRegister,
        apiMovements,
        productCategories,
        registersResult,
        categories,
        apiExpenses,
        apiReceptions,
        apiCounts,
        apiStockMovements,
        apiUsers,
      ] = await Promise.all([
        productsApi.listProducts(),
        customersApi.listCustomers(),
        ordersApi.listOrders(),
        cashApi.getCurrentRegister(),
        cashApi.listMovements(),
        productsApi.listProductCategories().catch(() => []),
        cashApi.listHistory().catch(() => null),
        expensesApi.listCategories('DEPENSE'),
        expensesApi.listExpenses().catch(() => []),
        stockApi.listReceptions().catch(() => []),
        stockApi.listCounts().catch(() => []),
        stockApi.listMovements(),
        // Noms de l'équipe : qui a ouvert et fermé la caisse.
        usersApi.listEmployees().catch(() => [] as usersApi.ApiEmployee[]),
      ]);

      const userNameById = new Map(apiUsers.map((u) => [u.id, u.nom]));
      const toCashSession = (r: cashApi.ApiCashRegister) =>
        cashApi.toFrontendCashSession(r, {
          openedBy: userNameById.get(r.ouverteParId),
          closedBy: r.fermeeParId ? userNameById.get(r.fermeeParId) : undefined,
        });

      // Relue ICI, et non avant les appels réseau : le commerçant a pu vendre
      // pendant qu'ils étaient en vol (voir mergePending).
      const pendingLocalIds = new Set(
        pendingForBusiness(await listPending(), currentBusinessIdRef.current).map((m) => m.localId)
      );

      const productCategoryName = (id: string | null) =>
        productCategories.find((c) => c.id === id)?.nom ?? NO_CATEGORY_LABEL;
      const serverProducts = apiProducts.map((p) =>
        productsApi.toFrontendProduct(p, productCategoryName(p.categoryId))
      );
      setProducts((prev) => mergePending(serverProducts, prev, pendingLocalIds));

      // Soldes clients : GET /customers les porte directement. Sur un serveur
      // plus ancien (champ absent), repli sur un appel par client.
      // Un solde qu'on n'a pas pu lire vaut `null`, JAMAIS 0 : autrefois
      // `.catch(() => 0)` effaçait en silence toutes les dettes de l'accueil,
      // de « Qui me doit » et de la caisse au moindre échec de ces appels.
      const balances: (number | null)[] = await Promise.all(
        apiCustomers.map((c) =>
          typeof c.solde === 'number'
            ? c.solde
            : customersApi.fetchCustomerBalance(c.id).catch(() => null)
        )
      );
      const serverCustomers = apiCustomers.map((c, i) =>
        customersApi.toFrontendCustomer(c, balances[i] ?? 0)
      );
      setCustomers((prev) =>
        mergePending(reconcileCustomerBalances(serverCustomers, balances, prev), prev, pendingLocalIds)
      );
      const unreadCount = balances.filter((b) => b === null).length;
      if (unreadCount > 0) {
        showToast(
          `Dette de ${unreadCount} client${unreadCount > 1 ? 's' : ''} non actualisée : dernier montant connu affiché.`,
          'warning'
        );
      }

      const serverSales = apiOrders.map((o) => {
        const customer = apiCustomers.find((c) => c.id === o.customerId);
        return ordersApi.toFrontendSale(o, {
          customerName: customer?.nom,
          customerPhone: customer?.telephone ?? undefined,
          sellerName: userName,
        });
      });
      setSales((prev) => mergePending(serverSales, prev, pendingLocalIds));

      setCashMovements(apiMovements.map((m) => cashApi.toFrontendCashMovement(m, userName)));

      // /cash/history est réservé OWNER/ACCOUNTANT (FORBIDDEN_ROLE pour un
      // SELLER) — on retombe sur la seule caisse courante dans ce cas.
      const registers = registersResult ?? (currentRegister ? [currentRegister] : []);
      setCashSessions(registers.map(toCashSession));

      // Catégories accessibles à tous les rôles (non sensibles en elles-mêmes) —
      // sert à afficher un nom de catégorie lisible sur chaque dépense.
      const categoryName = (id: string) => categories.find((c) => c.id === id)?.nom ?? 'Autre';
      const serverExpenses = apiExpenses.map((e) =>
        expensesApi.toFrontendExpense(e, categoryName(e.categoryId))
      );
      setExpenses((prev) => mergePending(serverExpenses, prev, pendingLocalIds));

      setStockReceptions(apiReceptions.map((r) => stockApi.toFrontendStockReception(r, userName)));
      setStockCounts(apiCounts.map((c) => stockApi.toFrontendStockCount(c, userName)));

      const productName = (id: string) => apiProducts.find((p) => p.id === id)?.nom;
      const frontendStockMovements = apiStockMovements.map((m) =>
        stockApi.toFrontendStockMovement(m, {
          productName: productName(m.productId),
          userName,
          orders: apiOrders,
          receptions: apiReceptions,
        })
      );
      setStockMovements(frontendStockMovements);

      // Chargement reussi = instantane a jour. C'est ce qui permet d'ouvrir
      // l'app en mode avion et d'y retrouver son catalogue, ses clients et
      // ses commandes recentes (point 2) au lieu d'une page vide.
      // L'instantané ne garde QUE la version serveur : ce qui est encore dans
      // la file d'attente y est déjà, avec tout ce qu'il faut pour être renvoyé.
      // L'y dupliquer ferait réapparaître une commande déjà partie.
      void saveSnapshot({
        products: serverProducts,
        customers: serverCustomers,
        sales: serverSales,
        expenses: serverExpenses,
        cashSessions: registers.map(toCashSession),
        cashMovements: apiMovements.map((m) => cashApi.toFrontendCashMovement(m, userName)),
        stockMovements: frontendStockMovements,
        stockReceptions: apiReceptions.map((r) => stockApi.toFrontendStockReception(r, userName)),
        stockCounts: apiCounts.map((c) => stockApi.toFrontendStockCount(c, userName)),
        productCategories,
        session: null,
      });
      setDataVersion((v) => v + 1);
      return true;
    } catch (error) {
      // Hors ligne, l'echec est attendu : l'instantane local prend le relais,
      // aucun message d'erreur technique ne doit s'afficher (point 2).
      if (isNetworkFailure(error)) return false;
      showToast(apiErrorMessage(error), 'error');
      return false;
    } finally {
      // Le premier chargement est passe : les ecrans peuvent arreter d'afficher
      // leurs squelettes, meme si le reseau a echoue (l'instantane local a
      // alors pris le relais).
      setHasLoadedOnce(true);
    }
  };

  // ═════════════════════════════════════════════════════════════════════════
  // MOTEUR D'ENVOI DIFFERE
  //
  // Une seule mecanique sert les deux exigences : l'ecran repond en moins de
  // 100 ms (point 1) et l'app marche sans reseau (point 2). Dans les deux cas
  // l'interface agit d'abord, la requete part ensuite, et si elle ne passe pas
  // elle attend dans la file jusqu'a ce qu'elle passe.
  // ═════════════════════════════════════════════════════════════════════════

  const idMap = useRef<Record<string, string>>({});

  // Catalogue courant, lisible depuis la file d'envoi sans dependre de la
  // fermeture capturee au rendu : c'est la seule source complete d'un produit
  // qu'il faut recreer parce que le serveur ne le connait pas.
  const productsRef = useRef(products);
  productsRef.current = products;
  const customersRef = useRef(customers);
  customersRef.current = customers;
  const salesRef = useRef(sales);
  salesRef.current = sales;

  const remapId = (id: string): string => idMap.current[id] ?? id;

  const isNetworkUp = () => typeof navigator === 'undefined' || navigator.onLine;

  // Écritures produit envoyées en direct (en ligne), une à la fois.
  const productWriteChain = useRef<Promise<void>>(Promise.resolve());

  /**
   * Un identifiant que le serveur ne connaîtra jamais : ni un vrai id serveur
   * (cuid), ni un id local dont la création attend encore dans la file. C'est
   * ce qui partait dans une commande quand la création d'un produit ou d'un
   * client avait été refusée (quota, droits) : le serveur répondait
   * « Données invalides » et la commande bloquait toute la file derrière elle.
   */
  const isUnknownToServer = (id: string): boolean => {
    if (isServerId(remapId(id))) return false;
    return !pendingMutations.some((m) => m.localId === id);
  };

  const rememberId = async (localId: string, serverId: string) => {
    if (localId === serverId) return;
    idMap.current = { ...idMap.current, [localId]: serverId };
    await saveIdMap(idMap.current);
  };

  // Boutique ouverte, lisible depuis la file sans dépendre du rendu en cours.
  const currentBusinessIdRef = useRef<string | null>(null);
  if (currentBusiness?.id) currentBusinessIdRef.current = currentBusiness.id;

  /** La file de CETTE boutique : celle d'une autre boutique attend son tour, intacte. */
  const refreshPending = async (): Promise<PendingMutation[]> => {
    const rows = pendingForBusiness(await listPending(), currentBusinessIdRef.current);
    setPendingMutations(rows);
    return rows;
  };

  /**
   * Ecriture refusee par le serveur : l'element reste a l'ecran, entier, mais
   * signale comme non transmis. Rien n'est efface — le commercant doit pouvoir
   * relire ce qu'il a saisi et decider.
   */
  const markMutationFailed = (mutation: PendingMutation) => {
    const flag = <T extends { id: string; syncStatus?: string }>(rows: T[]): T[] =>
      rows.map((row) => (row.id === mutation.localId ? { ...row, syncStatus: 'SYNC_ERROR' } : row));

    switch (mutation.kind) {
      case 'ORDER_CREATE':
        setSales((prev) => flag(prev) as typeof prev);
        break;
      case 'PRODUCT_CREATE':
      case 'PRODUCT_UPDATE':
        setProducts((prev) => flag(prev) as typeof prev);
        break;
      case 'CUSTOMER_CREATE':
        setCustomers((prev) => flag(prev) as typeof prev);
        break;
      case 'EXPENSE_CREATE':
        setExpenses((prev) => flag(prev) as typeof prev);
        break;
    }
  };

  /**
   * Envoie UNE ecriture et reconcilie l'ecran avec la reponse du serveur
   * (vrai numero de commande, vrai identifiant produit...). Jette si le
   * serveur refuse ou si le reseau est coupe : l'appelant decide alors.
   */
  /**
   * La création de ce produit ou de ce client attend encore dans la file (son
   * horodatage peut être postérieur à la commande : horloge du téléphone) :
   * on l'envoie tout de suite, avant la commande qui en dépend.
   */
  const sendPendingCreate = async (kind: 'PRODUCT_CREATE' | 'CUSTOMER_CREATE', localId: string) => {
    const pending = (await listPending()).find((r) => r.kind === kind && r.localId === localId);
    if (!pending) return false;
    await sendMutation(pending);
    await dequeue(pending.id);
    return true;
  };

  /**
   * Identifiant serveur d'un produit vendu dans une commande en attente.
   *
   * Sa création a pu aboutir sans que la réponse revienne (504 pendant le
   * réveil de la base), ou avoir été sortie de la file : la commande partait
   * alors avec l'id local et le serveur la refusait à chaque essai. On
   * retrouve le produit sur le serveur par son nom, sinon on le recrée à partir
   * de ce que l'appareil en sait encore (fiche produit, ou ligne de la vente).
   */
  const resolveOrderProductId = async (
    localId: string,
    line?: { name?: string; unitPrice?: number; costPrice?: number }
  ): Promise<string> => {
    if (isServerId(remapId(localId))) return remapId(localId);
    if ((await sendPendingCreate('PRODUCT_CREATE', localId)) && isServerId(remapId(localId))) {
      return remapId(localId);
    }

    const local = productsRef.current.find((p) => p.id === localId);
    const nom = local?.name ?? line?.name;
    if (!nom) return localId; // plus rien pour le retrouver : le serveur dira pourquoi

    const existing = findProductByName(await productsApi.listProducts(), nom);
    const serverId =
      existing?.id ??
      (
        await productsApi.createProduct(
          local
            ? productsApi.toCreateProductInput(local)
            : {
                nom,
                type: 'PRODUIT',
                prixVente: Math.max(0, Math.round(line?.unitPrice ?? 0)),
                prixAchat: Math.max(0, Math.round(line?.costPrice ?? 0)),
                stock: 0,
                seuilAlerte: 0,
                unite: 'pièce',
              }
        )
      ).id;
    await rememberId(localId, serverId);
    return serverId;
  };

  /** Même rattrapage pour le client d'une commande en attente. */
  const resolveOrderCustomerId = async (
    localId: string,
    meta?: { customerName?: string; customerPhone?: string }
  ): Promise<string> => {
    if (isServerId(remapId(localId))) return remapId(localId);
    if ((await sendPendingCreate('CUSTOMER_CREATE', localId)) && isServerId(remapId(localId))) {
      return remapId(localId);
    }

    const local = customersRef.current.find((c) => c.id === localId);
    const nom = local?.name ?? meta?.customerName;
    if (!nom) return localId;
    const telephone = local?.phone || meta?.customerPhone || undefined;

    const existing = findCustomerByNameAndPhone(await customersApi.listCustomers(), nom, telephone);
    const serverId = existing?.id ?? (await customersApi.createCustomer({ nom, telephone })).id;
    await rememberId(localId, serverId);
    return serverId;
  };

  const sendMutation = async (m: PendingMutation): Promise<void> => {
    switch (m.kind) {
      case 'ORDER_CREATE': {
        // Les commandes empilées avant ce correctif n'ont pas meta.items : la
        // vente affichée à l'écran porte les mêmes lignes.
        const lines: { productId: string; name?: string; unitPrice?: number; costPrice?: number }[] =
          m.meta?.items ?? salesRef.current.find((s) => s.clientUuid === m.id)?.items ?? [];
        const items: { productId: string; qte: number }[] = [];
        for (const it of m.payload.items as { productId: string; qte: number }[]) {
          const line = lines.find((l) => l.productId === it.productId);
          items.push({ ...it, productId: await resolveOrderProductId(it.productId, line) });
        }
        const input: ordersApi.CreateOrderInput = {
          ...m.payload,
          customerId: await resolveOrderCustomerId(m.payload.customerId, m.meta),
          items,
        };
        const order = await ordersApi.createOrder(input);
        const sale = ordersApi.toFrontendSale(order, {
          customerName: m.meta?.customerName,
          customerPhone: m.meta?.customerPhone,
          sellerName: m.meta?.sellerName ?? 'Vendeur',
        });
        setSales((prev) => prev.map((s) => (s.clientUuid === m.id ? sale : s)));
        await rememberId(m.localId, order.id);
        break;
      }

      case 'DEBT_PAYMENT': {
        // Le serveur a le dernier mot : il répartit lui-même le montant sur les
        // commandes impayées, et le rechargement qui suit la file remplace la
        // dette provisoire affichée par la sienne.
        try {
          await paymentsApi.collectCustomerDebt(
            remapId(m.payload.customerId),
            m.payload.montant,
            m.payload.methode,
            m.id
          );
        } catch (error) {
          // Refus définitif (la dette a été soldée entre-temps depuis un autre
          // appareil) : rejouer n'y changera rien. Le versement sort de la
          // file, le commerçant est prévenu, et la relecture du serveur qui
          // suit remet la vraie dette à l'écran.
          if (!(error instanceof ApiError) || error.code !== 'PAYMENT_EXCEEDS_REMAINING') throw error;
          showToast(`${m.label} non enregistré. ${error.message}`, 'warning');
        }
        break;
      }

      case 'PRODUCT_CREATE': {
        // La categorie se resout au moment de l'envoi : hors ligne, on ne peut
        // ni lister ni creer une categorie cote serveur.
        const categoryName: string | undefined = m.payload.categoryName;
        const categoryId = categoryName
          ? await productsApi.resolveProductCategoryId(categoryName)
          : undefined;
        // Un essai précédent a pu créer le produit sans que la réponse revienne :
        // on reprend cet exemplaire plutôt que d'en créer un second.
        const alreadyCreated =
          m.attempts > 0 || m.meta?.maybeSent
            ? findProductByName(await productsApi.listProducts(), m.payload.input.nom)
            : undefined;
        const created =
          alreadyCreated ??
          (await productsApi.createProduct({
            ...m.payload.input,
            ...(categoryId ? { categoryId } : {}),
          }));

        // Une photo qui ne part pas ne doit jamais faire perdre le produit
        // (point 5) : on enregistre le produit, on signale la photo.
        let refs: productsApi.ProductPhotoRef[] = [];
        const photos: string[] = m.payload.photos ?? [];
        if (photos.length > 0) {
          try {
            refs = await productsApi.syncProductPhotos(created.id, photos, []);
          } catch {
            showToast("Produit enregistré, mais la photo n'a pas pu être envoyée.", 'warning');
          }
        }

        // Le code-barres saisi ou scanné à la création part après le produit,
        // qui doit exister pour le recevoir. Comme pour la photo, un code
        // refusé (déjà pris par un autre article) ne fait pas perdre le produit.
        let codes = created.codes ?? [];
        try {
          codes = await productsApi.syncProductCodes(created.id, codes, m.payload.codes ?? {});
        } catch (error) {
          showToast(`Produit enregistré, mais son code-barres n'a pas été gardé : ${apiErrorMessage(error)}`, 'warning');
        }

        setProducts((prev) =>
          prev.map((p) =>
            p.id === m.localId
              ? {
                  ...p,
                  ...productsApi.codeFieldsFromApi(created.id, codes),
                  id: created.id,
                  syncStatus: 'SYNCED',
                  ...(refs.length > 0
                    ? { photoRefs: refs, photos: refs.map((r) => r.url), photo: refs[0]?.url }
                    : {}),
                }
              : p
          )
        );
        await rememberId(m.localId, created.id);
        break;
      }

      case 'PRODUCT_UPDATE': {
        const localProductId: string = m.payload.id;
        const categoryName: string | undefined = m.payload.categoryName;
        const categoryId = categoryName
          ? await productsApi.resolveProductCategoryId(categoryName)
          : undefined;

        // La modification part AVANT les photos : il faut d'abord savoir si le
        // produit existe cote serveur. Sa creation hors ligne a pu ne jamais
        // passer (session expiree, refus...) ; le PATCH repondait alors
        // PRODUCT_NOT_FOUND en boucle et, comme une modification est rejouable,
        // il bloquait TOUTE la file derriere lui — y compris les creations des
        // autres produits saisis hors ligne. C'est ce qui figeait la reprise.
        let productId = remapId(localProductId);
        let updated: Awaited<ReturnType<typeof productsApi.updateProduct>>;
        try {
          updated = await productsApi.updateProduct(productId, {
            ...m.payload.input,
            ...(categoryId ? { categoryId } : {}),
          });
        } catch (error) {
          if (!isMissingResource(error)) throw error;

          const local = productsRef.current.find(
            (p) => p.id === productId || p.id === localProductId
          );
          if (!local) {
            // Ni sur le serveur, ni dans le catalogue local : il n'y a plus
            // rien a envoyer. On laisse cette ligne sortir de la file au lieu
            // de bloquer indefiniment tout ce qui attend derriere elle.
            return;
          }

          // Le serveur vient de confirmer que ce produit n'existe pas : le
          // creer a partir de la version locale ne peut pas faire de doublon,
          // et c'est la seule facon de ne pas perdre ce qui a ete saisi.
          updated = await productsApi.createProduct(
            productsApi.toCreateProductInput({ ...local, categoryId })
          );
          productId = updated.id;
          await rememberId(localProductId, updated.id);
        }

        // Codes ajoutés ou retirés (champ code-barres, « Ajouter un code »,
        // transfert d'un article à l'autre). Un refus remonte comme celui du
        // PATCH : l'écran reprend alors les codes d'avant.
        const codes = m.payload.codes
          ? await productsApi.syncProductCodes(productId, updated.codes ?? [], m.payload.codes)
          : null;

        let refs: productsApi.ProductPhotoRef[] | null = null;
        if (m.payload.photos !== undefined) {
          try {
            refs = await productsApi.syncProductPhotos(
              productId,
              m.payload.photos ?? [],
              m.payload.currentPhotoRefs ?? []
            );
          } catch {
            showToast("Les photos n'ont pas pu être mises à jour.", 'warning');
          }
        }

        setProducts((prev) =>
          prev.map((p) =>
            p.id === productId || p.id === m.payload.id
              ? {
                  ...p,
                  id: updated.id,
                  name: updated.nom,
                  salePrice: updated.prixVente,
                  purchasePrice: updated.prixAchat ?? p.purchasePrice,
                  stock: updated.stock,
                  alertThreshold: updated.seuilAlerte,
                  unit: updated.unite,
                  isService: updated.type === 'SERVICE',
                  ...(codes ? productsApi.codeFieldsFromApi(updated.id, codes) : {}),
                  syncStatus: 'SYNCED',
                  ...(refs
                    ? { photoRefs: refs, photos: refs.map((r) => r.url), photo: refs[0]?.url }
                    : {}),
                }
              : p
          )
        );
        break;
      }

      case 'CUSTOMER_CREATE': {
        const alreadyCreated =
          m.attempts > 0 || m.meta?.maybeSent
            ? findCustomerByNameAndPhone(
                await customersApi.listCustomers(),
                m.payload.nom,
                m.payload.telephone
              )
            : undefined;
        const created = alreadyCreated ?? (await customersApi.createCustomer(m.payload));
        setCustomers((prev) =>
          prev.map((c) =>
            c.id === m.localId ? { ...c, id: created.id, syncStatus: 'SYNCED' } : c
          )
        );
        await rememberId(m.localId, created.id);
        break;
      }

      case 'EXPENSE_CREATE': {
        const categoryId = await expensesApi.resolveExpenseCategoryId(m.payload.categoryName);
        const created = await expensesApi.createExpense({
          clientUuid: m.id,
          montant: m.payload.montant,
          categoryId,
          note: m.payload.note,
          methode: m.payload.methode,
          date: m.payload.date,
        });
        setExpenses((prev) =>
          prev.map((e) =>
            e.id === m.localId
              ? expensesApi.toFrontendExpense(created, m.payload.categoryName)
              : e
          )
        );
        await rememberId(m.localId, created.id);
        break;
      }
    }
  };

  /**
   * Rejoue la file, du plus ancien au plus recent (l'ordre compte : un produit
   * cree hors ligne doit exister avant la commande qui le vend). S'arrete a la
   * premiere panne reseau — inutile d'insister, rien ne passera.
   */
  const replayQueue = async (opts: { silent?: boolean; force?: boolean } = {}): Promise<void> => {
    if (replayRunning.current) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    // Une ecriture refusee par le serveur (stock insuffisant, caisse fermee...)
    // ne se debloquera pas toute seule : on cesse de la rejouer en boucle et on
    // attend que le commercant clique "Reessayer". Sinon elle bloquerait aussi
    // toutes les ecritures suivantes a chaque tentative.
    if (blockedId.current && !opts.force) return;

    const rows = await refreshPending();
    if (rows.length === 0) return;

    replayRunning.current = true;
    setIsSyncing(true);
    let sent = 0;
    let failed = false;

    try {
      for (const mutation of rows) {
        // Une commande a pu envoyer d'avance la création dont elle dépend
        // (voir sendPendingCreate) : ne pas la renvoyer une seconde fois.
        if (mutation.kind === 'PRODUCT_CREATE' || mutation.kind === 'CUSTOMER_CREATE') {
          const stillQueued = (await listPending()).some((r) => r.id === mutation.id);
          if (!stillQueued) continue;
        }
        try {
          await sendMutation(mutation);
          await dequeue(mutation.id);
          sent += 1;
        } catch (error) {
          // Commande d'avant l'étiquetage par boutique, que cette boutique ne
          // peut pas recevoir : on la met de côté au lieu de bloquer la file.
          if (!mutation.businessId && belongsToAnotherShop(mutation.kind, error)) {
            await enqueue({ ...mutation, parked: true, lastError: apiErrorMessage(error) });
            setSales((prev) => prev.filter((s) => s.id !== mutation.localId));
            showToast(
              'Une ancienne commande en attente venait d’une autre boutique : elle a été mise de côté.',
              'warning'
            );
            continue;
          }
          const updated = await markAttempt(mutation.id, apiErrorMessage(error));
          // La regle elle-meme vit dans offline/replayPolicy.ts : garder,
          // bloquer ou jeter est la decision la plus lourde de consequences de
          // l'app (perte, doublon, ou file figee), elle doit rester verifiable.
          const { decision, canRetry } = decideAfterFailure(
            mutation.kind,
            error,
            updated?.attempts ?? 1
          );

          if (decision.action === 'RETRY_LATER') {
            // Reseau coupe : on garde tout, on retentera plus tard, avec un
            // delai croissant. Aucun message d'erreur technique a l'ecran.
            scheduleReplay(retryDelayMs(updated?.attempts ?? 1));
            break;
          }

          // Le serveur a repondu : ce n'est pas un probleme de reseau, insister
          // n'y changera rien. On marque l'element concerne comme en erreur
          // (il reste visible et complet a l'ecran, rien n'est perdu) et on
          // laisse la main au commercant.
          markMutationFailed(mutation);
          failed = true;

          if (decision.action === 'KEEP_AND_BLOCK') {
            blockedId.current = mutation.id;
          } else {
            // Ni produit ni client ne portent de garde-fou anti-doublon en
            // base : la creation a peut-etre abouti cote serveur. La rejouer
            // risquerait un doublon, on sort donc la ligne de la file.
            await dequeue(mutation.id);
          }

          setPendingFailure({
            message: `${mutation.label} : ${apiErrorMessage(error)}`,
            canRetry,
          });
          break;
        }
      }
    } finally {
      replayRunning.current = false;
      setIsSyncing(false);
      const remaining = await refreshPending();
      if (sent > 0) {
        // Seulement si rien n'a échoué derrière : effacer ici le refus qui
        // vient d'arrêter la reprise le cachait au commerçant, qui ne voyait
        // plus que l'erreur de la commande suivante, sans sa cause.
        if (!failed) setPendingFailure(null);
        if (!opts.silent) {
          setLastSyncedCount(sent);
          setTimeout(() => setLastSyncedCount(null), 3000);
        }
      }
      if (remaining.length === 0 && sent > 0) {
        // Les totaux (caisse, dettes, stock) sont recalcules par le serveur :
        // on se realigne dessus une fois la file vide, jamais avant.
        await loadRealData(currentUser?.nom ?? settings.ownerName ?? 'Vendeur');
      }
    }
  };

  // Version courante de replayQueue, pour les écouteurs posés une seule fois.
  replayRef.current = replayQueue;

  /**
   * Retour sur l'app ou battement périodique : on vide d'abord la file (qui
   * recharge tout d'elle-même une fois vide), sinon on relit le serveur.
   * Jamais pendant qu'une écriture attend : la version serveur n'en tient pas
   * encore compte et écraserait la dette ou le stock déjà mis à jour à l'écran.
   */
  const resyncFromServer = async (opts: { force?: boolean } = {}): Promise<boolean> => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return false;
    if (replayRunning.current) return false;
    if (!opts.force && Date.now() - lastRealLoadAt.current < 15_000) return false;
    // Session relue à chaque recalage : réglages partagés de la boutique
    // (reçus, étiquettes...) et état de l'abonnement changés depuis un autre
    // appareil. Son échec n'empêche pas de relire les données.
    void authApi
      .fetchCurrentSession()
      .then((session) => {
        if (!session) return;
        setCurrentBusiness(session.business);
        updateSettings(computePlanStatus(session.business));
        return syncSharedSettings(session);
      })
      .catch(() => undefined);
    const rows = pendingForBusiness(await listPending(), currentBusinessIdRef.current);
    if (rows.length > 0) {
      await replayQueue({ silent: true });
      return false;
    }
    return loadRealData(currentUser?.nom ?? settings.ownerName ?? 'Vendeur');
  };
  resyncRef.current = resyncFromServer;

  // Bouton « Actualiser » : relit tout de suite le serveur, sans attendre le
  // prochain recalage automatique.
  const [isRefreshing, setIsRefreshing] = useState(false);
  const refreshNow = async () => {
    if (isRefreshing) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      showToast('Pas de connexion : impossible d’actualiser pour le moment.', 'warning');
      return;
    }
    setIsRefreshing(true);
    try {
      const pendingBefore = pendingForBusiness(await listPending(), currentBusinessIdRef.current).length;
      const loaded = await resyncFromServer({ force: true });
      if (loaded) showToast('Données à jour.', 'success');
      else if (pendingBefore > 0) showToast('Envoi de tes modifications en cours, puis mise à jour.', 'info');
    } finally {
      setIsRefreshing(false);
    }
  };

  const scheduleReplay = (delay: number) => {
    if (replayTimer.current) clearTimeout(replayTimer.current);
    replayTimer.current = setTimeout(() => {
      replayTimer.current = null;
      replayQueue();
    }, delay);
  };

  /**
   * Empile une ecriture puis tente de l'envoyer tout de suite. L'appelant a
   * DEJA mis l'ecran a jour : cette fonction ne renvoie rien et ne bloque rien.
   */
  const queueMutation = (mutation: Omit<PendingMutation, 'createdAt' | 'attempts'>) => {
    const full: PendingMutation = {
      ...mutation,
      businessId: currentBusinessIdRef.current ?? undefined,
      createdAt: new Date().toISOString(),
      attempts: 0,
    };
    setPendingMutations((prev) => [...prev, full]);
    // Volontairement sans await : le clic est deja repercute a l'ecran.
    void enqueue(full).then(() => replayQueue({ silent: true }));
  };

  const dismissPendingFailure = () => setPendingFailure(null);

  const isSalePending = (saleId: string): boolean =>
    pendingMutations.some((m) => m.kind === 'ORDER_CREATE' && m.localId === saleId);

  /**
   * Traduit le statut réel du backend (statut/trialEndsAt/subscriptionEndsAt,
   * calculés côté serveur dans locked/trialDaysLeft — voir GET /auth/me) vers
   * l'enum local ShopSettings.planStatus consommé par le reste de l'app
   * (bannières, paywall du tableau de bord, écran Abonnement).
   */
  const computePlanStatus = (business: authApi.ApiBusiness): { planStatus: ShopSettings['planStatus']; trialDaysLeft: number; subscriptionDaysLeft: number | null; quotaMaxProducts: number } => {
    // Jours restants d'un abonnement payé : même calcul que joursRestants côté
    // serveur (getSubscriptionOverview), pour que la barre latérale et la page
    // « Mon abonnement » ne se contredisent jamais d'un jour.
    const subscriptionDaysLeft = business.subscriptionEndsAt
      ? Math.max(0, Math.ceil((new Date(business.subscriptionEndsAt).getTime() - Date.now()) / 86_400_000))
      : null;

    if (business.locked) {
      return { planStatus: 'EXPIRED', trialDaysLeft: 0, subscriptionDaysLeft: null, quotaMaxProducts: PLANS.SOLO.maxProduits };
    }
    if (business.statut === 'ESSAI') {
      return { planStatus: 'TRIAL', trialDaysLeft: business.trialDaysLeft ?? 0, subscriptionDaysLeft: null, quotaMaxProducts: PLANS.SOLO.maxProduits };
    }
    if (business.planCode === 'BUSINESS') {
      return { planStatus: 'BUSINESS', trialDaysLeft: 0, subscriptionDaysLeft, quotaMaxProducts: PLANS.BUSINESS.maxProduits };
    }
    return { planStatus: 'SOLO', trialDaysLeft: 0, subscriptionDaysLeft, quotaMaxProducts: PLANS.SOLO.maxProduits };
  };

  const refreshPlanStatus = async () => {
    const session = await authApi.fetchCurrentSession();
    if (!session) return;
    setCurrentBusiness(session.business);
    updateSettings(computePlanStatus(session.business));
  };

  const bootstrapSession = async (session: authApi.MeResponse) => {
    setCurrentUser(session.user);
    setCurrentBusiness(session.business);
    currentBusinessIdRef.current = session.business.id;
    const { planStatus, trialDaysLeft, subscriptionDaysLeft, quotaMaxProducts } = computePlanStatus(session.business);

    // Les réglages de boutique (téléphone, message du reçu, logo…) sont gardés
    // sur l'appareil, pas en base. Sans ce rattachement, se connecter à une
    // autre boutique sur le même téléphone reprenait ceux de la précédente :
    // un reçu « Allo » finissait par « À bientôt chez Étoile d'Afrique ».
    setSettings((prev) => {
      const sameShop = prev.businessId
        ? prev.businessId === session.business.id
        : (prev.shopName || '').trim() === session.business.nom.trim();
      const next: ShopSettings = { ...prev };
      if (!sameShop) {
        for (const key of SHOP_PROFILE_KEYS) {
          (next as unknown as Record<string, unknown>)[key] = initialSettings[key];
        }
      }
      next.businessId = session.business.id;
      // Nouvelle boutique : le téléphone du reçu part du numéro du gérant, mais
      // comme vrai réglage visible et modifiable dans les Paramètres — jamais
      // comme repli silencieux (un vendeur y aurait mis son propre numéro).
      if (!next.telephone && session.user.role === 'OWNER') next.telephone = session.user.telephone;
      return next;
    });

    // setSettings et non updateSettings : ces valeurs VIENNENT du serveur, les
    // noter « à envoyer » renverrait au serveur ce qu'il vient de dire.
    setSettings((prev) => ({
      ...prev,
      role: session.user.role,
      // Relus à chaque connexion : un droit coché par le patron ce matin
      // s'applique dès que l'employé rouvre l'app.
      permissions: session.user.permissions ?? [],
      ownerName: session.user.nom,
      ownerPhone: session.user.telephone,
      shopName: session.business.nom,
      shopCode: session.business.id.slice(0, 5).toUpperCase(),
      city: session.business.ville || '',
      planStatus,
      trialDaysLeft,
      trialDays: session.business.dureeEssaiJours ?? TRIAL_DAYS,
      subscriptionDaysLeft,
      quotaMaxProducts,
      cashRegisterMode: session.business.cashRegisterMode ?? 'LIBRE',
      suiviCommercialActif: session.business.suiviCommercialActif ?? false,
    }));
    setAuthStatus('authenticated');
    authStatusRef.current = 'authenticated';
    markSessionStarted(session.user.telephone);
    // Notifications : réabonne ce téléphone s'il les a déjà autorisées (voir
    // setupAutoPush). Avant le chargement, pour qu'un échec de celui-ci ne
    // l'empêche pas.
    setupAutoPush();
    await loadRealData(session.user.nom);
    // Après le chargement : l'état des réglages a eu le temps d'être rendu, et
    // c'est lui qu'un propriétaire envoie si la boutique n'a rien en base.
    await syncSharedSettings(session, { force: true });

    // Reprise de la file au demarrage. Sans ca, ce qui avait ete saisi hors
    // ligne ne repartait QUE si la connexion revenait pendant que l'app etait
    // ouverte (evenement `online`) : un commercant qui saisit ses produits en
    // mode avion, ferme l'app, puis la rouvre une fois le reseau revenu ne
    // declenchait aucun envoi — la file restait pleine indefiniment.
    // Volontairement ici, et pas au montage : tant que la session n'est pas
    // confirmee, le serveur repondrait AUTH_SESSION_EXPIRED, ce que la file
    // interprete comme un refus (voir replayQueue).
    void replayRef.current?.();
  };

  useEffect(() => {
    // 1. On repeuple l'ecran depuis l'instantane local AVANT tout appel reseau.
    //    Hors ligne c'est la seule source ; en ligne, ca evite l'ecran vide le
    //    temps que le serveur reponde (Neon peut demarrer a froid).
    void loadIdMap().then((map) => {
      idMap.current = map;
    });
    // La file est relue AVANT l'instantane, et l'instantane est fusionne avec
    // elle : l'instantane ne contient que la version serveur, donc l'appliquer
    // tel quel effacait de l'ecran tout ce qui avait ete saisi hors ligne lors
    // d'une session precedente (un produit cree en mode avion disparaissait au
    // redemarrage de l'app, alors que son envoi attendait toujours en file).
    void (async () => {
      const pendingRows = await refreshPending();
      const pendingLocalIds = new Set(pendingRows.map((m) => m.localId));
      const snapshot = await loadSnapshot();
      if (!snapshot) return;
      if (snapshot.products?.length)
        setProducts((prev) => mergePending(snapshot.products, prev, pendingLocalIds));
      if (snapshot.customers?.length)
        setCustomers((prev) => mergePending(snapshot.customers, prev, pendingLocalIds));
      if (snapshot.sales?.length)
        setSales((prev) => mergePending(snapshot.sales, prev, pendingLocalIds));
      if (snapshot.expenses?.length)
        setExpenses((prev) => mergePending(snapshot.expenses, prev, pendingLocalIds));
      if (snapshot.cashSessions?.length) setCashSessions(snapshot.cashSessions);
      if (snapshot.cashMovements?.length) setCashMovements(snapshot.cashMovements);
      if (snapshot.stockMovements?.length) setStockMovements(snapshot.stockMovements);
      if (snapshot.stockReceptions?.length) setStockReceptions(snapshot.stockReceptions);
      if (snapshot.stockCounts?.length) setStockCounts(snapshot.stockCounts);
    })();

    // 2. Session reelle. Hors ligne, /auth/me echoue : on ne renvoie surtout
    //    pas le commercant sur l'ecran de connexion (il n'a aucun moyen de s'y
    //    connecter sans reseau) — on le laisse travailler sur ses donnees
    //    locales, la session sera reverifiee au retour du reseau.
    authApi
      .fetchCurrentSession()
      .then((session) => {
        if (session) {
          bootstrapSession(session);
          return;
        }
        markSessionEnded();
        setAuthStatus('anonymous');
      })
      .catch((error) => {
        if (isNetworkFailure(error) && hasSessionHint()) {
          setAuthStatus('authenticated');
          setUiState('OFFLINE');
          return;
        }
        markSessionEnded();
        setAuthStatus('anonymous');
      });

    // 3. Reveil de la base : Neon met une base inactive en veille, et le
    //    premier appel apres la sieste paie plusieurs secondes de demarrage.
    //    Le faire ici, pendant que le commercant regarde son accueil, evite
    //    que ce soit sa premiere commande qui le paie.
    void fetch('/api/v1/categories?type=PRODUIT', { credentials: 'include' }).catch(() => {
      // Simple reveil : son echec n'a aucune consequence.
    });

    // Exécuté une seule fois au montage — vérifie la session cookie existante.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const registerBusinessAccount = async (input: authApi.RegisterInput) => {
    try {
      const result = await authApi.registerBusiness(input);
      // L'écran de bienvenue s'intercale avant le tableau de bord : il annonce
      // le départ de l'essai et montre ce que coûteront Solo et Business, une
      // seule fois, au seul moment où l'information ne dérange personne.
      setJustRegisteredShop(result.business.nom);
      // Avant l'ouverture de session : le tableau de bord s'affiche d'emblée
      // avec les mots du métier choisi (produit, prestation ou les deux).
      updateSettings({ activityType: input.typeActivite });
      setActiveTab('home');
      setActiveMoreSubTab(null);
      await bootstrapSession({ user: result.user, business: result.business });
      showToast('Boutique créée avec succès ! Bienvenue sur MoroCash.', 'success');
      return { success: true };
    } catch (error) {
      return { success: false, message: apiErrorMessage(error) };
    }
  };

  const loginUser = async (input: authApi.LoginInput) => {
    try {
      const result = await authApi.login(input);
      if (result.requiresBusinessSelection) {
        return { success: false, requiresBusinessSelection: true, businesses: result.businesses };
      }
      const session = await authApi.fetchCurrentSession();
      if (!session) {
        return { success: false, message: 'Connexion impossible, réessaie.' };
      }
      await bootstrapSession(session);
      showToast('Connexion réussie !', 'success');
      return { success: true };
    } catch (error) {
      return { success: false, message: apiErrorMessage(error) };
    }
  };

  const completeCodeLogin = async () => {
    try {
      const session = await authApi.fetchCurrentSession();
      if (!session) return { success: false, message: 'Connexion impossible, réessaie.' };
      await bootstrapSession(session);
      showToast('Connexion réussie !', 'success');
      return { success: true };
    } catch (error) {
      return { success: false, message: apiErrorMessage(error) };
    }
  };

  /**
   * Vide ce que l'appareil garde de la boutique à la déconnexion : l'écran,
   * la copie locale (localStorage) et l'instantané hors ligne. Sans ça les
   * clients, leurs téléphones et les ventes restaient lisibles sur un
   * téléphone partagé, et s'affichaient un instant sous la boutique suivante.
   * La file d'attente n'est PAS touchée : une vente saisie hors ligne et pas
   * encore envoyée repartira à la prochaine connexion de sa boutique.
   */
  const purgeSessionData = () => {
    setProducts(initialProducts);
    setCustomers(initialCustomers);
    setSales(initialSales);
    setExpenses(initialExpenses);
    setCashSessions(initialCashSessions);
    setCashMovements(initialCashMovements);
    setStockMovements(initialStockMovements);
    setStockReceptions(initialStockReceptions);
    setStockCounts(initialStockCounts);
    setCart([]);
    setEmployees([]);
    void clearSnapshot().catch(() => undefined);
    void clearPrintQueue();
  };

  const logoutUser = async () => {
    try {
      await authApi.logout();
    } catch {
      // On déconnecte localement même si l'appel serveur échoue (session déjà expirée, réseau...).
    }
    purgeSessionData();
    markSessionEnded();
    setCurrentUser(null);
    setCurrentBusiness(null);
    setAuthStatus('anonymous');
  };

  const closeAccount = async () => {
    try {
      await authApi.closeAccount();
    } catch (error) {
      showToast(apiErrorMessage(error), 'error');
      return false;
    }
    purgeSessionData();
    markSessionEnded();
    setCurrentUser(null);
    setCurrentBusiness(null);
    setAuthStatus('anonymous');
    showToast('Boutique fermée. Reconnecte-toi dans les 90 jours pour la récupérer.', 'info');
    return true;
  };

  // Cart operations
  const addToCart = (product: Product) => {
    setCart((prev) => {
      const existing = prev.find((item) => item.product.id === product.id);
      if (existing) {
        return prev.map((item) =>
          item.product.id === product.id
            ? { ...item, quantity: item.quantity + 1 }
            : item
        );
      }
      return [...prev, { product, quantity: 1, unitPrice: product.salePrice }];
    });
  };

  const removeFromCart = (productId: string) => {
    setCart((prev) => prev.filter((item) => item.product.id !== productId));
  };

  const updateCartQuantity = (productId: string, delta: number) => {
    setCart((prev) => {
      return prev
        .map((item) => {
          if (item.product.id === productId) {
            const newQty = item.quantity + delta;
            return newQty > 0 ? { ...item, quantity: newQty } : null;
          }
          return item;
        })
        .filter(Boolean) as CartItem[];
    });
  };

  const setCartQuantity = (productId: string, quantity: number) => {
    if (quantity <= 0) {
      removeFromCart(productId);
      return;
    }
    setCart((prev) =>
      prev.map((item) =>
        item.product.id === productId ? { ...item, quantity } : item
      )
    );
  };

  const clearCart = () => {
    setCart([]);
  };

  const cartTotal = cart.reduce((acc, item) => acc + item.unitPrice * item.quantity, 0);
  const cartItemCount = cart.reduce((acc, item) => acc + item.quantity, 0);

  // Business Action: Complete Sale — écrit réellement la commande côté backend
  // (étape 13) ; le serveur recalcule tout (total, remise, statut de paiement,
  // stock, CashMovement) — cette fonction ne fait plus de calcul métier local.
  const completeSale = async (params: {
    paidAmount: number;
    paymentMethod: PaymentMethod;
    discount?: number;
    discountMode?: 'PERCENTAGE' | 'AMOUNT';
    discountValue?: number;
    deliveryFee?: number;
    customerId?: string;
    customerName?: string;
    customerPhone?: string;
    notes?: string;
    /** « Vendu par » : commercial choisi (null ou absent = non attribuée). */
    commercialId?: string | null;
    commercialNom?: string;
  }): Promise<Sale | null> => {
    if (cart.length === 0) {
      showToast('Le panier est vide', 'warning');
      return null;
    }
    if (!params.customerId) {
      showToast('Sélectionne un client pour cette vente !', 'error');
      return null;
    }
    const unknownItem = cart.find((item) => isUnknownToServer(item.product.id));
    if (unknownItem) {
      showToast(
        `« ${unknownItem.product.name} » n'est pas enregistré sur le serveur : retire-le du panier, puis recrée-le dans Produits.`,
        'error'
      );
      return null;
    }
    if (isUnknownToServer(params.customerId)) {
      showToast(
        "Ce client n'est pas enregistré sur le serveur : choisis-en un autre ou recrée-le.",
        'error'
      );
      return null;
    }
    const badQuantity = cart.find((item) => !Number.isInteger(item.quantity) || item.quantity < 1);
    if (badQuantity) {
      showToast(`Quantité invalide pour « ${badQuantity.product.name} ».`, 'error');
      return null;
    }

    // ── Reponse optimiste (point 1) ───────────────────────────────────────
    // Le clic vaut validation : la commande entre dans l'historique, le stock
    // baisse a l'ecran, le panier se vide et le recu s'affiche. Tout de suite,
    // sans attendre le serveur — meme en mode avion. Le clientUuid garantit
    // qu'un renvoi ne creera jamais de doublon cote serveur.
    haptic();

    const clientUuid = generateClientUuid();
    const sellerName = currentUser?.nom ?? settings.ownerName ?? 'Vendeur';
    const sale = buildOptimisticSale({
      clientUuid,
      cart,
      paidAmount: params.paidAmount,
      paymentMethod: params.paymentMethod,
      discountMode: params.discountMode,
      discountValue: params.discountValue,
      deliveryFee: params.deliveryFee,
      customerId: params.customerId,
      customerName: params.customerName,
      customerPhone: params.customerPhone,
      notes: params.notes,
      sellerName,
    });
    sale.commercialId = params.commercialId ?? null;

    setSales((prev) => [sale, ...prev]);
    setProducts((prev) => applySaleToStock(prev, sale));
    setCustomers((prev) => applySaleToCustomerDebt(prev, sale));
    clearCart();
    setIsNewSaleOpen(false);
    setSelectedSaleForReceipt(sale);
    setSaleSuccessReceipt(sale);

    try {
      confetti({ particleCount: 40, spread: 60, origin: { y: 0.8 } });
    } catch {
      // Ignored if confetti fails
    }

    queueMutation({
      id: clientUuid,
      kind: 'ORDER_CREATE',
      localId: sale.id,
      label: 'Commande',
      payload: ordersApi.toCreateOrderInput({
        clientUuid,
        customerId: params.customerId,
        items: cart.map((item) => ({ productId: item.product.id, quantity: item.quantity })),
        remiseMode: params.discountMode,
        remiseValeur: params.discountValue,
        fraisLivraison: params.deliveryFee,
        montantRecu: Math.max(0, Math.round(params.paidAmount)),
        methode: params.paymentMethod,
        commercialId: params.commercialId,
        commercialNom: params.commercialNom,
      }),
      meta: {
        customerName: params.customerName,
        customerPhone: params.customerPhone,
        sellerName,
        // De quoi retrouver ou recréer un produit dont la création s'est perdue.
        items: sale.items.map(({ productId, name, unitPrice, costPrice }) => ({
          productId,
          name,
          unitPrice,
          costPrice,
        })),
      },
    });

    return sale;
  };

  const recordReceiptDelivery = (
    orderId: string,
    canal: ReceiptDeliveryChannel,
    orderReference?: string,
    destinataire?: { nom: string; telephone?: string }
  ) => {
    const sale = sales.find((s) => s.id === orderId || s.reference === orderId);
    const ref = orderReference || (sale ? sale.reference : orderId);
    const currentUserName = settings.role === 'SELLER'
      ? (settings.currentSellerName || currentUser?.nom || 'Vendeur')
      : (settings.ownerName || currentUser?.nom || 'Commerçant');
    const currentUserId = currentUser?.id ?? (settings.role === 'SELLER' ? 'vendeur' : 'owner');

    const delivery: ReceiptDelivery = {
      id: `del-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      businessId: currentBusiness?.id ?? settings.shopCode,
      orderId: sale ? sale.id : orderId,
      orderReference: ref,
      canal,
      destinataireNom: destinataire?.nom,
      destinataireTelephone: destinataire?.telephone,
      userId: currentUserId,
      userName: currentUserName,
      createdAt: new Date().toISOString(),
    };

    setReceiptDeliveries((prev) => [delivery, ...prev]);
  };

  // Products CRUD — écrit réellement sur le backend (étape 13). La gestion des
  // codes-barres/QR (productCodes, internalCode) reste hors-périmètre de ce
  // passage ("parcours complet d'abord") : le produit créé côté serveur a bien
  // un QR généré automatiquement (spec §3), mais ce prototype ne l'affiche pas
  // encore — productCodes reste vide côté frontend pour l'instant.
  const addProduct = async (
    productData: Omit<Product, 'id' | 'salesCount' | 'createdAt'>
  ): Promise<Product | null> => {
    // Meme principe que la commande : le produit apparait dans le catalogue au
    // clic, la requete part derriere. Un produit cree sans reseau est vendable
    // immediatement — la file remplacera son id local par l'id serveur, y
    // compris dans les commandes en attente qui le referencent.
    haptic();

    const localId = generateClientUuid();
    const categoryName = productData.category?.trim() || undefined;
    const photos = productData.photos ?? (productData.photo ? [productData.photo] : []);
    const product = buildOptimisticProduct(localId, {
      ...productData,
      category: categoryName || 'Sans catégorie',
      photos,
      photo: photos[0],
    });

    const mutation: Omit<PendingMutation, 'createdAt' | 'attempts'> = {
      id: localId,
      kind: 'PRODUCT_CREATE',
      localId,
      label: `Produit ${product.name}`,
      payload: {
        input: productsApi.toCreateProductInput({ ...productData }),
        categoryName,
        photos,
        codes: { add: codesToAdd(productData.barcode) },
      },
    };

    setProducts((prev) => [product, ...prev]);

    // En ligne, le produit part tout de suite, sans passer par la file : un
    // refus du serveur (quota atteint, droits) doit se lire à l'écran au
    // moment où on crée le produit, pas plus tard dans la barre de synchro —
    // ni rester bloqué derrière une autre écriture refusée de la file.
    if (isNetworkUp()) {
      try {
        await sendMutation({ ...mutation, createdAt: new Date().toISOString(), attempts: 0 });
        showToast(`${product.name} ajouté au catalogue`, 'success');
        return { ...product, id: remapId(localId), syncStatus: 'SYNCED' };
      } catch (error) {
        if (!isNetworkFailure(error) && !isUncertainOutcome(error)) {
          setProducts((prev) => prev.filter((p) => p.id !== localId));
          showToast(`${product.name} n'a pas été créé : ${apiErrorMessage(error)}`, 'error');
          return null;
        }
        // Réseau tombé en vol ou serveur sans réponse : repli sur la file,
        // comme hors ligne. La requête a pu aboutir, le renvoi vérifiera
        // d'abord si le produit existe déjà.
        showToast(`${product.name} ajouté au catalogue`, 'success');
        queueMutation({ ...mutation, meta: { maybeSent: true } });
        return product;
      }
    }

    showToast(`${product.name} ajouté au catalogue`, 'success');
    queueMutation(mutation);
    return product;
  };

  const updateProduct = async (
    id: string,
    updates: Partial<Product>,
    codeChanges?: productsApi.CodeChanges
  ) => {
    const current = products.find((p) => p.id === id);
    const categoryName = updates.category?.trim() || undefined;

    // Champ « code-barres » du formulaire : l'ancien code est retiré, le
    // nouveau ajouté. Sans cela la modification ne quittait jamais l'appareil.
    let codes = codeChanges;
    if (!codes && 'barcode' in updates) {
      const before = current?.barcode?.trim() || '';
      const after = updates.barcode?.trim() || '';
      if (before !== after) {
        codes = { add: codesToAdd(after), remove: before ? [before] : [] };
      }
    }

    // L'ecran affiche la modification tout de suite ; le PATCH suit.
    setProducts((prev) =>
      prev.map((p) => (p.id === id ? { ...p, ...updates, syncStatus: 'PENDING_SYNC' } : p))
    );

    const mutation: Omit<PendingMutation, 'createdAt' | 'attempts'> = {
      id: generateClientUuid(),
      kind: 'PRODUCT_UPDATE',
      localId: id,
      label: `Produit ${updates.name ?? current?.name ?? ''}`.trim(),
      payload: {
        id,
        categoryName,
        photos: updates.photos,
        currentPhotoRefs: current?.photoRefs ?? [],
        ...(codes ? { codes } : {}),
        input: {
          ...(updates.name !== undefined ? { nom: updates.name } : {}),
          ...(updates.salePrice !== undefined ? { prixVente: updates.salePrice } : {}),
          ...(updates.purchasePrice !== undefined ? { prixAchat: updates.purchasePrice } : {}),
          ...(updates.stock !== undefined ? { stock: updates.stock } : {}),
          ...(updates.alertThreshold !== undefined ? { seuilAlerte: updates.alertThreshold } : {}),
          ...(updates.unit !== undefined ? { unite: updates.unit } : {}),
          ...(updates.isService !== undefined
            ? { type: updates.isService ? 'SERVICE' : 'PRODUIT' }
            : {}),
        },
      },
    };

    // Un produit dont une écriture attend encore dans la file (création hors
    // ligne pas encore passée) doit rester dans l'ordre de la file.
    const waitsInQueue = pendingMutations.some(
      (m) => m.localId === id || (m.kind === 'PRODUCT_UPDATE' && m.payload?.id === id)
    );
    if (!isNetworkUp() || waitsInQueue) {
      queueMutation(mutation);
      return;
    }

    // En ligne : PATCH immédiat, hors file. Les modifications d'un même écran
    // (sauvegarde champ par champ) partent l'une après l'autre, pour qu'une
    // réponse ancienne n'écrase jamais une valeur plus récente.
    const run = productWriteChain.current.then(async () => {
      try {
        await sendMutation({ ...mutation, createdAt: new Date().toISOString(), attempts: 0 });
      } catch (error) {
        if (isNetworkFailure(error)) {
          queueMutation(mutation);
          return;
        }
        // Refus du serveur : on remet à l'écran les valeurs d'avant, et on dit pourquoi.
        if (current) {
          const previous = Object.fromEntries(
            Object.keys(updates).map((key) => [key, current[key as keyof Product]])
          ) as Partial<Product>;
          setProducts((prev) =>
            prev.map((p) =>
              p.id === id ? { ...p, ...previous, syncStatus: current.syncStatus ?? 'SYNCED' } : p
            )
          );
        }
        showToast(`${mutation.label} non modifié : ${apiErrorMessage(error)}`, 'error');
      }
    });
    productWriteChain.current = run;
    await run;
  };

  const deleteProduct = async (id: string) => {
    try {
      const result = await productsApi.deleteOrDeactivateProduct(id);
      if (result === 'DELETED') {
        // Suppression réelle : le produit ne peut plus apparaître nulle part,
        // on le retire directement plutôt que de recharger tout loadRealData().
        setProducts((prev) => prev.filter((p) => p.id !== id));
        showToast('Produit supprimé', 'info');
      } else {
        // Désactivation (le produit a un historique de ventes) : GET /products
        // ne filtre pas les produits désactivés et le frontend ne modélise pas
        // ce champ `actif` — on recharge donc pour rester fidèle à ce que le
        // serveur renvoie réellement, plutôt que de deviner un état local.
        showToast('Produit désactivé (il a un historique de ventes)', 'info');
        await loadRealData(currentUser?.nom ?? 'Vendeur');
      }
    } catch (error) {
      showToast(apiErrorMessage(error), 'error');
    }
  };

  // --- Scannable Product Codes Management ---
  // La reconnaissance elle-meme vit dans utils/productCodeLookup.ts, sans
  // dependance au navigateur : c'est le maillon entre l'etiquette collee sur
  // l'article et le panier, il doit rester verifiable (tests/vente).
  const findProductByCode = (rawCode: string): Product | undefined =>
    lookupProductByCode(products, rawCode);

  const addProductCode = (
    productId: string,
    code: string,
    format: BarcodeFormat,
    origin: CodeOrigin,
    isPrimary = false,
    /** Produit qui cède ce code (transfert) : ne compte pas comme un conflit. */
    releasedBy?: string
  ): { success: boolean; conflictProduct?: Product; message?: string } => {
    const cleanCode = code.trim();
    if (!cleanCode) {
      return { success: false, message: 'Le code ne peut pas être vide.' };
    }
    const target = products.find((p) => p.id === productId);
    if (!target) {
      return { success: false, message: 'Produit introuvable.' };
    }

    // Uniqueness rule: A code can only be associated with ONE product in this boutique
    const conflictProduct = products.find(
      (p) =>
        p.id !== productId &&
        p.id !== releasedBy &&
        (p.internalCode?.toLowerCase() === cleanCode.toLowerCase() ||
          p.barcode?.toLowerCase() === cleanCode.toLowerCase() ||
          p.productCodes?.some((c) => c.code.toLowerCase() === cleanCode.toLowerCase()))
    );

    if (conflictProduct) {
      return { success: false, conflictProduct };
    }

    const newCodeObj: ProductCode = {
      id: `code-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      business_id: settings.shopCode || 'A7K2X',
      product_id: productId,
      code: cleanCode,
      format,
      origine: origin,
      est_principal: isPrimary,
      created_at: new Date().toISOString(),
      created_by: settings.ownerName || 'Commerçant',
    };

    const currentCodes = (target.productCodes ?? []).map((c) =>
      isPrimary ? { ...c, est_principal: false } : c
    );

    // Affiché tout de suite, enregistré sur le serveur derrière (hors ligne :
    // à la reprise du réseau). Jusqu'ici ce code ne quittait jamais l'appareil
    // et disparaissait au rechargement du catalogue.
    void updateProduct(
      productId,
      {
        barcode: isPrimary ? cleanCode : target.barcode || cleanCode,
        productCodes: [...currentCodes, newCodeObj],
      },
      { add: [{ code: cleanCode, format, origine: origin }], ...(isPrimary ? { primary: cleanCode } : {}) }
    );

    showToast(`Code ${cleanCode} associé avec succès`, 'success');
    return { success: true };
  };

  const transferProductCode = (fromProductId: string, toProductId: string, codeToTransfer: string) => {
    const clean = codeToTransfer.trim().toLowerCase();
    const from = products.find((p) => p.id === fromProductId);
    const match = from?.productCodes?.find((c) => c.code.toLowerCase() === clean);
    const code = match?.code ?? codeToTransfer.trim();

    if (from) {
      const remaining = (from.productCodes || []).filter((c) => c.code.toLowerCase() !== clean);
      if (!remaining.some((c) => c.est_principal) && remaining.length > 0) {
        remaining[0] = { ...remaining[0], est_principal: true };
      }
      // Retiré d'abord : les écritures d'un produit partent dans l'ordre, et le
      // serveur refuse un code encore porté par un autre article.
      void updateProduct(
        fromProductId,
        {
          barcode: from.barcode?.toLowerCase() === clean ? undefined : from.barcode,
          productCodes: remaining,
        },
        { remove: [code] }
      );
    }

    // Le catalogue de ce rendu porte encore le code sur l'ancien produit :
    // sans `releasedBy`, l'ajout y voyait un conflit et le code était perdu.
    addProductCode(
      toProductId,
      code,
      match?.format ?? validateBarcodeChecksum(code).format,
      match?.origine ?? 'MANUEL',
      false,
      fromProductId
    );
  };

  const removeProductCode = (productId: string, codeId: string): { success: boolean; message?: string } => {
    const targetProduct = products.find((p) => p.id === productId);
    if (!targetProduct) return { success: false, message: 'Produit introuvable.' };

    const targetCode = targetProduct.productCodes?.find((c) => c.id === codeId);
    if (!targetCode) return { success: false, message: 'Code introuvable.' };

    // House code rule: never deleted!
    if (targetCode.origine === 'GENERE') {
      showToast('Le code maison ne peut pas être supprimé', 'warning');
      return {
        success: false,
        message: 'Le code maison généré automatiquement par MoroCash ne peut pas être supprimé.',
      };
    }

    const remaining = (targetProduct.productCodes || []).filter((c) => c.id !== codeId);
    if (targetCode.est_principal && remaining.length > 0) {
      remaining[0] = { ...remaining[0], est_principal: true };
    }
    void updateProduct(
      productId,
      {
        barcode:
          targetProduct.barcode === targetCode.code
            ? remaining.find((c) => c.origine !== 'GENERE' && c.format !== 'QR')?.code
            : targetProduct.barcode,
        productCodes: remaining,
      },
      { remove: [targetCode.code] }
    );

    showToast('Code retiré du produit', 'info');
    return { success: true };
  };

  const setPrimaryProductCode = (productId: string, codeId: string) => {
    const target = products.find((p) => p.id === productId);
    const chosen = target?.productCodes?.find((c) => c.id === codeId);
    if (!target || !chosen) return;

    // Enregistré sur le serveur : ce choix restait sur l'appareil et se
    // perdait au rechargement du catalogue.
    void updateProduct(
      productId,
      {
        barcode: chosen.origine !== 'GENERE' && chosen.format !== 'QR' ? chosen.code : target.barcode,
        productCodes: target.productCodes!.map((c) => ({ ...c, est_principal: c.id === codeId })),
      },
      { primary: chosen.code }
    );
    showToast('Code principal défini', 'success');
  };

  // Customers & Debt — écrit réellement sur le backend (étape 13).
  const addCustomer = async (
    customerData: Omit<Customer, 'id' | 'debtAgeDays' | 'lastActivity'>
  ): Promise<Customer | null> => {
    // Nouveau client, dette forcement nulle : rien a attendre du serveur pour
    // l'afficher, ni pour lui attribuer une commande dans la foulee.
    const localId = generateClientUuid();
    const customer: Customer = {
      ...customerData,
      id: localId,
      totalDebt: 0,
      debtAgeDays: 0,
      lastActivity: new Date().toISOString(),
      syncStatus: 'PENDING_SYNC',
    };

    setCustomers((prev) => [customer, ...prev]);
    showToast(`Client ${customerData.name} ajouté`, 'success');

    queueMutation({
      id: localId,
      kind: 'CUSTOMER_CREATE',
      localId,
      label: `Client ${customerData.name}`,
      payload: {
        nom: customerData.name,
        telephone: customerData.phone || undefined,
        note: customerData.notes || undefined,
      },
    });

    return customer;
  };

  /**
   * Numéro d'un client, écrit en base. Pas de file hors ligne ici : on ne le
   * fait qu'à la demande explicite du commerçant, depuis l'envoi d'un reçu, et
   * il doit savoir tout de suite si c'est enregistré ou non.
   */
  const updateCustomerPhone = async (customerId: string, phone: string): Promise<boolean> => {
    const telephone = phone.trim();
    try {
      await customersApi.updateCustomer(customerId, { telephone });
      const target = customers.find((c) => c.id === customerId);
      setCustomers((prev) => prev.map((c) => (c.id === customerId ? { ...c, phone: telephone } : c)));
      setSales((prev) =>
        prev.map((s) =>
          s.customerId === customerId || (target && s.customerName === target.name && !s.customerId)
            ? { ...s, customerPhone: telephone }
            : s
        )
      );
      return true;
    } catch (error) {
      showToast(apiErrorMessage(error), 'error');
      return false;
    }
  };

  const recordDebtPayment = async (
    customerId: string,
    amount: number,
    paymentMethod: PaymentMethod
  ): Promise<DebtPaymentResult | null> => {
    const targetCustomer = customers.find((c) => c.id === customerId);
    const customerName = targetCustomer?.name ?? 'Client';
    // Un seul identifiant pour cet encaissement, en ligne comme hors ligne :
    // s'il part deux fois (réseau coupé pendant la réponse), le serveur n'en
    // enregistre qu'un.
    const clientUuid = generateClientUuid();

    if (isNetworkUp()) {
      try {
        const res = await paymentsApi.collectCustomerDebt(customerId, amount, paymentMethod, clientUuid);
        // Tout est relu AVANT la confirmation : liste « Qui me doit », fiche
        // client, commandes, caisse, et (via dataVersion) le total vendu.
        await loadRealData(currentUser?.nom ?? 'Vendeur');
        return {
          customerName: res.customer.nom,
          amount,
          remainingDebt: res.dette,
          versements: res.versements.map(paymentsApi.toFrontendVersement),
          pending: false,
        };
      } catch (error) {
        if (!isNetworkFailure(error)) {
          showToast(apiErrorMessage(error), 'error');
          return null;
        }
        // Réseau coupé en route : on garde le versement sur le téléphone.
      }
    }

    const createdAt = new Date().toISOString();
    const remainingDebt = Math.max(0, (targetCustomer?.totalDebt ?? 0) - amount);
    queueMutation({
      id: clientUuid,
      kind: 'DEBT_PAYMENT',
      payload: { customerId, montant: amount, methode: paymentMethod },
      localId: clientUuid,
      label: `Versement de ${customerName}`,
      meta: { customerName, customerPhone: targetCustomer?.phone },
    });
    setCustomers((prev) =>
      prev.map((c) =>
        c.id === customerId
          ? { ...c, totalDebt: remainingDebt, debtProvisional: true, lastPayment: { at: createdAt, amount } }
          : c
      )
    );
    return {
      customerName,
      amount,
      remainingDebt,
      versements: [pendingVersementFrom(clientUuid, customerId, amount, paymentMethod, createdAt, targetCustomer)],
      pending: true,
    };
  };

  const pendingVersements = useMemo(
    () =>
      pendingMutations
        .filter((m) => m.kind === 'DEBT_PAYMENT')
        .map((m) =>
          pendingVersementFrom(m.id, m.payload.customerId, m.payload.montant, m.payload.methode, m.createdAt, {
            name: m.meta?.customerName,
            phone: m.meta?.customerPhone,
          })
        ),
    [pendingMutations]
  );

  const cancelVersement = async (paymentId: string, motif: string): Promise<boolean> => {
    try {
      await paymentsApi.cancelVersement(paymentId, motif);
      await loadRealData(currentUser?.nom ?? 'Vendeur');
      showToast('Versement annulé', 'info');
      return true;
    } catch (error) {
      showToast(apiErrorMessage(error), 'error');
      return false;
    }
  };

  const openOrder = (saleId: string) => {
    setOrderToOpen(saleId);
    setActiveTab('sales');
    setActiveMoreSubTab(null);
  };

  const clearOrderToOpen = () => setOrderToOpen(null);

  // Business Action: Cancel Sale — le backend recrée les mouvements de retour,
  // ajuste le stock, la dette client et la caisse dans sa propre transaction
  // (étape 13, spec §7.2) ; réservé OWNER/ACCOUNTANT côté serveur.
  const cancelSale = async (saleId: string, reason?: string) => {
    const targetSale = sales.find((s) => s.id === saleId);
    if (targetSale?.isCancelled) {
      showToast('Cette commande est déjà annulée', 'warning');
      return;
    }
    try {
      await ordersApi.cancelOrder(saleId, reason?.trim() || 'Annulation par le commerçant');
      showToast(`Commande ${targetSale?.reference ?? ''} annulée`.trim(), 'info');
      await loadRealData(currentUser?.nom ?? 'Vendeur');
    } catch (error) {
      showToast(apiErrorMessage(error), 'error');
    }
  };

  /**
   * Ouvre la liste des clients en avant sur un client précis.
   *
   * Le detail d'une commande y envoie quand on tape la ligne du client : sans
   * ca, le commercant retombe sur une liste entiere et doit rechercher a la
   * main le nom qu'il vient de lire.
   */
  const focusCustomer = (customerId: string) => {
    setCustomerToFocus(customerId);
    setActiveTab('customers');
    setActiveMoreSubTab(null);
  };

  const clearCustomerFocus = () => setCustomerToFocus(null);

  const openNewExpense = () =>
    gateWrite(() => {
      setNewExpenseRequested(true);
      setActiveTab('more');
      setActiveMoreSubTab('expenses');
    });

  const clearNewExpenseRequest = () => setNewExpenseRequested(false);

  /**
   * Encaisse le reste dû sur une commande.
   *
   * Passe par le serveur sans file d'attente locale : un encaissement touche
   * la caisse et la dette du client, deux choses qu'on ne veut pas voir
   * bouger à l'écran avant d'être sûr qu'elles ont bougé pour de vrai.
   */
  const collectSalePayment = async (
    saleId: string,
    amount: number,
    paymentMethod: PaymentMethod
  ): Promise<boolean> => {
    const targetSale = sales.find((s) => s.id === saleId);
    if (!targetSale) return false;
    if (targetSale.isCancelled) {
      showToast('Cette commande est annulée : on ne peut plus rien encaisser dessus', 'warning');
      return false;
    }
    if (amount <= 0 || amount > targetSale.remainingAmount) {
      showToast(`Le montant doit être compris entre 1 F et ${formatMoney(targetSale.remainingAmount)}`, 'error');
      return false;
    }
    try {
      await ordersApi.addOrderPayment(saleId, amount, paymentMethod);
      showToast(`${formatMoney(amount)} encaissés sur ${targetSale.reference}`, 'success');
      await loadRealData(currentUser?.nom ?? 'Vendeur');
      return true;
    } catch (error) {
      showToast(apiErrorMessage(error), 'error');
      return false;
    }
  };

  // Business Action: Assign Customer to Sale
  const assignCustomerToSale = (saleId: string, customerId: string, customerName: string, customerPhone?: string) => {
    setSales((prev) =>
      prev.map((s) =>
        s.id === saleId
          ? {
              ...s,
              customerId,
              customerName,
              customerPhone: customerPhone || s.customerPhone,
            }
          : s
      )
    );
    showToast(`Client ${customerName} attribué à la commande`, 'success');
  };

  // Expenses CRUD
  // Dépenses — écrit réellement sur le backend (étape 13). Le backend exige un
  // categoryId réel (résolu depuis le nom via resolveExpenseCategoryId) et une
  // caisse ouverte (chaque dépense règle un CashMovement, spec §7.4).
  const addExpense = async (expenseData: Omit<Expense, 'id' | 'syncStatus'>): Promise<Expense | null> => {
    haptic();

    const localId = generateClientUuid();
    const expense: Expense = { ...expenseData, id: localId, syncStatus: 'PENDING_SYNC' };

    setExpenses((prev) => [expense, ...prev]);
    showToast(`Frais de ${expenseData.amount} F enregistrés`, 'success');

    queueMutation({
      id: localId,
      kind: 'EXPENSE_CREATE',
      localId,
      label: `Dépense de ${expenseData.amount} F`,
      payload: {
        montant: expenseData.amount,
        categoryName: expenseData.category,
        note: expenseData.note,
        methode: expensesApi.toApiExpenseMethode(expenseData.paymentMethod ?? 'CASH'),
        date: expenseData.date,
      },
    });

    return expense;
  };

  // Pas de suppression de dépense côté backend (spec §0 règle 4 : rien n'est
  // jamais supprimé) — aucune route DELETE /expenses n'existe. Le bouton
  // correspondant a été retiré de l'UI (voir MoreTab.tsx).

  // Employees CRUD — POST /users et PATCH /users/:id réservés OWNER côté
  // backend (403 FORBIDDEN_ROLE sinon) ; GET /users est ouvert à tout rôle.
  const fetchEmployees = async () => {
    try {
      const apiEmployees = await usersApi.listEmployees();
      setEmployees(apiEmployees);
    } catch (error) {
      showToast(apiErrorMessage(error), 'error');
    }
  };

  const addEmployee = async (input: {
    nom: string;
    telephone: string;
    pin: string;
    role: 'SELLER' | 'ACCOUNTANT';
    permissions: EmployeePermission[];
    estCommercial?: boolean;
  }): Promise<boolean> => {
    try {
      await usersApi.createEmployee(input);
      showToast(`${input.nom} a été ajouté à l'équipe`, 'success');
      await fetchEmployees();
      return true;
    } catch (error) {
      showToast(apiErrorMessage(error), 'error');
      return false;
    }
  };

  const setSaleCommercial = async (saleId: string, commercialId: string | null): Promise<boolean> => {
    try {
      const order = await commerciauxApi.changeOrderCommercial(saleId, commercialId);
      setSales((prev) => prev.map((s) => (s.id === saleId ? { ...s, commercialId: order.commercialId } : s)));
      showToast('Commercial de la vente modifié', 'success');
      return true;
    } catch (error) {
      showToast(apiErrorMessage(error), 'error');
      return false;
    }
  };

  const setEmployeeCommercial = async (id: string, estCommercial: boolean): Promise<boolean> => {
    try {
      await usersApi.setEmployeeCommercial(id, estCommercial);
      showToast(estCommercial ? 'Ses ventes lui seront attribuées' : 'N’est plus commercial', 'info');
      await fetchEmployees();
      return true;
    } catch (error) {
      showToast(apiErrorMessage(error), 'error');
      return false;
    }
  };

  const setEmployeeActive = async (id: string, actif: boolean): Promise<boolean> => {
    try {
      await usersApi.setEmployeeActive(id, actif);
      showToast(actif ? 'Employé réactivé' : 'Employé désactivé', 'info');
      await fetchEmployees();
      return true;
    } catch (error) {
      showToast(apiErrorMessage(error), 'error');
      return false;
    }
  };

  /**
   * Change le rôle d'un employé, ou ses droits un par un.
   *
   * Passer un rôle sans liste de droits laisse le serveur recocher les cases de
   * ce rôle : promouvoir quelqu'un vendeur → gestionnaire sans lui donner les
   * droits correspondants laisserait un gestionnaire qui ne peut rien faire.
   */
  const setEmployeeAccess = async (
    id: string,
    changes: { role?: 'SELLER' | 'ACCOUNTANT'; permissions?: EmployeePermission[] }
  ): Promise<boolean> => {
    try {
      if (changes.role !== undefined) {
        await usersApi.setEmployeeRole(id, changes.role);
      }
      if (changes.permissions !== undefined) {
        await usersApi.setEmployeePermissions(id, changes.permissions);
      }
      showToast('Droits mis à jour. Ils s’appliquent à sa prochaine connexion.', 'success');
      await fetchEmployees();
      return true;
    } catch (error) {
      showToast(apiErrorMessage(error), 'error');
      return false;
    }
  };

  const resetEmployeeCode = async (id: string, pin: string): Promise<boolean> => {
    try {
      await usersApi.resetEmployeeCode(id, pin);
      showToast('Nouveau code enregistré. Donne-le-lui de vive voix.', 'success');
      await fetchEmployees();
      return true;
    } catch (error) {
      showToast(apiErrorMessage(error), 'error');
      return false;
    }
  };

  const fetchMySessions = async () => {
    try {
      const sessions = await authApi.listMySessions();
      setMySessions(sessions);
    } catch (error) {
      showToast(apiErrorMessage(error), 'error');
    }
  };

  const revokeMySession = async (sessionId: string): Promise<boolean> => {
    try {
      await authApi.revokeSession(sessionId);
      showToast('Appareil déconnecté', 'info');
      await fetchMySessions();
      return true;
    } catch (error) {
      showToast(apiErrorMessage(error), 'error');
      return false;
    }
  };

  const revokeOtherMySessions = async (): Promise<boolean> => {
    try {
      const revoked = await authApi.revokeOtherSessions();
      showToast(
        revoked > 0 ? `${revoked} appareil${revoked > 1 ? 's' : ''} déconnecté${revoked > 1 ? 's' : ''}` : 'Aucun autre appareil connecté',
        'success'
      );
      await fetchMySessions();
      return true;
    } catch (error) {
      showToast(apiErrorMessage(error), 'error');
      return false;
    }
  };

  // Cash Register Actions (BLOC 7) — écrit réellement sur le backend (étape 13).
  const openCashRegister = async (fondDepart: number) => {
    try {
      await cashApi.openRegister(fondDepart);
      showToast(`Caisse ouverte avec un fond de départ de ${fondDepart} F`, 'success');
      await loadRealData(currentUser?.nom ?? 'Vendeur');
    } catch (error) {
      showToast(apiErrorMessage(error), 'error');
    }
  };

  const closeCashRegister = async (montantCompte: number, commentaire?: string) => {
    try {
      const register = await cashApi.closeRegister(montantCompte, commentaire);
      if (typeof register.ecart === 'number') {
        showToast(
          register.ecart === 0
            ? 'Caisse fermée : compte juste !'
            : `Caisse fermée avec un écart de ${register.ecart > 0 ? '+' : ''}${register.ecart} F`,
          register.ecart === 0 ? 'success' : 'warning'
        );
      } else {
        showToast('Caisse fermée', 'success');
      }
      await loadRealData(currentUser?.nom ?? 'Vendeur');
    } catch (error) {
      showToast(apiErrorMessage(error), 'error');
    }
  };

  const addCashMovement = async (params: {
    type: 'ENTREE' | 'SORTIE';
    origine: 'COMMANDE' | 'REMBOURSEMENT' | 'DEPENSE' | 'APPORT' | 'RETRAIT';
    montant: number;
    methode: PaymentMethod;
    motif?: string;
    referenceId?: string;
  }) => {
    // Le backend ne permet un mouvement manuel que pour APPORT/RETRAIT — les
    // autres origines (COMMANDE, REMBOURSEMENT, DEPENSE) sont toujours créées
    // automatiquement par le module correspondant (spec §7.4), jamais via cet appel.
    if (params.origine !== 'APPORT' && params.origine !== 'RETRAIT') {
      showToast('Ce type de mouvement est enregistré automatiquement, pas manuellement.', 'warning');
      return;
    }
    try {
      await cashApi.createManualMovement({
        type: params.origine,
        montant: params.montant,
        motif: params.motif?.trim() || (params.origine === 'APPORT' ? 'Apport en caisse' : 'Retrait de caisse'),
        methode: params.methode,
      });
      showToast(
        params.type === 'ENTREE'
          ? `Entrée de ${params.montant} F ajoutée en caisse`
          : `Sortie de ${params.montant} F effectuée`,
        'info'
      );
      await loadRealData(currentUser?.nom ?? 'Vendeur');
    } catch (error) {
      showToast(apiErrorMessage(error), 'error');
    }
  };

  // --- Stock Movements & Inventory Actions --- écrivent réellement sur le
  // backend (étape 13). Pas d'auto-dépense sur réception côté backend (le
  // champ Expense.receptionId existe dans le schéma mais aucune route ne le
  // relie automatiquement) — contrairement à l'ancien mock, expense est null.
  const recordStockReception = async (params: {
    fournisseur?: string;
    note?: string;
    justificatif_url?: string;
    dateOperation?: string;
    lines: StockReceptionLine[];
  }): Promise<{ reception: StockReception; expense: Expense | null } | null> => {
    try {
      const created = await stockApi.createReception({
        fournisseur: params.fournisseur,
        note: params.note,
        dateOperation: params.dateOperation,
        lines: params.lines,
      });
      const totalArticles = params.lines.reduce((sum, l) => sum + l.quantity, 0);
      const reception = stockApi.toFrontendStockReception(created, currentUser?.nom ?? 'Vendeur');
      showToast(`Réception enregistrée : +${totalArticles} articles (${created.totalMontant} F CFA)`, 'success');
      await loadRealData(currentUser?.nom ?? 'Vendeur');
      return { reception, expense: null };
    } catch (error) {
      showToast(apiErrorMessage(error), 'error');
      return null;
    }
  };

  const recordStockBreakage = async (params: {
    productId: string;
    quantity: number;
    motif: string;
    note?: string;
    photo?: string;
    dateOperation?: string;
  }): Promise<StockMovement | null> => {
    const cleanMotif = (params.motif || '').trim();
    if (!cleanMotif) {
      showToast('Le motif est obligatoire', 'warning');
      return null;
    }
    const prod = products.find((p) => p.id === params.productId);
    try {
      const created = await stockApi.createAdjustment({
        productId: params.productId,
        type: 'CASSE',
        quantite: params.quantity,
        motif: cleanMotif + (params.note ? ` : ${params.note.trim()}` : ''),
        dateOperation: params.dateOperation,
      });
      const movement = stockApi.toFrontendStockMovement(created, {
        productName: prod?.name,
        userName: currentUser?.nom ?? 'Vendeur',
      });
      showToast(`Casse enregistrée : −${params.quantity} ${prod?.unit || 'unités'} (${prod?.name ?? ''})`, 'info');
      await loadRealData(currentUser?.nom ?? 'Vendeur');
      return movement;
    } catch (error) {
      showToast(apiErrorMessage(error), 'error');
      return null;
    }
  };

  const recordStockLoss = async (params: {
    productId: string;
    quantity: number;
    motif: string;
    note?: string;
    photo?: string;
    dateOperation?: string;
  }): Promise<StockMovement | null> => {
    const cleanMotif = (params.motif || '').trim();
    if (!cleanMotif) {
      showToast('Le motif est obligatoire', 'warning');
      return null;
    }
    const prod = products.find((p) => p.id === params.productId);
    try {
      const created = await stockApi.createAdjustment({
        productId: params.productId,
        type: 'PERTE',
        quantite: params.quantity,
        motif: cleanMotif + (params.note ? ` : ${params.note.trim()}` : ''),
        dateOperation: params.dateOperation,
      });
      const movement = stockApi.toFrontendStockMovement(created, {
        productName: prod?.name,
        userName: currentUser?.nom ?? 'Vendeur',
      });
      showToast(`Perte enregistrée : −${params.quantity} ${prod?.unit || 'unités'} (${prod?.name ?? ''})`, 'info');
      await loadRealData(currentUser?.nom ?? 'Vendeur');
      return movement;
    } catch (error) {
      showToast(apiErrorMessage(error), 'error');
      return null;
    }
  };

  const fetchStockCountDetail = async (countId: string): Promise<StockCountItem[] | null> => {
    try {
      const { lines } = await stockApi.getCountDetail(countId);
      return lines.map((l) => ({
        productId: l.productId,
        productName: l.productName,
        unite: l.unite,
        stockTheorique: l.stockTheorique,
        stockCompte: l.stockCompte,
        ecart: l.ecart,
        coutUnitaire: l.coutUnitaire,
        valeurEcart: l.valeurEcart,
        motif: l.motif ?? undefined,
      }));
    } catch (error) {
      showToast(apiErrorMessage(error), 'error');
      return null;
    }
  };

  const recordStockCount = async (params: {
    perimetre: string;
    items: { productId: string; countedQty: number; motif?: string }[];
    commentaire?: string;
    dateOperation?: string;
  }): Promise<StockCount | null> => {
    try {
      const created = await stockApi.createStockCount({
        perimetre: params.perimetre,
        commentaire: params.commentaire,
        dateOperation: params.dateOperation,
        lines: params.items,
      });
      const stockCount = stockApi.toFrontendStockCount(created, currentUser?.nom ?? 'Vendeur');
      showToast(
        `Comptage validé : ${countLabel(params.items.length, 'produit vérifié', 'produits vérifiés')}, ${countLabel(created.nbEcarts, 'écart')}`,
        'success'
      );
      await loadRealData(currentUser?.nom ?? 'Vendeur');
      return stockCount;
    } catch (error) {
      showToast(apiErrorMessage(error), 'error');
      return null;
    }
  };

  // Note : le backend n'enregistre pas de motif personnalisé pour l'annulation
  // d'un mouvement (POST /stock/movements/:id/cancel n'a pas de corps) — il en
  // génère un lui-même. Le motif saisi ici sert seulement à la validation
  // locale, il n'est pas persisté côté serveur (limite du backend, pas du frontend).
  const cancelStockMovement = async (
    movementId: string,
    reason: string
  ): Promise<{ success: boolean; message?: string }> => {
    const targetMov = stockMovements.find((m) => m.id === movementId);
    if (!targetMov) {
      return { success: false, message: 'Mouvement introuvable' };
    }
    if (targetMov.annule) {
      return { success: false, message: 'Ce mouvement a déjà été annulé' };
    }
    if (targetMov.order_id || targetMov.type === 'SORTIE' || targetMov.type === 'RETOUR') {
      return {
        success: false,
        message:
          'Pour annuler ce mouvement de vente ou retour, annulez la commande correspondante dans Mes commandes.',
      };
    }
    if (!reason.trim()) {
      return { success: false, message: 'Le motif d’annulation est obligatoire.' };
    }

    try {
      await stockApi.cancelMovement(movementId);
      showToast('Mouvement annulé avec succès', 'info');
      await loadRealData(currentUser?.nom ?? 'Vendeur');
      return { success: true };
    } catch (error) {
      return { success: false, message: apiErrorMessage(error) };
    }
  };

  /**
   * "Reessayer" : relance la file, y compris l'ecriture bloquee par un refus
   * du serveur. C'est le seul chemin qui debloque cette derniere.
   */
  const syncPendingOperations = async () => {
    if (pendingMutations.length === 0) {
      showToast('Tout est à jour.', 'info');
      return;
    }
    blockedId.current = null;
    setPendingFailure(null);
    await replayQueue({ force: true });
  };

  const toggleOfflineMode = () => {
    const nextMode = !settings.isOfflineMode;
    updateSettings({ isOfflineMode: nextMode });
    setUiState(nextMode ? 'OFFLINE' : 'READY');
    if (!nextMode) {
      void syncPendingOperations();
    }
  };

  /**
   * Efface ce que cet appareil garde en local, puis recharge depuis la base.
   *
   * Ce bouton restaurait autrefois une boutique de demonstration. Elle n'existe
   * plus : les listes de depart sont vides, et la verite vient du serveur. Le
   * geste est donc devenu « repartir propre », pas « remettre les exemples ».
   */
  const clearLocalData = async () => {
    localStorage.clear();
    setSettings(initialSettings);
    setProducts(initialProducts);
    setCustomers(initialCustomers);
    setSales(initialSales);
    setExpenses(initialExpenses);
    setCashSessions(initialCashSessions);
    setCashMovements(initialCashMovements);
    setStockMovements(initialStockMovements);
    setStockReceptions(initialStockReceptions);
    setStockCounts(initialStockCounts);
    setCart([]);
    setUiState('READY');

    // L'instantané hors-ligne et la file d'attente vivent dans IndexedDB, pas
    // dans localStorage : sans ça, une réinitialisation laisserait derrière
    // elle des écritures en attente qui repartiraient vers le serveur.
    setPendingMutations([]);
    setPendingFailure(null);
    blockedId.current = null;
    idMap.current = {};
    void idbClear(QUEUE_STORE);
    void idbClear(CACHE_STORE);

    showToast('Données locales effacées — rechargement depuis le serveur', 'info');

    // Sans ce rechargement, l'écran resterait vide jusqu'à la prochaine
    // action : la session vit dans un cookie, pas dans localStorage, donc
    // effacer le local ne déconnecte personne et les données peuvent revenir
    // tout de suite.
    await loadRealData(currentUser?.nom ?? 'Vendeur');
  };

  return (
    <AppContext.Provider
      value={{
        authStatus,
        currentUser,
        currentBusiness,
        registerBusinessAccount,
        justRegisteredShop,
        dismissWelcome: () => setJustRegisteredShop(null),
        loginUser,
        completeCodeLogin,
        logoutUser,
        closeAccount,
        uiState,
        setUiState,
        settings,
        updateSettings,
        updateCashRegisterMode,
        updateSuiviCommercial,
        refreshPlanStatus,
        refreshNow,
        isRefreshing,
        products,
        customers,
        sales,
        expenses,
        cart,
        cashSessions,
        activeCashSession,
        cashMovements,
        stockMovements,
        stockReceptions,
        stockCounts,
        recordStockReception,
        recordStockBreakage,
        recordStockLoss,
        recordStockCount,
        fetchStockCountDetail,
        cancelStockMovement,
        activeTab,
        setActiveTab,
        activeMoreSubTab,
        setActiveMoreSubTab,
        customersDebtorsFilter,
        setCustomersDebtorsFilter,
        customerToFocus,
        focusCustomer,
        clearCustomerFocus,
        newExpenseRequested,
        openNewExpense,
        clearNewExpenseRequest,
        isNewSaleOpen,
        setIsNewSaleOpen,
        isNewProductOpen,
        setIsNewProductOpen,
        attemptNewSale,
        isWriteLocked,
        gateWrite,
        selectedSaleForReceipt,
        setSelectedSaleForReceipt,
        saleSuccessReceipt,
        setSaleSuccessReceipt,
        receiptDeliveries,
        recordReceiptDelivery,
        toastMessage,
        showToast,
        addToCart,
        removeFromCart,
        updateCartQuantity,
        setCartQuantity,
        clearCart,
        cartTotal,
        cartItemCount,
        completeSale,
        cancelSale,
        collectSalePayment,
        assignCustomerToSale,
        addProduct,
        updateProduct,
        deleteProduct,
        findProductByCode,
        addProductCode,
        transferProductCode,
        removeProductCode,
        setPrimaryProductCode,
        addCustomer,
        updateCustomerPhone,
        recordDebtPayment,
        cancelVersement,
        pendingVersements,
        dataVersion,
        openOrder,
        orderToOpen,
        clearOrderToOpen,
        addExpense,
        employees,
        fetchEmployees,
        addEmployee,
        setEmployeeActive,
        setEmployeeCommercial,
        setEmployeeAccess,
        resetEmployeeCode,
        setSaleCommercial,
        mySessions,
        fetchMySessions,
        revokeMySession,
        revokeOtherMySessions,
        openCashRegister,
        closeCashRegister,
        addCashMovement,
        syncPendingOperations,
        toggleOfflineMode,
        clearLocalData,
        pendingMutations,
        isSyncing,
        hasLoadedOnce,
        isOnline,
        pendingFailure,
        dismissPendingFailure,
        lastSyncedCount,
        isSalePending,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
