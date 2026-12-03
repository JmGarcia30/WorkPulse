import 'server-only';
import { createHmac } from 'node:crypto';
import { isIP } from 'node:net';
import type { Prisma, PrismaClient } from '@prisma/client';
import { z } from 'zod';

export type RegistrationOperation = 'signup' | 'resend' | 'verify';
type Category = 'CAPTCHA_MISSING' | 'CAPTCHA_REJECTED' | 'CAPTCHA_EXPIRED_OR_REPLAYED' | 'CAPTCHA_UNAVAILABLE' |
  'RATE_LIMITED' | 'INVALID_INPUT' | 'VERIFICATION_REJECTED' | 'DUPLICATE_APPLICATION' | 'VERIFICATION_SENT' | 'EMAIL_VERIFIED';

export const suspiciousCategories = ['CAPTCHA_REJECTED', 'CAPTCHA_EXPIRED_OR_REPLAYED', 'RATE_LIMITED',
  'VERIFICATION_REJECTED', 'DUPLICATE_APPLICATION'] as const;

export function recentRegistrationActivity(db: PrismaClient, emailKeys: string[]) {
  const since = new Date(Date.now() - 7 * 24 * 60 * 60_000);
  return Promise.all([
    db.registrationSecurityEvent.groupBy({ by: ['emailKey'], where: { emailKey: { in: emailKeys }, category: { in: [...suspiciousCategories] }, createdAt: { gte: since } }, _count: true }),
    db.registrationSecurityEvent.groupBy({ by: ['category'], where: { createdAt: { gte: since }, actorAdministratorId: null, category: { not: 'CAPTCHA_REDEEMED' } }, _count: true }),
  ]);
}

export function registrationFingerprint(value: string, scope: 'email' | 'source' | 'event' | 'captcha') {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) throw new Error('Registration security requires the session signing secret.');
  return createHmac('sha256', secret).update(scope).update('\0').update(value).digest('hex');
}

export function registrationClientIp(headers: Headers, hostname: string) {
  const header = process.env.WORKPULSE_REGISTRATION_IP_HEADER?.trim().toLowerCase();
  if (!header) return hostname === 'localhost' ? '127.0.0.1' : null;
  const value = headers.get(header)?.trim();
  if (!value || !isIP(value)) return null;
  if (isIP(value) === 4) return value;
  const normalized = new URL('http://[' + value + ']').hostname.slice(1, -1);
  const mapped = /^::ffff:([\da-f]{1,4}):([\da-f]{1,4})$/.exec(normalized);
  if (!mapped) return normalized;
  const high = Number.parseInt(mapped[1], 16), low = Number.parseInt(mapped[2], 16);
  return [high >> 8, high & 255, low >> 8, low & 255].join('.');
}

const resultSchema = z.object({
  success: z.boolean(),
  hostname: z.string().optional(),
  action: z.string().optional(),
  challenge_ts: z.string().optional(),
  'error-codes': z.array(z.string()).optional(),
});

export async function verifyTurnstile(token: unknown, hostname: string, action: 'signup' | 'resend', ip: string) {
  if (typeof token !== 'string' || !token.trim() || token.length > 2048) return 'CAPTCHA_MISSING';
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) return 'CAPTCHA_UNAVAILABLE';
  try {
    const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST', body: new URLSearchParams({ secret, response: token, remoteip: ip }),
      signal: AbortSignal.timeout(5000), redirect: 'error', cache: 'no-store',
    });
    if (!response.ok) return 'CAPTCHA_UNAVAILABLE';
    const result = resultSchema.safeParse(await response.json());
    if (!result.success) return 'CAPTCHA_UNAVAILABLE';
    const answer = result.data;
    if (!answer.success) {
      const codes = answer['error-codes'] ?? [];
      if (codes.some(code => ['invalid-input-secret', 'missing-input-secret', 'internal-error'].includes(code))) return 'CAPTCHA_UNAVAILABLE';
      return codes.includes('timeout-or-duplicate') ? 'CAPTCHA_EXPIRED_OR_REPLAYED' : 'CAPTCHA_REJECTED';
    }
    if (answer.hostname !== hostname || answer.action !== action) return 'CAPTCHA_REJECTED';
    const age = Date.now() - Date.parse(answer.challenge_ts ?? '');
    return Number.isFinite(age) && age >= -30_000 && age <= 300_000 ? null : 'CAPTCHA_EXPIRED_OR_REPLAYED';
  } catch {
    return 'CAPTCHA_UNAVAILABLE';
  }
}

export async function auditRegistration(db: PrismaClient, input: { operation: RegistrationOperation | 'application'; category: Category; ip: string; email?: string }) {
  const sourceKey = registrationFingerprint(input.ip, 'source');
  const email = z.email().safeParse(input.email?.trim().toLowerCase());
  // Coalesce repeated bursts. Untrusted input and full addresses are never stored.
  const bucket = Math.floor(Date.now() / (15 * 60_000));
  const emailKey = email.success ? registrationFingerprint(email.data, 'email') : undefined;
  const dedupeKey = registrationFingerprint([sourceKey, input.operation, input.category, bucket,
    input.category === 'EMAIL_VERIFIED' || input.category === 'VERIFICATION_SENT' ? emailKey : ''].join(':'), 'event');
  await db.registrationSecurityEvent.createMany({ data: { category: input.category, operation: input.operation, sourceKey, emailKey, dedupeKey }, skipDuplicates: true });
}

