import { timingSafeEqual } from 'node:crypto';
import { prisma } from '@/lib/db/prisma';
import { cleanupRegistrationSecurity } from '@/features/company-registration/security';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 20) return Response.json({ error: 'Cleanup is unavailable.' }, { status: 503 });
  const supplied = Buffer.from(request.headers.get('authorization') ?? '');
  const expected = Buffer.from('Bearer ' + secret);
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return Response.json({ error: 'Unauthorized.' }, { status: 401 });
  try {
    return Response.json(await cleanupRegistrationSecurity(prisma), { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return Response.json({ error: 'Cleanup did not finish.' }, { status: 503 });
  }
}
