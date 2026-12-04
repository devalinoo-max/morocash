import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Store,
  Receipt,
  Tag,
  ShoppingBag,
  Monitor,
  FolderTree,
  UserCheck,
  Check,
  AlertTriangle,
  Lock,
  Plus,
  Trash2,
  Download,
  ShieldAlert,
  Smartphone,
  KeyRound,
  Printer,
  ChevronRight,
  HelpCircle,
  Eye,
  Info,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useApp } from '../../context/AppContext';
import { CommerciauxSettings } from './CommerciauxSettings';
import { SettingsDesktopNav } from './SettingsDesktopNav';
import { PrintersSection } from '../printing/PrintersSection';
import { CategoriesManager } from './CategoriesManager';
import { ShopLogoUploader } from './ShopLogoUploader';
import { PushNotificationsSetting } from './PushNotificationsSetting';
import { DefaultPrintFormatSetting } from '../receipts/DefaultPrintFormatSetting';
import {
  ActivityType,
  ReceiptSettings,
  LabelFormat,
  UserRole,
} from '../../types';
import { formatMoney, formatDate } from '../../utils/formatters';
import { DEFAULT_LABEL_VARIANT, LABEL_PALETTES, type LabelVariant } from '../../utils/labelTicket';
import { TEXT_SIZES, textSizeFactor } from '../../utils/receiptPrint';
import { ROLE_LABELS } from '../../data/permissions';
import {
  editableReceiptMessage,
  receiptPhone,
  resolveReceiptMessage,
  toStoredReceiptMessage,
} from '../../utils/receiptHelpers';

/**
 * « 03/10/2026 14:20 · e88bffc » : date du build puis commit déployé. Les
 * constantes n'existent que dans un build Vite (absentes sous Vitest).
 */
const APP_VERSION_LABEL = (() => {
  if (typeof __APP_BUILT_AT__ === 'undefined' || typeof __APP_COMMIT__ === 'undefined') return 'dev';
  const builtAt = new Date(__APP_BUILT_AT__).toLocaleString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
  return `${builtAt} · ${__APP_COMMIT__}`;
})();

// Timezone options
const TIMEZONES = [
  { value: 'Africa/Abidjan', label: 'Abidjan (UTC+0) — Côte d’Ivoire / Sénégal / Mali' },
  { value: 'Africa/Lagos', label: 'Lagos / Cotonou / Niamey (UTC+1)' },
  { value: 'Africa/Douala', label: 'Douala / Libreville / Yaoundé (UTC+1)' },
  { value: 'Africa/Kinshasa', label: 'Kinshasa (UTC+1)' },
  { value: 'Africa/Casablanca', label: 'Casablanca (UTC+1)' },
  { value: 'Africa/Dakar', label: 'Dakar (UTC+0)' },
  { value: 'Africa/Ouagadougou', label: 'Ouagadougou (UTC+0)' },
  { value: 'Africa/Brazzaville', label: 'Brazzaville (UTC+1)' },
];

