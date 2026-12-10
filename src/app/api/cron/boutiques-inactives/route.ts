import { timingSafeEqual } from 'crypto';
import { NextResponse } from 'next/server';
import { purgeInactiveBusinesses } from '@/server/modules/admin/inactiveBusinesses';
import { fail } from '@/server/shared/response';

// Efface définitivement les boutiques sans aucune activité depuis 5 mois
// (règle et exceptions : modules/admin/inactiveBusinesses.ts). Appelé une fois
// par jour par .github/workflows/boutiques-inactives.yml, avec l'en-tête
// « Authorization: Bearer <CRON_SECRET> ».
//
// ?simulation=1 : ne touche à rien et renvoie les boutiques qui seraient
// effacées, pour vérifier avant de laisser la règle agir.
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const expected = Buffer.from(`Bearer ${secret ?? ''}`);
  const received = Buffer.from(request.headers.get('authorization') ?? '');
  if (!secret || received.length !== expected.length || !timingSafeEqual(received, expected)) {
    return NextResponse.json({ success: false }, { status: 401 });
  }

  try {
    const simulation = new URL(request.url).searchParams.get('simulation') === '1';
    const data = await purgeInactiveBusinesses({ simulation });
    return NextResponse.json({ success: true, data });
  } catch (error) {
    return fail(error);
  }
}
