import 'server-only';
import { cookies } from 'next/headers';
import { getServiceSession, requireOrganizationService } from '@/lib/auth/service-access';
import { prisma } from '@/lib/db/prisma';
import { resolveRequestTenant } from '@/lib/tenant/server';
import { createRfidService, isRfidAdministrator, RfidError } from './rfid-service';

export const RFID_COOKIE = process.env.NODE_ENV === 'production' ? '__Host-workpulse_rfid_kiosk' : 'workpulse_rfid_kiosk';
// Keep card digests stable when the session-signing key is rotated.
// Existing installations retain the fallback until their RFID key is separated.
export const rfidService = () => createRfidService(prisma, process.env.RFID_CARD_SECRET ?? process.env.SESSION_SECRET ?? '');

export async function rfidHRContext() {
  const user = await getServiceSession('ATTENDANCE');
  if (!user || !isRfidAdministrator(user.role)) throw new RfidError('UNAUTHORIZED', 'HR administrator access is required.');
  return { organizationId: user.organizationId, actorUserId: user.userId };
}

export async function rfidKioskContext() {
  const tenant = await resolveRequestTenant();
  const token = (await cookies()).get(RFID_COOKIE)?.value;
  if (!tenant || !token) throw new RfidError('KIOSK_EXPIRED', 'Kiosk session expired. Ask HR to authorize this device.');
  await requireOrganizationService(tenant.organizationId, 'ATTENDANCE');
  return { organizationId: tenant.organizationId, token };
}

export function rfidFailure(error: unknown) {
  if (error instanceof RfidError) {
    if (['UNAUTHORIZED', 'KIOSK_EXPIRED', 'INVALID_ORIGIN', 'THROTTLED', 'IDEMPOTENCY_CONFLICT'].includes(error.code)) console.warn('RFID request rejected.', { code: error.code });
    return { error: error.message, code: error.code };
  }
  // Never return Prisma messages, connection strings, hashes, or raw scan input.
  const databaseCode = error instanceof Error && 'code' in error && /^P\d{4}$/.test(String(error.code)) ? String(error.code) : undefined;
  console.error('RFID operation failed.', JSON.stringify({ code: 'RFID_UNAVAILABLE', databaseCode }));
  return { error: 'Attendance service is temporarily unavailable. Please try again.', code: 'UNAVAILABLE' };
}
