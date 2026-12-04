import { createHash, randomBytes } from 'crypto';
import { z } from 'zod';
import { prisma } from '@/server/database/client';
import { AppError } from '@/server/shared/errors';
import { assertNotRateLimited, recordFailedAttempt } from '@/server/middleware/rateLimit';
import { openSessionForUser } from './login';

/**
 * Ouvrir le pont Android déjà connecté. Le navigateur, connecté, demande un
 * code ; il le passe au pont en l'ouvrant ; le pont l'échange contre sa propre
 * session. Le code ne sert qu'une fois et meurt au bout de 2 minutes.
 */
const CODE_TTL_MS = 2 * 60 * 1000;

export const pontCodeSchema = z.object({
  code: z.string().regex(/^[a-f0-9]{64}$/, 'Lien d’ouverture invalide.'),
});

const hashCode = (code: string) => createHash('sha256').update(`pont:${code}`).digest('hex');

export async function createPontCode(userId: string): Promise<string> {
  const code = randomBytes(32).toString('hex');
  // Un seul code vivant par personne : demander à nouveau annule le précédent.
  await prisma.pontLoginCode.deleteMany({ where: { userId, usedAt: null } });
  await prisma.pontLoginCode.create({
    data: { userId, codeHash: hashCode(code), expiresAt: new Date(Date.now() + CODE_TTL_MS) },
  });
  return code;
}

const EXPIRED = 'Ce lien a expiré. Retourne sur MoroCash et touche encore « Ouvrir le pont ».';

/** Consomme le code (une seule fois) et ouvre une session pour son propriétaire. */
export async function redeemPontCode(code: string, meta: { ip?: string; userAgent?: string }) {
  const key = `pont:${meta.ip ?? 'inconnue'}`;
  await assertNotRateLimited(key);

  const codeHash = hashCode(code);
  const now = new Date();
  // Écriture conditionnelle : deux ouvertures simultanées ne peuvent pas
  // consommer le même code.
  const used = await prisma.pontLoginCode.updateMany({
    where: { codeHash, usedAt: null, expiresAt: { gt: now } },
    data: { usedAt: now },
  });
  if (used.count !== 1) {
    await recordFailedAttempt(key);
    throw new AppError('OTP_EXPIRED', EXPIRED);
  }

  const row = await prisma.pontLoginCode.findUnique({
    where: { codeHash },
    include: { user: { include: { business: true } } },
  });
  if (!row || !row.user.actif) throw new AppError('OTP_EXPIRED', EXPIRED);
  return openSessionForUser(row.user, meta);
}
