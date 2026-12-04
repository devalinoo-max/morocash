import React, { useEffect, useState } from 'react';
import { CheckCircle2, Download, ExternalLink } from 'lucide-react';
import { createPontCode } from '../../api/auth';
import { detectFrom } from '../../lib/print/detectDevice';
import { bridge } from '../../lib/print/drivers/bridge';
import { PONT_APK_URL, pontOpenUrl, pontPublished } from '../../lib/print/pont';
import { Logo } from '../common/Logo';
import { ghostBtn, primaryBtn } from './PrintSheet';

const Phone: React.FC<{ alt: string; children: React.ReactNode }> = ({ alt, children }) => (
  <svg viewBox="0 0 160 200" role="img" aria-label={alt} className="w-full max-w-[200px] mx-auto">
    <rect x="30" y="4" width="100" height="192" rx="14" fill="#17162B" />
    <rect x="36" y="14" width="88" height="172" rx="8" fill="#fff" />
    {children}
  </svg>
);

const label = { fontFamily: 'inherit', fontSize: 8, fontWeight: 700, textAnchor: 'middle' as const };

const STEPS = [
  {
    title: 'Télécharge',
    text: 'Touche « Télécharger le pont ». Si le téléphone demande, choisis « Télécharger quand même ».',
    image: (
      <Phone alt="Téléphone avec le bouton Télécharger le pont">
        <path d="M80 50v44m-16-16 16 16 16-16" fill="none" stroke="#4338CA" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
        <rect x="44" y="124" width="72" height="22" rx="7" fill="#4338CA" />
        <text x="80" y="138" fill="#fff" {...label}>Télécharger</text>
      </Phone>
    ),
  },
  {
    title: 'Installe',
    text: 'Ouvre le fichier reçu, autorise l’installation si le téléphone demande, puis touche « Installer ».',
    image: (
      <Phone alt="Téléphone avec le bouton Installer">
        <rect x="58" y="36" width="44" height="44" rx="11" fill="#4338CA" />
        <text x="80" y="66" fill="#fff" {...label} fontSize={22}>M</text>
        <text x="80" y="98" fill="#17162B" {...label}>MoroCash Pont</text>
        <rect x="44" y="124" width="72" height="22" rx="7" fill="#4338CA" />
        <text x="80" y="138" fill="#fff" {...label}>Installer</text>
      </Phone>
    ),
  },
  {
    title: 'Ouvre le pont',
    text: 'Reviens sur cette page et touche « Ouvrir le pont » : tu arrives déjà connecté. Puis va dans Réglages > Imprimantes.',
    image: (
      <Phone alt="Téléphone qui montre la liste des imprimantes">
        {['Bluetooth', 'Câble USB', 'Wi-Fi'].map((name, i) => (
          <g key={name}>
            <rect x="44" y={40 + i * 34} width="72" height="26" rx="7" fill={i ? '#F1F1F8' : '#4338CA'} />
            <text x="80" y={56 + i * 34} fill={i ? '#17162B' : '#fff'} {...label}>{name}</text>
          </g>
        ))}
      </Phone>
    ),
  },
];

/** morocash.net/pont : installer l'application Android qui parle aux imprimantes. */
export const PontPage: React.FC = () => {
  const [code, setCode] = useState<string | null>(null);
  const android = detectFrom(navigator.userAgent, '', 0).android;
  const offerOpen = android && pontPublished() && !bridge();

  useEffect(() => {
    document.title = 'Pont MoroCash · Imprimer tes reçus';
  }, []);

  // Connecté ici : le code est prêt avant le toucher, car Chrome n'ouvre une
  // app que sur un geste direct, pas après une attente réseau. Il vit
  // 2 minutes : renouvelé toutes les 90 secondes et au retour sur la page
  // (après l'installation). Pas connecté : le pont s'ouvre sur la connexion.
  useEffect(() => {
    if (!offerOpen) return;
    const refresh = () => {
      setCode(null);
      if (document.visibilityState === 'visible') void createPontCode().then(setCode, () => setCode(null));
    };
    refresh();
    const timer = window.setInterval(refresh, 90_000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [offerOpen]);

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-[#F3F4F8] font-jakarta text-mc-ink">
      <header className="px-4 sm:px-6 bg-white border-b border-slate-200">
        <div className="max-w-[860px] mx-auto h-16 flex items-center">
          <a href="/" aria-label="Accueil MoroCash">
            <Logo size={28} />
          </a>
        </div>
      </header>
      <main className="max-w-[860px] mx-auto px-4 sm:px-6 py-8 md:py-14 space-y-8">
        <div className="space-y-3 max-w-[560px]">
          <h1 className="text-[28px] leading-[34px] md:text-[36px] md:leading-[42px] font-extrabold tracking-tight">
            Le pont MoroCash
          </h1>
          <p className="text-[16px] leading-6">
            Une application gratuite pour Android. Elle relie MoroCash à ton imprimante, en Bluetooth, en USB ou en Wi-Fi. Tu
            l’installes une seule fois.
          </p>
          {bridge() ? (
            <p className="flex items-center gap-2 font-bold text-emerald-700">
              <CheckCircle2 className="w-5 h-5" /> Le pont est déjà installé ici.
            </p>
          ) : pontPublished() ? (
            <div className="space-y-3 sm:max-w-xs">
              <a href={PONT_APK_URL} download className={primaryBtn}>
                <Download className="w-5 h-5" /> Télécharger le pont
              </a>
              {offerOpen && (
                <a href={pontOpenUrl(code, window.location.href)} className={ghostBtn}>
                  <ExternalLink className="w-5 h-5" /> Ouvrir le pont
                </a>
              )}
            </div>
          ) : (
            <p className="font-bold">Bientôt disponible.</p>
          )}
        </div>
        <ol className="grid gap-4 md:grid-cols-3">
          {STEPS.map((s, i) => (
            <li key={s.title} className="bg-white rounded-2xl p-5 space-y-3">
              {s.image}
              <h2 className="text-[17px] font-extrabold">
                {i + 1}. {s.title}
              </h2>
              <p className="text-[14.5px] leading-[22px]">{s.text}</p>
            </li>
          ))}
        </ol>
        <p className="text-[14.5px]">Il faut Android 7 ou plus récent.</p>
      </main>
    </div>
  );
};