export async function registrationRequestGate(db: PrismaClient, input: {
  operation: RegistrationOperation; ip: string; hostname: string; token: unknown; email?: string;
}) {
  const key = registrationFingerprint(input.ip, 'source');
  const send = input.operation !== 'verify';
  const limit = await db.$transaction(async tx => {
    if (!await consumeIngress(tx, 'global:' + (send ? 'send' : 'verify'), send ? 300 : 1000)) return 'global';
    return await consumeIngress(tx, 'ip:' + (send ? 'send:' : 'verify:') + key, send ? 12 : 40) ? null : 'ip';
  });
  let category: Category | null = limit ? 'RATE_LIMITED' : null;
  if (!limit && input.operation !== 'verify') {
    category = await verifyTurnstile(input.token, input.hostname, input.operation, input.ip);
    if (!category) {
      const claim = registrationFingerprint(String(input.token), 'captcha');
      const result = await db.registrationSecurityEvent.createMany({ data: {
        category: 'CAPTCHA_REDEEMED', operation: input.operation, dedupeKey: claim,
      }, skipDuplicates: true });
      if (!result.count) category = 'CAPTCHA_EXPIRED_OR_REPLAYED';
    }
  }
  if (category) await auditRegistration(db, limit === 'global'
    ? { operation: input.operation, ip: 'global', category }
    : { ...input, category });
  return category;
}

async function consumeIngress(tx: Prisma.TransactionClient, key: string, limit: number) {
  const now = new Date(), cutoff = new Date(now.getTime() - 15 * 60_000);
  const modified = await tx.$executeRaw`
    INSERT INTO "RegistrationIngressBudget" ("key", "attempts", "windowStart") VALUES (${key}, 1, ${now})
    ON CONFLICT ("key") DO UPDATE SET
      "windowStart" = CASE WHEN "RegistrationIngressBudget"."windowStart" <= ${cutoff} THEN ${now} ELSE "RegistrationIngressBudget"."windowStart" END,
      "attempts" = CASE WHEN "RegistrationIngressBudget"."windowStart" <= ${cutoff} THEN 1 ELSE "RegistrationIngressBudget"."attempts" + 1 END
    WHERE "RegistrationIngressBudget"."windowStart" <= ${cutoff} OR "RegistrationIngressBudget"."attempts" < ${limit}`;
  return modified === 1;
}

export async function cleanupRegistrationSecurity(db: PrismaClient, now = new Date()) {
  const draftCutoff = new Date(now.getTime() - 30 * 24 * 60 * 60_000);
  const replayCutoff = new Date(now.getTime() - 24 * 60 * 60_000);
  const removed = await db.$transaction(async tx => {
    // Lock both rows without waiting on submissions or renewals. Only unsubmitted
    // records are eligible, including registrations that never verified an email.
    const drafts = await tx.$queryRaw<{ id: string }[]>`
      SELECT r.id FROM "CompanyRegistration" r JOIN "WorkspaceApplication" a ON a."registrationId" = r.id
      WHERE a.status = 'DRAFT' AND r."organizationId" IS NULL
        AND GREATEST(r."updatedAt", a."updatedAt") < ${draftCutoff}
      ORDER BY a."updatedAt" LIMIT 500 FOR UPDATE OF r, a SKIP LOCKED`;
    const unverified = await tx.$queryRaw<{ id: string }[]>`
      SELECT r.id FROM "CompanyRegistration" r
      WHERE r."verifiedAt" IS NULL AND r."organizationId" IS NULL AND r."updatedAt" < ${draftCutoff}
        AND NOT EXISTS (SELECT 1 FROM "WorkspaceApplication" a WHERE a."registrationId" = r.id)
      ORDER BY r."updatedAt" LIMIT 500 FOR UPDATE OF r SKIP LOCKED`;
    const draftIds = drafts.map(row => row.id);
    await tx.workspaceApplication.deleteMany({ where: { registrationId: { in: draftIds }, status: 'DRAFT' } });
    const registrations = await tx.companyRegistration.deleteMany({ where: { id: { in: [...draftIds, ...unverified.map(row => row.id)] } } });
    // Decisions and notification attempts are retained. Replay claims are kept
    // for a full day, beyond the provider's five-minute token lifetime.
    const deleted = await tx.registrationSecurityEvent.deleteMany({ where: { actorAdministratorId: null,
      OR: [{ category: 'CAPTCHA_REDEEMED', createdAt: { lt: replayCutoff } },
        { category: { not: 'CAPTCHA_REDEEMED' }, createdAt: { lt: draftCutoff } }],
    } });
    await tx.registrationIngressBudget.deleteMany({ where: { windowStart: { lt: replayCutoff } } });
    return { registrations: registrations.count, events: deleted.count };
  }, { timeout: 30_000 });
  return removed;
}
