import React, { useEffect, useState } from 'react';
import { ApiError } from '../../api/client';
import { redeemPontCode } from '../../api/auth';
import { HOME_PATH, LOGIN_PATH } from '../../utils/routes';
import { Logo } from '../common/Logo';
import { primaryBtn } from './PrintSheet';

const FAILED = 'Ce lien ne marche plus. Retourne sur MoroCash dans Chrome et touche encore « Ouvrir le pont ».';

/** morocash.net/pont/connexion?code=… : le pont arrive ici et repart connecté. */
export const PontLoginPage: React.FC = () => {
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get('code');
    // Le code ne reste ni dans l'adresse ni dans l'historique.
    window.history.replaceState(null, '', window.location.pathname);
    if (!code) {
      window.location.replace(HOME_PATH);
      return;
    }
    redeemPontCode(code)
      .then(() => window.location.replace(HOME_PATH))
      .catch((e) =>
        setError(e instanceof ApiError && e.code === 'NETWORK_ERROR' ? 'Pas de connexion. Réessaie avec Internet.' : FAILED),
      );
  }, []);

  return (
    <main className="min-h-screen flex flex-col items-center justify-center gap-6 p-6 bg-[#F3F4F8] font-jakarta text-mc-ink text-center">
      <Logo size={32} />
      {error ? (
        <>
          <p role="alert" className="text-[16px] leading-6 max-w-[360px] font-medium">{error}</p>
          <a href={LOGIN_PATH} className={`${primaryBtn} max-w-xs`}>Me connecter autrement</a>
        </>
      ) : (
        <p className="text-[16px] font-medium">Connexion…</p>
      )}
    </main>
  );
};
