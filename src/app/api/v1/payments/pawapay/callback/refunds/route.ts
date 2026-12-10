import * as Sentry from '@sentry/nextjs';
import { NextResponse } from 'next/server';

/**
 * Callback des remboursements pawaPay (URL à déclarer dans le Dashboard).
 * MoroCash ne déclenche aucun remboursement par l'API : on accuse réception
 * (200, pour éviter les relances) et on trace l'événement dans Sentry afin
 * qu'un remboursement fait à la main depuis le Dashboard ne passe pas inaperçu.
 */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    refundId?: unknown;
    depositId?: unknown;
    status?: unknown;
  } | null;

  Sentry.captureMessage('[pawapay/refund] callback reçu', {
    level: 'warning',
    extra: { refundId: body?.refundId, depositId: body?.depositId, status: body?.status },
  });

  return NextResponse.json({ received: true });
}
