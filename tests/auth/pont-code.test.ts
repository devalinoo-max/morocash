import { beforeEach, describe, expect, it, vi } from 'vitest';

// Base simulée en mémoire : ces tests ne touchent pas la vraie base.
type Row = { userId: string; codeHash: string; expiresAt: Date; usedAt: Date | null };
const rows: Row[] = [];
const users: Record<string, { id: string; actif: boolean; businessId: string; business: object }> = {};
const failures: string[] = [];

vi.mock('@/server/database/client', () => ({
  prisma: {
    pontLoginCode: {
      deleteMany: async ({ where }: { where: { userId: string } }) => {
        for (let i = rows.length - 1; i >= 0; i--) if (rows[i].userId === where.userId && !rows[i].usedAt) rows.splice(i, 1);
      },
      create: async ({ data }: { data: Row }) => rows.push({ ...data, usedAt: null }),
      updateMany: async ({ where, data }: { where: { codeHash: string; expiresAt: { gt: Date } }; data: { usedAt: Date } }) => {
        const hit = rows.filter((r) => r.codeHash === where.codeHash && !r.usedAt && r.expiresAt > where.expiresAt.gt);
        hit.forEach((r) => (r.usedAt = data.usedAt));
        return { count: hit.length };
      },
      findUnique: async ({ where }: { where: { codeHash: string } }) => {
        const r = rows.find((x) => x.codeHash === where.codeHash);
        return r ? { ...r, user: users[r.userId] } : null;
      },
    },
  },
}));
vi.mock('@/server/middleware/rateLimit', () => ({
  assertNotRateLimited: async (key: string) => {
    if (failures.filter((k) => k === key).length >= 5) throw Object.assign(new Error('bloqué'), { code: 'AUTH_TOO_MANY_ATTEMPTS' });
  },
  recordFailedAttempt: async (key: string) => void failures.push(key),
}));
vi.mock('@/server/modules/auth/login', () => ({
  openSessionForUser: async (u: { id: string; businessId: string }) => ({ status: 'OK', userId: u.id, businessId: u.businessId, sessionToken: 'jeton' }),
}));

const { createPontCode, redeemPontCode, pontCodeSchema } = await import('@/server/modules/auth/pontCode');
const meta = { ip: '1.2.3.4' };

beforeEach(() => {
  rows.length = 0;
  failures.length = 0;
  users.u1 = { id: 'u1', actif: true, businessId: 'b1', business: {} };
});

describe('ouvrir le pont déjà connecté', () => {
  it('le code ouvre la session de celui qui l’a demandé, et ne stocke pas le code en clair', async () => {
    const code = await createPontCode('u1');
    expect(pontCodeSchema.safeParse({ code }).success).toBe(true);
    expect(rows[0].codeHash).not.toContain(code);
    await expect(redeemPontCode(code, meta)).resolves.toMatchObject({ userId: 'u1', businessId: 'b1' });
  });

  it('ne sert qu’une fois', async () => {
    const code = await createPontCode('u1');
    await redeemPontCode(code, meta);
    await expect(redeemPontCode(code, meta)).rejects.toMatchObject({ code: 'OTP_EXPIRED' });
  });

  it('meurt au bout de 2 minutes', async () => {
    vi.useFakeTimers();
    try {
      const code = await createPontCode('u1');
      vi.advanceTimersByTime(2 * 60 * 1000 + 1);
      await expect(redeemPontCode(code, meta)).rejects.toMatchObject({ code: 'OTP_EXPIRED' });
    } finally {
      vi.useRealTimers();
    }
  });

  it('un nouveau code annule le précédent', async () => {
    const first = await createPontCode('u1');
    const second = await createPontCode('u1');
    await expect(redeemPontCode(first, meta)).rejects.toMatchObject({ code: 'OTP_EXPIRED' });
    await expect(redeemPontCode(second, meta)).resolves.toMatchObject({ userId: 'u1' });
  });

  it('refuse un compte désactivé entre-temps', async () => {
    const code = await createPontCode('u1');
    users.u1.actif = false;
    await expect(redeemPontCode(code, meta)).rejects.toMatchObject({ code: 'OTP_EXPIRED' });
  });

  it('bloque après 5 codes faux depuis la même adresse', async () => {
    const good = await createPontCode('u1');
    for (let i = 0; i < 5; i++) await expect(redeemPontCode('0'.repeat(64), meta)).rejects.toBeDefined();
    await expect(redeemPontCode(good, meta)).rejects.toMatchObject({ code: 'AUTH_TOO_MANY_ATTEMPTS' });
  });

  it('refuse ce qui n’a pas la forme d’un code', () => {
    for (const code of ['', 'abc', 'G'.repeat(64), `${'a'.repeat(64)}&x=1`]) expect(pontCodeSchema.safeParse({ code }).success).toBe(false);
  });
});
