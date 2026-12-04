import { pontCodeSchema, redeemPontCode } from '@/server/modules/auth/pontCode';
import { destroySession, requestMeta, setSessionCookie } from '@/server/modules/auth/session';
import { issueCsrfToken } from '@/server/middleware/csrf';
import { ok, fail } from '@/server/shared/response';
import { AppError } from '@/server/shared/errors';

/** POST /auth/pont/connexion — le pont échange son code contre une session. */
export async function POST(request: Request) {
  try {
    const parsed = pontCodeSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      throw new AppError('VALIDATION_ERROR', 'Lien d’ouverture invalide.', parsed.error.flatten());
    }
    const result = await redeemPontCode(parsed.data.code, requestMeta(request));
    // Une autre session ouverte dans le pont est remplacée, pas gardée en double.
    await destroySession();
    await setSessionCookie(result.sessionToken);
    await issueCsrfToken();
    return ok({ userId: result.userId, businessId: result.businessId });
  } catch (error) {
    return fail(error);
  }
}