export const SettingsPage: React.FC = () => {
  const {
    settings,
    updateSettings,
    updateCashRegisterMode,
    products,
    expenses,
    showToast,
    sales,
    customers,
    closeAccount,
    mySessions,
    fetchMySessions,
    revokeMySession,
    revokeOtherMySessions,
  } = useApp();

  const isOwner = settings.role === 'OWNER';
  const isSeller = settings.role === 'SELLER';
  const isAccountant = settings.role === 'ACCOUNTANT';

  // Navigation anchors based on user role (Section 10)
  // Propriétaire: all 7 sections
  // Vendeur: only "Mon compte"
  // Comptable: "Mon compte" and "Mes catégories"
  const allSections = [
    { id: 'boutique', label: 'Ma boutique', desc: 'Nom, logo, téléphone, adresse', icon: Store, allowedRoles: ['OWNER'] },
    { id: 'recus', label: 'Mes reçus', desc: 'Ce qui s’affiche sur tes reçus', icon: Receipt, allowedRoles: ['OWNER'] },
    { id: 'etiquettes', label: 'Mes étiquettes', desc: 'Format et couleur', icon: Tag, allowedRoles: ['OWNER'] },
    { id: 'imprimantes', label: 'Imprimantes', desc: 'Imprimante de cet appareil', icon: Printer, allowedRoles: ['OWNER', 'SELLER', 'ACCOUNTANT'] },
    { id: 'vente', label: 'Ventes et caisse', desc: 'Remises, stock, caisse, commerciaux', icon: ShoppingBag, allowedRoles: ['OWNER'] },
    { id: 'affichage', label: 'Mon affichage', desc: 'Ce que tu vois à l’accueil', icon: Monitor, allowedRoles: ['OWNER'] },
    { id: 'categories', label: 'Mes catégories', desc: 'Produits et dépenses', icon: FolderTree, allowedRoles: ['OWNER', 'ACCOUNTANT'] },
    { id: 'compte', label: 'Mon compte', desc: 'Nom, mot de passe, appareils', icon: UserCheck, allowedRoles: ['OWNER', 'SELLER', 'ACCOUNTANT'] },
  ];

  const visibleSections = useMemo(() => {
    return allSections.filter((s) => s.allowedRoles.includes(settings.role));
  }, [settings.role]);

  const [activeSection, setActiveSection] = useState<string>(
    visibleSections.find((s) => s.id !== 'imprimantes')?.id || 'compte'
  );

  // Transient saved notifications per field ID (2-second timer)
  const [savedBadges, setSavedBadges] = useState<Record<string, boolean>>({});
  const timeoutRefs = useRef<Record<string, NodeJS.Timeout>>({});

  const triggerSavedFeedback = (fieldKey: string) => {
    if (timeoutRefs.current[fieldKey]) {
      clearTimeout(timeoutRefs.current[fieldKey]);
    }
    setSavedBadges((prev) => ({ ...prev, [fieldKey]: true }));
    timeoutRefs.current[fieldKey] = setTimeout(() => {
      setSavedBadges((prev) => ({ ...prev, [fieldKey]: false }));
    }, 2000);
  };

  // Generic handler for auto-saving on blur / change
  const handleFieldSave = (key: keyof typeof settings, value: any, fieldKey: string) => {
    updateSettings({ [key]: value });
    triggerSavedFeedback(fieldKey);
  };

  // Contrairement à handleFieldSave (purement local), le mode de caisse est
  // réellement persisté côté serveur (createOrder/createManualMovement en
  // dépendent) — le badge "enregistré" n'apparaît qu'après confirmation.
  const handleCashRegisterModeSave = async (mode: 'LIBRE' | 'STRICT') => {
    const success = await updateCashRegisterMode(mode);
    if (success) {
      triggerSavedFeedback('cashRegisterMode');
    }
  };

  // Nested receipt settings helper
  const handleReceiptFieldSave = (field: keyof ReceiptSettings, value: any) => {
    const current = settings.receiptSettings || {
      showLogo: true,
      showShopName: true,
      showPhone: true,
      showAddress: false,
      showSellerName: true,
      showCustomerName: true,
      showQrCode: true,
      showMessage: true,
      showWatermark: true,
      defaultFormat: 'TEXT',
      prefix: 'CMD',
    };
    const updated = { ...current, [field]: value };
    updateSettings({ receiptSettings: updated });
    triggerSavedFeedback(`receipt_${field}`);
  };

  // Nested label settings helper
  const handleLabelFieldSave = (field: string, value: any) => {
    const current = settings.labelSettings || {
      format: '24_63x34',
      champs: ['nom', 'prix', 'code', 'boutique'],
      tailleTexte: 'NORMAL',
      typeCode: 'QR',
      traitsDecoupe: true,
    };
    const updated = { ...current, [field]: value };
    updateSettings({ labelSettings: updated });
    triggerSavedFeedback(`label_${field}`);
  };

  // Activity type confirmation modal state
  const [pendingActivityType, setPendingActivityType] = useState<ActivityType | null>(null);

  // Les catégories ne sont plus gérées ici. Elles vivent côté serveur et
  // s'éditent dans <CategoriesManager /> : une seule page pour les produits et
  // les dépenses, avec le nombre d'éléments qui utilisent chacune. L'ancienne
  // liste, purement locale, ne modifiait rien au catalogue réel — renommer une
  // catégorie ici ne renommait rien pour personne.

  // Mes appareils connectés — sessions réelles (voir AppContext.mySessions)
  useEffect(() => {
    fetchMySessions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const describeSession = (ua: string | null): string => {
    if (!ua) return 'Appareil inconnu';
    let os = 'Ordinateur';
    if (/Android/i.test(ua)) os = 'Android';
    else if (/iPhone|iPad|iOS/i.test(ua)) os = 'iPhone / iPad';
    else if (/Windows/i.test(ua)) os = 'Windows';
    else if (/Macintosh|Mac OS/i.test(ua)) os = 'Mac';
    else if (/Linux/i.test(ua)) os = 'Linux';
    let browser = '';
    if (/Edg/i.test(ua)) browser = 'Edge';
    else if (/Chrome/i.test(ua)) browser = 'Chrome';
    else if (/Firefox/i.test(ua)) browser = 'Firefox';
    else if (/Safari/i.test(ua)) browser = 'Safari';
    return browser ? `${os} · ${browser}` : os;
  };

  // PIN code change state
  const [pinCurrent, setPinCurrent] = useState('');
  const [pinNew, setPinNew] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');
  const [pinSuccess, setPinSuccess] = useState(false);

  const handleSavePin = (e: React.FormEvent) => {
    e.preventDefault();
    if (pinCurrent !== settings.pinCode) {
      showToast('Ancien mot de passe incorrect', 'error');
      return;
    }
    if (pinNew.length !== 6) {
      showToast('Le nouveau mot de passe doit comporter exactement 6 chiffres', 'error');
      return;
    }
    if (pinNew !== pinConfirm) {
      showToast('La confirmation ne correspond pas', 'error');
      return;
    }
    updateSettings({ pinCode: pinNew });
    setPinCurrent('');
    setPinNew('');
    setPinConfirm('');
    setPinSuccess(true);
    setTimeout(() => setPinSuccess(false), 3000);
    showToast('Mot de passe mis à jour avec succès', 'success');
  };

  // Delete account confirmation steps
  const [deleteStep, setDeleteStep] = useState<0 | 1 | 2>(0);
  const [deleteConfirmationText, setDeleteConfirmationText] = useState('');
  const [isClosingAccount, setIsClosingAccount] = useState(false);

  const handleConfirmCloseAccount = async () => {
    setIsClosingAccount(true);
    const success = await closeAccount();
    setIsClosingAccount(false);
    if (success) {
      setDeleteStep(0);
      setDeleteConfirmationText('');
    }
  };

  // Export full data (JSON + CSV)
  const handleExportAllData = () => {
    const fullBackup = {
      exportDate: new Date().toISOString(),
      shop: settings,
      sales,
      products,
      customers,
      expenses,
    };
    const blob = new Blob([JSON.stringify(fullBackup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `morocash_sauvegarde_${settings.shopName.replace(/\s+/g, '_')}_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('Téléchargement de la sauvegarde lancé', 'success');
  };

  // Sur téléphone, la liste des rubriques s'affiche d'abord ; on n'entre dans
  // une rubrique qu'en la touchant. Sur ordinateur, liste et rubrique sont
  // côte à côte et cet état ne sert pas.
  const [mobileOpen, setMobileOpen] = useState(false);

  const openSection = (sectionId: string, focus?: string) => {
    setActiveSection(sectionId);
    setMobileOpen(true);
    // La rubrique s'ouvre par son début, pas au milieu de la précédente.
    requestAnimationFrame(() => {
      document.getElementById('settings-page')?.scrollIntoView({ block: 'start' });
    });
    // Recherche : on amène la ligne trouvée à l'écran et on la fait briller.
    if (focus) {
      window.setTimeout(() => {
        const zone = document.getElementById(`section-${sectionId}`);
        const cible = [...(zone?.querySelectorAll<HTMLElement>('label, h3, h4, p, span') ?? [])].find((el) =>
          el.textContent?.includes(focus)
        );
        const ligne = (cible?.closest('.mc-setting-row') as HTMLElement | null) ?? cible?.parentElement ?? null;
        if (!ligne) return;
        ligne.scrollIntoView({ block: 'center', behavior: 'smooth' });
        ligne.classList.remove('mc-setting-flash');
        void ligne.offsetWidth;
        ligne.classList.add('mc-setting-flash');
      }, 120);
    }
  };

  // Inline "Enregistré" badge component
  const SavedBadge: React.FC<{ fieldKey: string }> = ({ fieldKey }) => {
    if (!savedBadges[fieldKey]) return null;
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200/80 animate-in fade-in zoom-in-95 duration-150 shrink-0">
        <Check className="w-3 h-3 text-emerald-600 stroke-[3]" />
        <span>Enregistré</span>
      </span>
    );
  };

  return (
    <div id="settings-page" className="w-full max-w-7xl mx-auto md:px-2 lg:px-4 md:py-4 space-y-4 md:space-y-6 font-jakarta text-mc-ink scroll-mt-4">
      {/* En-tête. Sur téléphone le titre est déjà dans la barre haute. */}
      <div className={`${mobileOpen ? 'hidden lg:block' : ''}`}>
        <div className="hidden md:flex items-center gap-3">
          <h1 className="text-[28px] font-extrabold tracking-tight leading-tight">Réglages</h1>
          <span className="text-[12px] font-bold px-3 py-1 rounded-full bg-mc-primary-tint text-mc-primary-dark">
            {ROLE_LABELS[settings.role] ?? 'Vendeur'}
          </span>
          {process.env.NODE_ENV !== 'production' && (
            <span className="text-[12px] text-[#B45309] font-bold bg-mc-warning-bg px-3 py-1 rounded-full">
              Environnement de dev
            </span>
          )}
        </div>
        <p className="text-[14px] text-mc-soft flex items-center gap-1.5">
          <Check className="w-4 h-4 text-mc-success shrink-0" />
          Tout s’enregistre tout seul, dès que tu changes quelque chose.
        </p>
      </div>

      {/* Une seule rubrique à l'écran à la fois.
          Ordinateur : la liste à gauche, la rubrique choisie à droite.
          Téléphone : d'abord la liste, puis la rubrique avec un retour en haut. */}
      <div className="flex flex-col lg:flex-row items-start gap-4 lg:gap-6">
        <nav
          aria-label="Rubriques des réglages"
          className={`${mobileOpen ? 'hidden' : 'block'} lg:hidden w-full`}
        >
          <div className="p-2 bg-white rounded-mc border border-mc-line shadow-mc-card space-y-1">
            {visibleSections.map((sec) => {
              const Icon = sec.icon;
              const isActive = activeSection === sec.id;
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => openSection(sec.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`relative w-full min-h-[60px] flex items-center gap-3 px-3 py-2.5 rounded-2xl text-left cursor-pointer transition-colors active:scale-[0.99] ${
                    isActive ? 'lg:text-white' : 'hover:bg-mc-bg'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="reglages-pastille"
                      transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                      className="hidden lg:block absolute inset-0 rounded-2xl bg-mc-primary"
                    />
                  )}
                  <span
                    className={`relative z-10 w-10 h-10 rounded-full flex items-center justify-center shrink-0 bg-mc-primary-tint text-mc-primary ${
                      isActive ? 'lg:bg-white/20 lg:text-white' : ''
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                  </span>
                  <span className="relative z-10 flex-1 min-w-0">
                    <span className="block text-[16px] lg:text-[14px] font-bold truncate">{sec.label}</span>
                    <span
                      className={`block text-[12px] truncate text-mc-soft ${isActive ? 'lg:text-white/75' : ''}`}
                    >
                      {sec.desc}
                    </span>
                  </span>
                  <ChevronRight
                    className={`relative z-10 w-5 h-5 shrink-0 text-mc-soft ${isActive ? 'lg:text-white/70' : ''}`}
                  />
                </button>
              );
            })}
          </div>
        </nav>

        {/* Ordinateur : menu court groupé par thème, avec recherche */}
        <SettingsDesktopNav sections={visibleSections} active={activeSection} onOpen={openSection} />

        {/* La rubrique ouverte */}
        <div className={`${mobileOpen ? 'block' : 'hidden'} lg:block flex-1 w-full min-w-0 space-y-4`}>
          {/* Retour à la liste — téléphone seulement */}
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="lg:hidden inline-flex items-center gap-1.5 h-11 pr-4 pl-2 -ml-2 rounded-full text-[16px] font-bold text-mc-primary cursor-pointer active:scale-[0.97]"
          >
            <ChevronRight className="w-5 h-5 rotate-180" />
            <span>Tous les réglages</span>
          </button>
          {/* ========================================================================= */}
          {/* SECTION 1: MA BOUTIQUE (OWNER ONLY) */}
          {/* ========================================================================= */}
          {isOwner && activeSection === 'boutique' && (
            <section
              id="section-boutique"
              className="bg-white rounded-mc border border-mc-line p-4 md:p-8 shadow-mc-card space-y-6"
            >
              <div className="flex items-center justify-between pb-4 border-b border-mc-line">
                <div className="flex items-center gap-2.5">
                  <div className="w-11 h-11 rounded-full bg-mc-primary-tint text-mc-primary flex items-center justify-center shrink-0">
                    <Store className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-[20px] font-extrabold text-mc-ink">Ma boutique</h2>
                    <p className="text-[12px] text-mc-soft font-medium">Nom, logo et coordonnées de ta boutique</p>
                  </div>
                </div>
              </div>

              {/* 1. Logo uploader */}
              <div className="space-y-2">
                <label className="text-[14px] font-semibold text-mc-ink block">Logo de la boutique</label>
                <ShopLogoUploader
                  logoUrl={settings.logoUrl}
                  logoTransparentUrl={settings.logoTransparentUrl}
                  shopName={settings.shopName}
                  onLogoChange={(newLogoUrl, newTransparentUrl) => {
                    updateSettings({
                      logoUrl: newLogoUrl,
                      logoTransparentUrl: newTransparentUrl,
                    });
                    triggerSavedFeedback('shop_logo');
                  }}
                />
                <SavedBadge fieldKey="shop_logo" />
              </div>

              {/* 2. Nom de la boutique */}
              <div className="space-y-1.5 pt-2">
                <div className="flex items-center justify-between">
                  <label className="text-[14px] font-semibold text-mc-ink">
                    Nom de la boutique <span className="text-rose-500">*</span>
                  </label>
                  <SavedBadge fieldKey="shopName" />
                </div>
                <input
                  type="text"
                  defaultValue={settings.shopName}
                  onBlur={(e) => handleFieldSave('shopName', e.target.value.trim() || 'Ma Boutique', 'shopName')}
                  placeholder="Ex: Boutique Étoile d’Afrique"
                  className="w-full h-12 px-4 rounded-2xl border border-mc-line bg-white text-mc-ink text-[16px] md:text-[14px] focus:ring-2 focus:ring-mc-primary focus:border-mc-primary outline-hidden font-medium"
                />
              </div>

              {/* 3. Type d'activité */}
              <div className="space-y-2 pt-2">
                <div className="flex items-center justify-between">
                  <label className="text-[14px] font-semibold text-mc-ink">Type d'activité</label>
                  <SavedBadge fieldKey="activityType" />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {[
                    {
                      type: 'COMMERCE' as ActivityType,
                      title: 'Commerce',
                      desc: 'Tu vends des produits que tu stockes',
                    },
                    {
                      type: 'SERVICES' as ActivityType,
                      title: 'Services',
                      desc: 'Tu vends ton travail, sans stock',
                    },
                    {
                      type: 'MIXTE' as ActivityType,
                      title: 'Les deux',
                      desc: 'Tu vends des produits et des services',
                    },
                  ].map((item) => {
                    const isSelected = settings.activityType === item.type;
                    return (
                      <button
                        key={item.type}
                        type="button"
                        onClick={() => {
                          if (item.type === 'SERVICES' && settings.activityType !== 'SERVICES') {
                            setPendingActivityType('SERVICES');
                          } else {
                            handleFieldSave('activityType', item.type, 'activityType');
                          }
                        }}
                        className={`p-4 rounded-2xl border text-left transition-all cursor-pointer ${
                          isSelected
                            ? 'border-mc-primary bg-mc-primary-tint/60 ring-2 ring-mc-primary/20'
                            : 'border-mc-line hover:border-slate-300 bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className={`text-sm font-bold ${isSelected ? 'text-mc-primary-dark' : 'text-mc-ink'}`}>
                            {item.title}
                          </span>
                          {isSelected && <Check className="w-4 h-4 text-mc-primary" />}
                        </div>
                        <p className="text-[12px] text-mc-soft mt-1 leading-relaxed">{item.desc}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 4. Ville, Téléphone, WhatsApp, Adresse */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                {/* Ville ou quartier */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-[14px] font-semibold text-mc-ink">Ville ou quartier</label>
                    <SavedBadge fieldKey="city" />
                  </div>
                  <input
                    type="text"
                    defaultValue={settings.city}
                    onBlur={(e) => handleFieldSave('city', e.target.value.trim(), 'city')}
                    placeholder="Ex: Abidjan (Cocody)"
                    className="w-full h-12 px-4 rounded-2xl border border-mc-line bg-white text-mc-ink text-[16px] md:text-[14px] focus:ring-2 focus:ring-mc-primary focus:border-mc-primary outline-hidden font-medium"
                  />
                </div>

                {/* Téléphone (reçus) */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-[14px] font-semibold text-mc-ink">
                      Numéro de téléphone <span className="text-[12px] text-mc-soft font-normal">(sur les reçus)</span>
                    </label>
                    <SavedBadge fieldKey="telephone" />
                  </div>
                  <input
                    type="tel"
                    defaultValue={settings.telephone}
                    onBlur={(e) => {
                      const val = e.target.value.trim();
                      handleFieldSave('telephone', val, 'telephone');
                      handleFieldSave('ownerPhone', val, 'ownerPhone');
                    }}
                    placeholder="Ex: +225 07 08 09 10 11"
                    className="w-full h-12 px-4 rounded-2xl border border-mc-line bg-white text-mc-ink text-[16px] md:text-[14px] focus:ring-2 focus:ring-mc-primary focus:border-mc-primary outline-hidden font-medium"
                  />
                </div>

                {/* WhatsApp */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-[14px] font-semibold text-mc-ink">
                      Numéro WhatsApp <span className="text-[12px] text-mc-soft font-normal">(si différent)</span>
                    </label>
                    <SavedBadge fieldKey="whatsapp" />
                  </div>
                  <input
                    type="tel"
                    defaultValue={settings.whatsapp || ''}
                    onBlur={(e) => handleFieldSave('whatsapp', e.target.value.trim(), 'whatsapp')}
                    placeholder="Ex: +225 05 06 07 08 09"
                    className="w-full h-12 px-4 rounded-2xl border border-mc-line bg-white text-mc-ink text-[16px] md:text-[14px] focus:ring-2 focus:ring-mc-primary focus:border-mc-primary outline-hidden font-medium"
                  />
                </div>

                {/* Adresse */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-[14px] font-semibold text-mc-ink">
                      Adresse <span className="text-[12px] text-mc-soft font-normal">(facultatif, sur les reçus)</span>
                    </label>
                    <SavedBadge fieldKey="adresse" />
                  </div>
                  <input
                    type="text"
                    defaultValue={settings.adresse || ''}
                    onBlur={(e) => handleFieldSave('adresse', e.target.value.trim(), 'adresse')}
                    placeholder="Ex: Rue des Jardins, en face de la pharmacie"
                    className="w-full h-12 px-4 rounded-2xl border border-mc-line bg-white text-mc-ink text-[16px] md:text-[14px] focus:ring-2 focus:ring-mc-primary focus:border-mc-primary outline-hidden font-medium"
                  />
                </div>
              </div>

              {/* 5. Devise (grisée) & Fuseau horaire */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                    <span>Devise</span>
                    <span className="text-[12px] text-mc-soft font-normal">(non modifiable)</span>
                  </label>
                  <input
                    type="text"
                    value="Franc CFA (FCFA)"
                    disabled
                    className="w-full px-4 py-2.5 rounded-xl border border-mc-line bg-slate-100 text-mc-soft text-sm font-bold cursor-not-allowed"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-[14px] font-semibold text-mc-ink">Fuseau horaire</label>
                    <SavedBadge fieldKey="fuseauHoraire" />
                  </div>
                  <select
                    defaultValue={settings.fuseauHoraire || 'Africa/Abidjan'}
                    onChange={(e) => handleFieldSave('fuseauHoraire', e.target.value, 'fuseauHoraire')}
                    className="w-full h-12 px-4 rounded-2xl border border-mc-line bg-white text-mc-ink text-[16px] md:text-[14px] focus:ring-2 focus:ring-mc-primary focus:border-mc-primary outline-hidden font-medium"
                  >
                    {TIMEZONES.map((tz) => (
                      <option key={tz.value} value={tz.value}>
                        {tz.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </section>
          )}

          {/* ========================================================================= */}
          {/* SECTION 2: MES REÇUS (OWNER ONLY) */}
          {/* ========================================================================= */}
          {isOwner && activeSection === 'recus' && (
            <section
              id="section-recus"
              className="bg-white rounded-mc border border-mc-line p-4 md:p-8 shadow-mc-card space-y-6"
            >
              <div className="flex items-center justify-between pb-4 border-b border-mc-line">
                <div className="flex items-center gap-2.5">
                  <div className="w-11 h-11 rounded-full bg-mc-primary-tint text-mc-primary flex items-center justify-center shrink-0">
                    <Receipt className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-[20px] font-extrabold text-mc-ink">Mes reçus</h2>
                    <p className="text-[12px] text-mc-soft font-medium">Contenu imprimé et partagé aux clients après chaque vente</p>
                  </div>
                </div>
              </div>

              {/* Message personnalisé */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-[14px] font-semibold text-mc-ink">
                    Message personnalisé <span className="text-[12px] text-mc-soft font-normal">(en bas de chaque reçu)</span>
                  </label>
                  <SavedBadge fieldKey="receiptMessage" />
                </div>
                <input
                  type="text"
                  key={`receipt-message-${settings.shopName}`}
                  defaultValue={editableReceiptMessage(settings)}
                  onBlur={(e) =>
                    handleFieldSave(
                      'receiptMessage',
                      toStoredReceiptMessage(e.target.value, settings.shopName),
                      'receiptMessage'
                    )
                  }
                  placeholder={`Ex: Merci pour votre confiance ! À bientôt chez ${settings.shopName || 'ma boutique'}.`}
                  className="w-full h-12 px-4 rounded-2xl border border-mc-line bg-white text-mc-ink text-[16px] md:text-[14px] focus:ring-2 focus:ring-mc-primary focus:border-mc-primary outline-hidden font-medium"
                />
              </div>

              {/* Notes libres : autant de lignes que le commerçant veut, sous le
                  message. Nota bene, conditions d'échange, garantie, mentions
                  légales — chacune s'imprime sur sa propre ligne. */}
              <ReceiptNotesEditor
                notes={settings.receiptNotes ?? []}
                shopName={settings.shopName}
                onChange={(notes) => handleFieldSave('receiptNotes', notes, 'receiptNotes')}
                saved={<SavedBadge fieldKey="receiptNotes" />}
              />

              {/* Ce qui apparaît sur le reçu + Aperçu en direct */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-2">
                {/* Left: Toggles */}
                <div className="lg:col-span-7 space-y-3">
                  <label className="text-xs font-bold text-slate-700 block mb-2">
                    Éléments affichés sur le reçu
                  </label>

                  {[
                    { key: 'showLogo' as keyof ReceiptSettings, label: 'Logo de la boutique' },
                    { key: 'showShopName' as keyof ReceiptSettings, label: 'Nom de la boutique' },
                    { key: 'showPhone' as keyof ReceiptSettings, label: 'Numéro de téléphone' },
                    { key: 'showAddress' as keyof ReceiptSettings, label: 'Adresse physique' },
                    { key: 'showSellerName' as keyof ReceiptSettings, label: 'Nom du vendeur' },
                    { key: 'showCustomerName' as keyof ReceiptSettings, label: 'Nom du client' },
                    { key: 'showQrCode' as keyof ReceiptSettings, label: 'QR code du numéro de commande' },
                    { key: 'showMessage' as keyof ReceiptSettings, label: 'Message personnalisé' },
                    { key: 'showWatermark' as keyof ReceiptSettings, label: 'Mention "Reçu généré avec MoroCash"' },
                  ].map((item) => {
                    const isChecked = settings.receiptSettings ? settings.receiptSettings[item.key] !== false : true;
                    return (
                      <label
                        key={item.key}
                        className="flex items-center justify-between gap-3 min-h-[52px] px-4 py-2.5 rounded-2xl border border-mc-line hover:bg-mc-bg/60 cursor-pointer transition-colors"
                      >
                        <span className="text-[14px] font-semibold text-mc-ink">{item.label}</span>
                        <div className="flex items-center gap-2">
                          <SavedBadge fieldKey={`receipt_${item.key}`} />
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={(e) => handleReceiptFieldSave(item.key, e.target.checked)}
                            className="mc-switch"
                          />
                        </div>
                      </label>
                    );
                  })}

                  {/* Texte du reçu imprimé : taille et graisse */}
                  <div className="pt-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-[14px] font-semibold text-mc-ink">Taille du texte</label>
                      <SavedBadge fieldKey="receipt_tailleTexte" />
                    </div>
                    <div className="grid grid-cols-4 gap-2 p-1 bg-slate-100 rounded-xl">
                      {TEXT_SIZES.map((t) => {
                        const isSel = (settings.receiptSettings?.tailleTexte || 'NORMAL') === t.id;
                        return (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => handleReceiptFieldSave('tailleTexte', t.id)}
                            className={`py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                              isSel ? 'bg-white text-mc-ink shadow-xs' : 'text-slate-600 hover:text-mc-ink'
                            }`}
                          >
                            {t.label}
                          </button>
                        );
                      })}
                    </div>
                    <label className="flex items-center justify-between gap-3 min-h-[52px] px-4 py-2.5 rounded-2xl border border-mc-line hover:bg-mc-bg/60 cursor-pointer transition-colors">
                      <span className="text-[14px] font-semibold text-mc-ink">Texte en gras</span>
                      <div className="flex items-center gap-2">
                        <SavedBadge fieldKey="receipt_texteGras" />
                        <input
                          type="checkbox"
                          checked={settings.receiptSettings?.texteGras === true}
                          onChange={(e) => handleReceiptFieldSave('texteGras', e.target.checked)}
                          className="mc-switch"
                        />
                      </div>
                    </label>
                    <p className="text-[11px] text-mc-soft">
                      S'applique au reçu imprimé et au PDF. Utile si l'imprimante imprime pâle.
                    </p>
                  </div>
                </div>

                {/* Right: Live mini receipt preview */}
                <div className="lg:col-span-5 bg-slate-50 p-4 rounded-2xl border border-mc-line flex flex-col justify-between">
                  <div className="space-y-3">
                    <span className="text-[11px] font-extrabold text-slate-400 uppercase tracking-wider block">
                      Aperçu en direct
                    </span>

                    <div
                      className={`bg-white p-4 rounded-xl border border-mc-line shadow-xs font-mono text-[11px] text-mc-ink space-y-2.5 ${
                        settings.receiptSettings?.texteGras ? 'font-bold' : ''
                      }`}
                      style={{ zoom: textSizeFactor(settings.receiptSettings?.tailleTexte) }}
                    >
                      {/* Logo & header */}
                      <div className="text-center pb-2 border-b border-dashed border-mc-line">
                        {settings.receiptSettings?.showLogo !== false && (
                          <div className="w-8 h-8 mx-auto mb-1 rounded bg-mc-ink text-white flex items-center justify-center overflow-hidden">
                            {settings.logoUrl ? (
                              <img src={settings.logoUrl} alt="Logo" className="w-full h-full object-contain" referrerPolicy="no-referrer" />
                            ) : (
                              <Store className="w-4 h-4" />
                            )}
                          </div>
                        )}
                        {settings.receiptSettings?.showShopName !== false && (
                          <div className="font-extrabold text-xs uppercase font-sans">{settings.shopName}</div>
                        )}
                        {settings.receiptSettings?.showAddress && settings.adresse && (
                          <div className="text-[10px] text-slate-400 font-sans">{settings.adresse}</div>
                        )}
                        {settings.receiptSettings?.showPhone !== false && (
                          <div className="text-[10px] text-mc-soft font-sans">
                            Tel : {receiptPhone(settings) || '—'}
                          </div>
                        )}
                      </div>

                      {/* Meta */}
                      <div className="space-y-1 text-[10.5px] pb-2 border-b border-dashed border-mc-line">
                        <div className="flex justify-between">
                          <span className="text-slate-400">N° :</span>
                          <span className="font-bold">{settings.receiptSettings?.prefix || 'CMD'}-2026-0042</span>
                        </div>
                        {settings.receiptSettings?.showCustomerName !== false && (
                          <div className="flex justify-between">
                            <span className="text-slate-400">Client :</span>
                            <span className="font-bold">Awa Diallo</span>
                          </div>
                        )}
                        {settings.receiptSettings?.showSellerName !== false && (
                          <div className="flex justify-between">
                            <span className="text-slate-400">Vendeur :</span>
                            <span>{settings.ownerName || 'Vendeur'}</span>
                          </div>
                        )}
                      </div>

                      {/* Items */}
                      <div className="space-y-1 text-[10.5px] pb-2 border-b border-dashed border-mc-line">
                        <div className="flex justify-between">
                          <span>1x Riz Parfumé 5kg</span>
                          <span className="font-bold">4 500 F</span>
                        </div>
                        <div className="flex justify-between font-bold text-xs pt-1 border-t border-slate-100">
                          <span>TOTAL PAYÉ</span>
                          <span className="text-mc-primary font-sans">4 500 FCFA</span>
                        </div>
                      </div>

                      {/* Custom msg */}
                      {settings.receiptSettings?.showMessage !== false && resolveReceiptMessage(settings) && (
                        <div className="text-center italic text-[10px] text-slate-400 font-sans">
                          "{resolveReceiptMessage(settings)}"
                        </div>
                      )}

                      {/* Watermark */}
                      {settings.receiptSettings?.showWatermark !== false && (
                        <div className="text-center text-[9px] text-slate-400 font-sans">
                          Reçu généré avec MoroCash
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Format d'envoi par défaut & Préfixe numérotation */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-4 border-t border-slate-100">
                {/* Format d'envoi */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-[14px] font-semibold text-mc-ink">Format d'envoi par défaut</label>
                    <SavedBadge fieldKey="receipt_defaultFormat" />
                  </div>
                  <div className="grid grid-cols-3 gap-2 p-1 bg-slate-100 rounded-xl">
                    {(['TEXT', 'IMAGE', 'PDF'] as const).map((fmt) => {
                      const isSel = (settings.receiptSettings?.defaultFormat || 'TEXT') === fmt;
                      return (
                        <button
                          key={fmt}
                          type="button"
                          onClick={() => handleReceiptFieldSave('defaultFormat', fmt)}
                          className={`py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                            isSel ? 'bg-white text-mc-ink shadow-xs' : 'text-slate-600 hover:text-mc-ink'
                          }`}
                        >
                          {fmt === 'TEXT' ? 'Texte' : fmt === 'IMAGE' ? 'Image' : 'PDF'}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Préfixe numérotation */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-[14px] font-semibold text-mc-ink">Numérotation des commandes</label>
                    <SavedBadge fieldKey="receipt_prefix" />
                  </div>
                  <div className="flex items-center gap-3">
                    <input
                      type="text"
                      defaultValue={settings.receiptSettings?.prefix || 'CMD'}
                      onBlur={(e) => handleReceiptFieldSave('prefix', e.target.value.trim().toUpperCase() || 'CMD')}
                      maxLength={6}
                      className="w-28 px-3 py-2 rounded-xl border border-mc-line bg-white text-mc-ink text-sm font-mono font-bold uppercase focus:ring-2 focus:ring-mc-primary"
                    />
                    <span className="text-xs text-mc-soft">
                      Prochain numéro : <strong className="text-mc-ink font-mono">{settings.receiptSettings?.prefix || 'CMD'}-2026-0043</strong>
                    </span>
                  </div>
                </div>
              </div>

              {/* Format d'impression par défaut */}
              <div className="space-y-2 pt-4 border-t border-slate-100">
                <div className="flex items-center justify-between">
                  <label className="text-[14px] font-semibold text-mc-ink">Format d'impression par défaut</label>
                  <SavedBadge fieldKey="receipt_formatImpression" />
                </div>
                <DefaultPrintFormatSetting onSaved={() => triggerSavedFeedback('receipt_formatImpression')} />
              </div>
            </section>
          )}

          {/* ========================================================================= */}
          {/* SECTION 3: MES ÉTIQUETTES (OWNER ONLY) */}
          {/* ========================================================================= */}
          {isOwner && activeSection === 'etiquettes' && (
            <section
              id="section-etiquettes"
              className="bg-white rounded-mc border border-mc-line p-4 md:p-8 shadow-mc-card space-y-6"
            >
              <div className="flex items-center justify-between pb-4 border-b border-mc-line">
                <div className="flex items-center gap-2.5">
                  <div className="w-11 h-11 rounded-full bg-mc-primary-tint text-mc-primary flex items-center justify-center shrink-0">
                    <Tag className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-[20px] font-extrabold text-mc-ink">Mes étiquettes</h2>
                    <p className="text-[12px] text-mc-soft font-medium">Réglages par défaut mémorisés pour l'impression de codes-barres</p>
                  </div>
                </div>
              </div>

              {/* Format de planche par défaut */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-[14px] font-semibold text-mc-ink">Format de planche par défaut</label>
                  <SavedBadge fieldKey="label_format" />
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {[
                    { id: '24_63x34' as LabelFormat, name: 'A4 • 24 étiquettes (63.5 × 33.9 mm)' },
                    { id: '21_70x42' as LabelFormat, name: 'A4 • 21 étiquettes (70 × 42.4 mm)' },
                    { id: '12_105x48' as LabelFormat, name: 'A4 • 12 étiquettes (105 × 48 mm)' },
                    { id: '65_38x21' as LabelFormat, name: 'A4 • 65 petites (38 × 21.2 mm)' },
                    { id: 'thermal_58' as LabelFormat, name: 'Thermique continue (58 mm)' },
                  ].map((f) => {
                    const isSel = (settings.labelSettings?.format || '24_63x34') === f.id;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => handleLabelFieldSave('format', f.id)}
                        className={`p-3 rounded-xl border text-left text-xs font-bold transition-all cursor-pointer ${
                          isSel
                            ? 'border-mc-primary bg-mc-primary-tint/60 text-mc-primary-dark ring-2 ring-mc-primary/20'
                            : 'border-mc-line bg-white text-slate-700 hover:border-slate-300'
                        }`}
                      >
                        {f.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Couleur du ticket */}
              <div className="space-y-2 pt-2">
                <div className="flex items-center justify-between">
                  <label className="text-[14px] font-semibold text-mc-ink">Couleur de l'étiquette</label>
                  <SavedBadge fieldKey="label_variante" />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {[
                    { id: 'claire' as LabelVariant, name: 'Claire', desc: 'Fond blanc, contour indigo' },
                    { id: 'couleur' as LabelVariant, name: 'Pleine couleur', desc: 'Fond indigo, texte blanc' },
                  ].map((v) => {
                    const isSel = (settings.labelSettings?.variante || DEFAULT_LABEL_VARIANT) === v.id;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => handleLabelFieldSave('variante', v.id)}
                        className={`p-3 rounded-xl border text-left text-xs transition-all cursor-pointer flex items-center gap-3 ${
                          isSel
                            ? 'border-mc-primary bg-mc-primary-tint/60 ring-2 ring-mc-primary/20'
                            : 'border-mc-line bg-white hover:border-slate-300'
                        }`}
                      >
                        <span
                          className="w-7 h-7 rounded-md shrink-0"
                          style={{ background: LABEL_PALETTES[v.id].paper, border: `2px solid ${LABEL_PALETTES[v.id].stroke}` }}
                          aria-hidden="true"
                        />
                        <span>
                          <span className="flex items-center gap-1.5 font-bold text-mc-ink">
                            {v.name}
                            {v.id === DEFAULT_LABEL_VARIANT && (
                              <span className="text-[10px] font-bold text-mc-primary bg-mc-primary-tint px-1.5 py-0.5 rounded">
                                Recommandée
                              </span>
                            )}
                          </span>
                          <span className="block text-[11px] text-mc-soft">{v.desc}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Bouton imprimer page d'essai */}
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => {
                    showToast("Génération d'une page d'essai d'étiquettes...", 'info');
                    window.print();
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-mc-ink hover:bg-[#1E2140] text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>Imprimer une page d'essai</span>
                </button>
              </div>
            </section>
          )}

          {/* ========================================================================= */}
          {/* SECTION 4: MA FAÇON DE VENDRE (OWNER ONLY) */}
          {/* ========================================================================= */}
          {activeSection === 'imprimantes' && (
            <section
              id="section-imprimantes"
              className="bg-white rounded-mc border border-mc-line p-4 md:p-8 shadow-mc-card"
            >
              <PrintersSection />
            </section>
          )}

          {isOwner && activeSection === 'vente' && (
            <section
              id="section-vente"
              className="bg-white rounded-mc border border-mc-line p-4 md:p-8 shadow-mc-card space-y-6"
            >
              <div className="flex items-center justify-between pb-4 border-b border-mc-line">
                <div className="flex items-center gap-2.5">
                  <div className="w-11 h-11 rounded-full bg-mc-primary-tint text-mc-primary flex items-center justify-center shrink-0">
                    <ShoppingBag className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-[20px] font-extrabold text-mc-ink">Ventes et caisse</h2>
                    <p className="text-[12px] text-mc-soft font-medium">Remises des vendeurs, stock, caisse et commerciaux</p>
                  </div>
                </div>
              </div>

              <div className="space-y-5 mc-setting-list">
                <h3 className="mc-setting-group">Vendeurs et remises</h3>
                {/* 1. Remise maximale qu'un vendeur peut accorder */}
                <div className="mc-setting-row p-4 rounded-2xl border border-mc-line bg-mc-bg/50 space-y-2">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <label className="text-[14px] font-bold text-mc-ink">
                          Remise maximale qu'un vendeur peut accorder
                        </label>
                        <SavedBadge fieldKey="remiseMaxVendeur" />
                      </div>
                      <p className="text-[12px] text-mc-soft mt-0.5 leading-relaxed">
                        Au-delà, ton vendeur devra te demander son accord pour valider. (0 % = remises interdites aux vendeurs)
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        defaultValue={settings.remiseMaxVendeur ?? 0}
                        onBlur={(e) => {
                          const val = Math.min(100, Math.max(0, parseInt(e.target.value, 10) || 0));
                          handleFieldSave('remiseMaxVendeur', val, 'remiseMaxVendeur');
                        }}
                        className="w-24 px-3 py-2 rounded-xl border border-mc-line bg-white text-mc-ink font-bold text-sm text-right focus:ring-2 focus:ring-mc-primary"
                      />
                      <span className="text-sm font-bold text-slate-600">%</span>
                    </div>
                  </div>
                </div>

                <h3 className="mc-setting-group">Stock</h3>
                {/* 2. Autoriser la vente quand le stock est à zéro */}
                <div className="mc-setting-row p-4 rounded-2xl border border-mc-line bg-mc-bg/50 flex items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <label className="text-[14px] font-bold text-mc-ink">
                        Autoriser la vente quand le stock est à zéro
                      </label>
                      <SavedBadge fieldKey="autoriserStockNegatif" />
                    </div>
                    <p className="text-[12px] text-mc-soft mt-0.5 leading-relaxed">
                      Recommandé. Tu vends souvent au comptoir avant d'avoir noté ton entrée de stock dans l'application.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.autoriserStockNegatif !== false}
                    onChange={(e) => handleFieldSave('autoriserStockNegatif', e.target.checked, 'autoriserStockNegatif')}
                    className="mc-switch"
                  />
                </div>

                {/* 3. Écart de comptage qui demande une explication */}
                <div className="mc-setting-row p-4 rounded-2xl border border-mc-line bg-mc-bg/50 space-y-2">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <label className="text-[14px] font-bold text-mc-ink">
                          À partir de combien d'unités manquantes veux-tu une explication ?
                        </label>
                        <SavedBadge fieldKey="seuilEcartComptage" />
                      </div>
                      <p className="text-[12px] text-mc-soft mt-0.5 leading-relaxed">
                        Défaut : 5 unités. Lors du comptage, si l'écart dépasse ce seuil, une note explicative est demandée.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min={1}
                        max={100}
                        defaultValue={settings.seuilEcartComptage ?? 5}
                        onBlur={(e) => {
                          const val = Math.max(1, parseInt(e.target.value, 10) || 5);
                          handleFieldSave('seuilEcartComptage', val, 'seuilEcartComptage');
                        }}
                        className="w-24 px-3 py-2 rounded-xl border border-mc-line bg-white text-mc-ink font-bold text-sm text-right focus:ring-2 focus:ring-mc-primary"
                      />
                      <span className="text-xs font-bold text-slate-600">unités</span>
                    </div>
                  </div>
                </div>

                {/* 4. Dépense automatique à chaque réception de marchandise */}
                <div className="mc-setting-row p-4 rounded-2xl border border-mc-line bg-mc-bg/50 flex items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <label className="text-[14px] font-bold text-mc-ink">
                        Créer une dépense automatique à chaque réception de marchandise
                      </label>
                      <SavedBadge fieldKey="depenseAutoReception" />
                    </div>
                    <p className="text-[12px] text-mc-soft mt-0.5 leading-relaxed">
                      Ne décoche que si tu notes tes achats de stock manuellement dans le carnet des dépenses.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.depenseAutoReception !== false}
                    onChange={(e) => handleFieldSave('depenseAutoReception', e.target.checked, 'depenseAutoReception')}
                    className="mc-switch"
                  />
                </div>

                <h3 className="mc-setting-group">Caisse</h3>
                {/* 5. Fond de caisse habituel */}
                <div className="mc-setting-row p-4 rounded-2xl border border-mc-line bg-mc-bg/50 space-y-2">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <label className="text-[14px] font-bold text-mc-ink">
                          Fond de caisse habituel
                        </label>
                        <SavedBadge fieldKey="fondCaisseHabituel" />
                      </div>
                      <p className="text-[12px] text-mc-soft mt-0.5 leading-relaxed">
                        Montant proposé par défaut chaque matin à l'ouverture de la caisse.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min={0}
                        step={1000}
                        defaultValue={settings.fondCaisseHabituel ?? 10000}
                        onBlur={(e) => {
                          const val = Math.max(0, parseInt(e.target.value, 10) || 0);
                          handleFieldSave('fondCaisseHabituel', val, 'fondCaisseHabituel');
                        }}
                        className="w-32 px-3 py-2 rounded-xl border border-mc-line bg-white text-mc-ink font-bold text-sm text-right focus:ring-2 focus:ring-mc-primary"
                      />
                      <span className="text-xs font-bold text-slate-600">FCFA</span>
                    </div>
                  </div>
                </div>

                {/* 6. Mode de caisse */}
                <div className="mc-setting-row p-4 rounded-2xl border border-mc-line bg-mc-bg/50 space-y-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <label className="text-[14px] font-bold text-mc-ink">
                        Mode de caisse
                      </label>
                      <SavedBadge fieldKey="cashRegisterMode" />
                    </div>
                    <p className="text-[12px] text-mc-soft mt-0.5 leading-relaxed">
                      Libre : tu encaisses directement, sans jamais ouvrir/fermer ta caisse. Stricte : tu dois l'ouvrir le matin et la fermer le soir avant de pouvoir encaisser un paiement.
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => handleCashRegisterModeSave('LIBRE')}
                      className={`p-3 rounded-xl border text-center transition-all cursor-pointer text-xs font-bold ${
                        (settings.cashRegisterMode ?? 'LIBRE') === 'LIBRE'
                          ? 'bg-mc-ink text-white border-slate-900 shadow-xs'
                          : 'bg-white text-slate-700 border-mc-line hover:bg-slate-100'
                      }`}
                    >
                      Libre (recommandé)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCashRegisterModeSave('STRICT')}
                      className={`p-3 rounded-xl border text-center transition-all cursor-pointer text-xs font-bold ${
                        settings.cashRegisterMode === 'STRICT'
                          ? 'bg-mc-ink text-white border-slate-900 shadow-xs'
                          : 'bg-white text-slate-700 border-mc-line hover:bg-slate-100'
                      }`}
                    >
                      Stricte (ouverture/fermeture)
                    </button>
                  </div>
                </div>

                {/* 7. Rappel fermeture caisse — pertinent seulement en mode Stricte */}
                {settings.cashRegisterMode === 'STRICT' && (
                  <div className="mc-setting-row p-4 rounded-2xl border border-mc-line bg-mc-bg/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <label className="text-[14px] font-bold text-mc-ink">
                          Me rappeler de fermer ma caisse le soir
                        </label>
                        <SavedBadge fieldKey="rappelFermetureCaisse" />
                      </div>
                      <p className="text-[12px] text-mc-soft mt-0.5 leading-relaxed">
                        Notification d'alerte pour clôturer les espèces avant de quitter la boutique.
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <input
                        type="time"
                        defaultValue={settings.rappelFermetureCaisse || '20:00'}
                        onBlur={(e) => handleFieldSave('rappelFermetureCaisse', e.target.value, 'rappelFermetureCaisse')}
                        className="px-3 py-2 rounded-xl border border-mc-line bg-white text-mc-ink font-bold text-sm focus:ring-2 focus:ring-mc-primary"
                      />
                    </div>
                  </div>
                )}

                <h3 className="mc-setting-group">Commerciaux</h3>
                <CommerciauxSettings />
              </div>
            </section>
          )}

          {/* ========================================================================= */}
          {/* SECTION 5: MON AFFICHAGE (OWNER ONLY) */}
          {/* ========================================================================= */}
          {isOwner && activeSection === 'affichage' && (
            <section
              id="section-affichage"
              className="bg-white rounded-mc border border-mc-line p-4 md:p-8 shadow-mc-card space-y-6"
            >
              <div className="flex items-center justify-between pb-4 border-b border-mc-line">
                <div className="flex items-center gap-2.5">
                  <div className="w-11 h-11 rounded-full bg-mc-primary-tint text-mc-primary flex items-center justify-center shrink-0">
                    <Monitor className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-[20px] font-extrabold text-mc-ink">Mon affichage</h2>
                    <p className="text-[12px] text-mc-soft font-medium">Préférences visuelles de l'accueil et du tableau de bord</p>
                  </div>
                </div>
              </div>

              {/* Mode Tableau de bord : Simple | Détaillé */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-[14px] font-semibold text-mc-ink">Vue du tableau de bord</label>
                  <SavedBadge fieldKey="dashboardMode" />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {[
                    {
                      id: 'SIMPLE' as const,
                      title: 'Simple',
                      desc: "Juste l'essentiel : ce que tu as gagné et trois chiffres clés.",
                    },
                    {
                      id: 'DETAILED' as const,
                      title: 'Détaillé',
                      desc: 'Tout : graphiques horaires, alertes de stock et dernières commandes.',
                    },
                  ].map((mode) => {
                    const isSel = (settings.dashboardMode || 'SIMPLE') === mode.id;
                    return (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() => handleFieldSave('dashboardMode', mode.id, 'dashboardMode')}
                        className={`p-4 rounded-2xl border text-left transition-all cursor-pointer ${
                          isSel
                            ? 'border-mc-primary bg-mc-primary-tint/60 ring-2 ring-mc-primary/20'
                            : 'border-mc-line hover:border-slate-300 bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className={`text-sm font-bold ${isSel ? 'text-mc-primary-dark' : 'text-mc-ink'}`}>
                            {mode.title}
                          </span>
                          {isSel && <Check className="w-4 h-4 text-mc-primary" />}
                        </div>
                        <p className="text-[12px] text-mc-soft mt-1 leading-relaxed">{mode.desc}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Période affichée par défaut */}
              <div className="space-y-2 pt-2">
                <div className="flex items-center justify-between">
                  <label className="text-[14px] font-semibold text-mc-ink">Période affichée par défaut</label>
                  <SavedBadge fieldKey="periodeParDefaut" />
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-1 bg-slate-100 rounded-xl">
                  {[
                    { id: 'TODAY' as const, label: "Aujourd'hui" },
                    { id: 'YESTERDAY' as const, label: 'Hier' },
                    { id: 'WEEK' as const, label: 'Cette semaine' },
                    { id: 'MONTH' as const, label: 'Ce mois' },
                  ].map((p) => {
                    const isSel = (settings.periodeParDefaut || 'TODAY') === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => handleFieldSave('periodeParDefaut', p.id, 'periodeParDefaut')}
                        className={`py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                          isSel ? 'bg-white text-mc-ink shadow-xs' : 'text-slate-600 hover:text-mc-ink'
                        }`}
                      >
                        {p.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Comparer avec la période précédente */}
              <div className="pt-2">
                <label className="flex items-center justify-between p-3.5 rounded-xl border border-mc-line bg-slate-50/50 cursor-pointer">
                  <div>
                    <span className="text-xs font-bold text-mc-ink block">
                      Comparer automatiquement avec la période précédente
                    </span>
                    <span className="text-[11px] text-mc-soft block mt-0.5">
                      Affiche l'écart (en plus ou en moins) par rapport à la veille ou la semaine dernière.
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <SavedBadge fieldKey="comparerParDefaut" />
                    <input
                      type="checkbox"
                      checked={settings.comparerParDefaut !== false}
                      onChange={(e) => handleFieldSave('comparerParDefaut', e.target.checked, 'comparerParDefaut')}
                      className="mc-switch"
                    />
                  </div>
                </label>
              </div>

              {/* Langue */}
              <div className="space-y-1.5 pt-2">
                <label className="text-[14px] font-semibold text-mc-ink block">Langue de l'application</label>
                <div className="flex items-center gap-3">
                  <div className="px-3 py-2 rounded-xl bg-mc-primary-tint text-mc-primary-dark text-xs font-bold">
                    Français (Actif)
                  </div>
                  <span className="text-xs text-slate-400 italic">
                    Dioula, Baoulé, Wolof et Anglais bientôt disponibles.
                  </span>
                </div>
              </div>
            </section>
          )}

          {/* ========================================================================= */}
          {/* SECTION 6: MES CATÉGORIES (OWNER + ACCOUNTANT) */}
          {/* ========================================================================= */}
          {(isOwner || isAccountant) && activeSection === 'categories' && (
            <section
              id="section-categories"
              className="bg-white rounded-mc border border-mc-line p-4 md:p-8 shadow-mc-card space-y-6"
            >
              <div className="flex items-center justify-between pb-4 border-b border-mc-line">
                <div className="flex items-center gap-2.5">
                  <div className="w-11 h-11 rounded-full bg-mc-primary-tint text-mc-primary flex items-center justify-center shrink-0">
                    <FolderTree className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-[20px] font-extrabold text-mc-ink">Mes catégories</h2>
                    <p className="text-[12px] text-mc-soft font-medium">Organisation de vos articles et classification des dépenses</p>
                  </div>
                </div>
              </div>

              <CategoriesManager />
            </section>
          )}

          {/* ========================================================================= */}
          {/* SECTION 7: MON COMPTE (VISIBLE TO ALL ROLES) */}
          {/* ========================================================================= */}
          {activeSection === 'compte' && (
          <section
            id="section-compte"
            className="bg-white rounded-mc border border-mc-line p-4 md:p-8 shadow-mc-card space-y-6"
          >
            <div className="flex items-center justify-between pb-4 border-b border-mc-line">
              <div className="flex items-center gap-2.5">
                <div className="w-11 h-11 rounded-full bg-mc-primary-tint text-mc-primary flex items-center justify-center shrink-0">
                  <UserCheck className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-[20px] font-extrabold text-mc-ink">Mon compte</h2>
                  <p className="text-[12px] text-mc-soft font-medium">Profil personnel, sécurité du mot de passe et gestion des sessions</p>
                </div>
              </div>
            </div>

            {/* Profile fields: Nom & Téléphone */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-[14px] font-semibold text-mc-ink">Mon nom</label>
                  <SavedBadge fieldKey="ownerName" />
                </div>
                <input
                  type="text"
                  defaultValue={settings.ownerName}
                  onBlur={(e) => handleFieldSave('ownerName', e.target.value.trim(), 'ownerName')}
                  className="w-full h-12 px-4 rounded-2xl border border-mc-line bg-white text-mc-ink text-[16px] md:text-[14px] focus:ring-2 focus:ring-mc-primary focus:border-mc-primary outline-hidden font-medium"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-[14px] font-semibold text-mc-ink">
                    Mon numéro de téléphone <span className="text-[10px] text-slate-400">(utilisé pour te connecter)</span>
                  </label>
                  <SavedBadge fieldKey="ownerPhone" />
                </div>
                <input
                  type="tel"
                  defaultValue={settings.ownerPhone}
                  onBlur={(e) => handleFieldSave('ownerPhone', e.target.value.trim(), 'ownerPhone')}
                  className="w-full h-12 px-4 rounded-2xl border border-mc-line bg-white text-mc-ink text-[16px] md:text-[14px] focus:ring-2 focus:ring-mc-primary focus:border-mc-primary outline-hidden font-medium"
                />
              </div>
            </div>

            {/* Changer mon mot de passe */}
            <div className="pt-4 border-t border-slate-100">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 mb-3 flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-mc-primary" />
                <span>Changer mon mot de passe</span>
              </h3>

              <form onSubmit={handleSavePin} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-600">Ancien mot de passe</label>
                  <input
                    type="password"
                    maxLength={6}
                    value={pinCurrent}
                    onChange={(e) => setPinCurrent(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="••••"
                    className="w-full px-3 py-2 rounded-xl border border-mc-line text-sm text-center font-mono font-bold tracking-widest"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-600">Nouveau mot de passe</label>
                  <input
                    type="password"
                    maxLength={6}
                    value={pinNew}
                    onChange={(e) => setPinNew(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="••••"
                    className="w-full px-3 py-2 rounded-xl border border-mc-line text-sm text-center font-mono font-bold tracking-widest"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-600">Confirmer</label>
                  <div className="flex gap-2">
                    <input
                      type="password"
                      maxLength={6}
                      value={pinConfirm}
                      onChange={(e) => setPinConfirm(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="••••"
                      className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-mc-line text-sm text-center font-mono font-bold tracking-widest"
                    />
                    <button
                      type="submit"
                      disabled={!pinCurrent || !pinNew || !pinConfirm}
                      className="px-4 py-2 rounded-xl bg-mc-primary hover:bg-mc-primary-dark disabled:opacity-40 text-white text-xs font-bold transition-all cursor-pointer shrink-0"
                    >
                      Modifier
                    </button>
                  </div>
                </div>
              </form>

              {pinSuccess && (
                <p className="text-xs font-bold text-emerald-600 flex items-center gap-1.5 mt-2">
                  <Check className="w-3.5 h-3.5" />
                  <span>Mot de passe modifié avec succès !</span>
                </p>
              )}
            </div>

            <PushNotificationsSetting />

            {/* Version de l'app : deux téléphones qui n'affichent pas la même
                n'ont pas pris la même mise à jour. */}
            <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                  Version de l'application
                </h3>
                <p className="text-[12px] text-mc-soft mt-0.5 leading-relaxed">
                  Compare-la entre les téléphones : la plus récente est la bonne.
                </p>
              </div>
              <span className="text-[11px] font-bold font-mono px-2.5 py-1 rounded-lg bg-slate-50 text-slate-700 border border-mc-line shrink-0">
                {APP_VERSION_LABEL}
              </span>
            </div>

            {/* Mes appareils connectés */}
            <div className="pt-4 border-t border-slate-100 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                    Mes appareils connectés
                  </h3>
                  <p className="text-[11px] text-slate-400">Sessions ouvertes actuellement avec ce compte</p>
                </div>
                {mySessions.filter((s) => !s.isCurrent).length > 0 && (
                  <button
                    type="button"
                    onClick={() => revokeOtherMySessions()}
                    className="text-xs font-bold text-rose-600 hover:text-rose-700 cursor-pointer"
                  >
                    Me déconnecter partout
                  </button>
                )}
              </div>

              <div className="space-y-2">
                {mySessions.length === 0 ? (
                  <p className="text-[11px] text-slate-400 italic">Chargement...</p>
                ) : (
                  mySessions.map((s) => (
                    <div
                      key={s.id}
                      className="flex items-center justify-between p-3 rounded-xl border border-slate-100 bg-slate-50/50"
                    >
                      <div className="flex items-center gap-3">
                        <Smartphone className={`w-4 h-4 ${s.isCurrent ? 'text-mc-primary' : 'text-slate-400'}`} />
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-[14px] font-bold text-mc-ink">
                              {describeSession(s.userAgent)}
                            </span>
                            {s.isCurrent && (
                              <span className="text-[9px] font-extrabold bg-emerald-100 text-emerald-800 px-1.5 py-0.2 rounded-full">
                                Cet appareil
                              </span>
                            )}
                          </div>
                          <span className="text-[10px] text-slate-400">
                            Connecté le {formatDate(s.createdAt)}{s.ip ? ` · ${s.ip}` : ''}
                          </span>
                        </div>
                      </div>

                      {!s.isCurrent && (
                        <button
                          type="button"
                          onClick={() => revokeMySession(s.id)}
                          className="text-xs font-bold text-mc-soft hover:text-rose-600 transition-colors cursor-pointer"
                        >
                          Déconnecter
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* ZONE SÉPARÉE : Danger & Export (bordure rouge fine) */}
            <div className="pt-4 border-t-2 border-rose-200/80 rounded-2xl p-4 bg-rose-50/30 space-y-4">
              <div className="flex items-center gap-2 text-rose-800">
                <ShieldAlert className="w-4 h-4 text-rose-600" />
                <span className="text-xs font-extrabold uppercase tracking-wider">Données & Clôture de compte</span>
              </div>

              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div>
                  <h4 className="text-[14px] font-bold text-mc-ink">Télécharger toutes mes données</h4>
                  <p className="text-[12px] text-mc-soft mt-0.5 leading-relaxed">
                    Télécharge un export complet (articles, ventes, clients, dépenses, historique) au format JSON & Excel.
                    Disponible en permanence même en cas de compte en lecture seule.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleExportAllData}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-mc-ink text-xs font-bold shadow-2xs transition-colors cursor-pointer shrink-0"
                >
                  <Download className="w-4 h-4 text-slate-600" />
                  <span>Télécharger mes données</span>
                </button>
              </div>

              {/* Fermer mon compte — réservé au propriétaire : ça ferme toute la boutique */}
              <div className="pt-3 border-t border-rose-200/60">
                {!isOwner ? (
                  <div className="flex items-center gap-2.5 text-mc-soft">
                    <Lock className="w-3.5 h-3.5 shrink-0" />
                    <p className="text-[11px]">
                      Seul le propriétaire de la boutique peut fermer le compte. Contacte-le si nécessaire.
                    </p>
                  </div>
                ) : (
                  <>
                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                      <div>
                        <h4 className="text-xs font-bold text-rose-700">Fermer mon compte</h4>
                        <p className="text-[11px] text-mc-soft mt-0.5 max-w-xl">
                          Tes données seront gardées pendant 90 jours. Tu pourras les récupérer pendant ce temps en te reconnectant.
                          Après 90 jours, elles seront effacées définitivement.
                        </p>
                      </div>

                      {deleteStep === 0 && (
                        <button
                          type="button"
                          onClick={() => setDeleteStep(1)}
                          className="px-4 py-2 rounded-xl bg-rose-100 hover:bg-rose-200 text-rose-700 text-xs font-bold transition-colors cursor-pointer shrink-0"
                        >
                          Fermer le compte...
                        </button>
                      )}
                    </div>

                    {deleteStep === 1 && (
                      <div className="mt-3 p-4 rounded-xl bg-white border border-rose-300 space-y-3 animate-in fade-in duration-200">
                        <p className="text-xs font-bold text-rose-800">
                          Étape 1 sur 2 : Es-tu sûr de vouloir fermer le compte "{settings.shopName}" ?
                        </p>
                        <p className="text-[11px] text-slate-600">
                          Pour confirmer, écris exactement le mot <strong>SUPPRIMER</strong> ci-dessous :
                        </p>
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={deleteConfirmationText}
                            onChange={(e) => setDeleteConfirmationText(e.target.value)}
                            placeholder="SUPPRIMER"
                            className="px-3 py-2 rounded-xl border border-rose-300 text-xs font-mono font-bold uppercase w-48"
                          />
                          <button
                            type="button"
                            disabled={deleteConfirmationText !== 'SUPPRIMER'}
                            onClick={() => {
                              setDeleteStep(2);
                            }}
                            className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-40 text-white text-xs font-bold cursor-pointer"
                          >
                            Continuer
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setDeleteStep(0);
                              setDeleteConfirmationText('');
                            }}
                            className="px-3 py-2 rounded-xl text-mc-soft hover:bg-slate-100 text-xs font-bold cursor-pointer"
                          >
                            Annuler
                          </button>
                        </div>
                      </div>
                    )}

                    {deleteStep === 2 && (
                      <div className="mt-3 p-4 rounded-xl bg-rose-600 text-white space-y-2 animate-in fade-in duration-200">
                        <p className="text-xs font-extrabold">
                          Étape 2 sur 2 : Confirmation finale
                        </p>
                        <p className="text-[11px] text-rose-100">
                          Ton compte sera mis en sommeil pendant 90 jours. Toutes les sessions actives seront fermées.
                        </p>
                        <div className="flex items-center gap-3 pt-1">
                          <button
                            type="button"
                            disabled={isClosingAccount}
                            onClick={handleConfirmCloseAccount}
                            className="px-4 py-2 rounded-xl bg-white text-rose-700 text-xs font-bold cursor-pointer shadow-xs disabled:opacity-60 disabled:cursor-wait"
                          >
                            {isClosingAccount ? 'Fermeture en cours...' : 'Confirmer la fermeture du compte'}
                          </button>
                          <button
                            type="button"
                            disabled={isClosingAccount}
                            onClick={() => setDeleteStep(0)}
                            className="px-3 py-2 rounded-xl text-rose-100 hover:bg-rose-700 text-xs font-bold cursor-pointer disabled:opacity-60"
                          >
                            Annuler
                          </button>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          </section>
          )}
        </div>
      </div>

      {/* Confirmation modal for switching to SERVICES mode */}
      {pendingActivityType && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-mc p-6 max-w-md w-full shadow-2xl space-y-4 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center gap-3 text-amber-600">
              <AlertTriangle className="w-6 h-6" />
              <h3 className="text-base font-extrabold text-mc-ink">Changer de mode d'activité</h3>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Le mode <strong>Services</strong> masque tout le stock et les alertes d'inventaire. Tes produits ne seront pas supprimés et pourront être réactivés à tout moment.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setPendingActivityType(null)}
                className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 text-xs font-bold cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={() => {
                  handleFieldSave('activityType', pendingActivityType, 'activityType');
                  setPendingActivityType(null);
                  showToast('Mode Services activé', 'success');
                }}
                className="px-5 py-2 rounded-xl bg-mc-primary hover:bg-mc-primary-dark text-white text-xs font-bold shadow-xs cursor-pointer"
              >
                Confirmer le changement
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

/**
 * Notes libres du bas de reçu — autant que le commerçant en veut.
 *
 * Chaque note est une ligne indépendante qu'on ajoute, modifie ou supprime :
 * « Aucun échange après 7 jours », « RCCM CI-ABJ-2024-B-12345 », « Garantie
 * 6 mois sur les appareils ». Le nom de la boutique y est enregistré comme
 * jeton, comme dans le message, pour survivre à un changement de nom.
 */
const ReceiptNotesEditor: React.FC<{
  notes: string[];
  shopName: string;
  onChange: (notes: string[]) => void;
  saved: React.ReactNode;
}> = ({ notes, shopName, onChange, saved }) => {
  const affichees = notes.map((note) => editableReceiptMessage({ receiptMessage: note, shopName }));

  const remplacer = (index: number, valeur: string) => {
    const suivantes = [...notes];
    suivantes[index] = toStoredReceiptMessage(valeur, shopName);
    onChange(suivantes);
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <label className="text-[14px] font-semibold text-mc-ink">
          Notes et mentions{' '}
          <span className="text-[12px] text-mc-soft font-normal">
            (sous le message — nota bene, conditions, garantie…)
          </span>
        </label>
        {saved}
      </div>

      {affichees.length > 0 && (
        <div className="space-y-2">
          {affichees.map((note, index) => (
            <div key={index} className="flex items-center gap-2">
              <span className="text-[11px] font-bold text-slate-400 w-4 shrink-0 text-right">{index + 1}.</span>
              <input
                type="text"
                defaultValue={note}
                key={`note-${index}-${note}`}
                onBlur={(e) => remplacer(index, e.target.value)}
                placeholder="Ex: Aucun échange après 7 jours."
                className="flex-1 min-w-0 px-4 py-2.5 rounded-xl border border-mc-line bg-white text-mc-ink text-sm focus:ring-2 focus:ring-mc-primary outline-hidden font-medium"
              />
              <button
                type="button"
                onClick={() => onChange(notes.filter((_, i) => i !== index))}
                aria-label={`Supprimer la note ${index + 1}`}
                className="shrink-0 w-9 h-9 rounded-xl border border-mc-line text-slate-400 hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50 flex items-center justify-center cursor-pointer transition-colors"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}

      <button
        type="button"
        onClick={() => onChange([...notes, ''])}
        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-dashed border-[#C9C3FB] text-mc-primary hover:bg-mc-primary-tint text-xs font-bold cursor-pointer transition-colors"
      >
        <Plus className="w-3.5 h-3.5" />
        Ajouter une note
      </button>

      {affichees.length === 0 && (
        <p className="text-[11px] text-slate-400">
          Aucune note : le bas du reçu ne montre que ton message.
        </p>
      )}
    </div>
  );
};
