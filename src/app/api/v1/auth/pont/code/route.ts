import { requireSession } from '@/server/guards';
import { assertCsrf } from '@/server/middleware/csrf';
import { createPontCode } from '@/server/modules/auth/pontCode';
import { ok, fail } from '@/server/shared/response';

/** POST /auth/pont/code — code à usage unique pour ouvrir le pont Android déjà connecté. */
export async function POST() {
  try {
    const { userId } = await requireSession();
    await assertCsrf();
    return ok({ code: await createPontCode(userId) });
  } catch (error) {
    return fail(error);
  }
}
