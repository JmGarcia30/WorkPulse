import 'server-only';
import { createHash, randomInt, timingSafeEqual } from 'node:crypto';
import type { PrismaClient } from '@prisma/client';
import { consumeAuthenticationAttempt } from '@/features/platform-admin/service';
import { deliverableEmail } from '@/lib/email/delivery-policy';
import { sendWorkPulseManagedEmail } from '@/lib/email/managed-delivery';
import {
  organizationEmailBranding,
  organizationTestEmail,
  renderBrandedEmail,
} from './test-email-template';
import type { EmailActor } from './service';

function hashVerificationCode(organizationId: string, email: string, code: string) {
  return createHash('sha256')
    .update(`${organizationId}:${email.trim().toLowerCase()}:${code.trim()}`)
    .digest('hex');
}

function hashesEqual(a: string, b: string) {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  return bufA.length === bufB.length && timingSafeEqual(bufA, bufB);
}

export async function updateSenderDisplayName(
  db: PrismaClient,
  actor: EmailActor,
  rawName: unknown
): Promise<{ ok: boolean; error?: string; senderDisplayName?: string | null }> {
  const cleaned = String(rawName ?? '')
    .replace(/[\r\n]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (cleaned.length > 100) {
    return { ok: false, error: 'Sender display name must be 100 characters or fewer.' };
  }
  const value = cleaned || null;
  await db.organizationEmailIntegration.upsert({
    where: { organizationId: actor.organizationId },
    create: { organizationId: actor.organizationId, senderDisplayName: value },
    update: { senderDisplayName: value },
  });
  return { ok: true, senderDisplayName: value };
}

export async function requestReplyToVerification(
  db: PrismaClient,
  actor: EmailActor,
  rawEmail: unknown
): Promise<{ ok: boolean; error?: string; pendingEmail?: string }> {
  const parsed = deliverableEmail.safeParse(String(rawEmail ?? '').trim());
  if (!parsed.success) {
    return { ok: false, error: 'Enter a valid work email address for replies.' };
  }
  const email = parsed.data.toLowerCase();

  const allowed = await db.$transaction(tx =>
    consumeAuthenticationAttempt(tx, 'reply-to-verify:' + actor.organizationId, 5)
  );
  if (!allowed) {
    return { ok: false, error: 'Too many verification attempts. Please wait 15 minutes and try again.' };
  }

  const code = String(randomInt(100000, 1000000));
  const codeHash = hashVerificationCode(actor.organizationId, email, code);
  const expiresAt = new Date(Date.now() + 15 * 60_000);

  await db.organizationEmailIntegration.upsert({
    where: { organizationId: actor.organizationId },
    create: {
      organizationId: actor.organizationId,
      pendingReplyToEmail: email,
      pendingReplyToCodeHash: codeHash,
      pendingReplyToExpiresAt: expiresAt,
      pendingReplyToAttempts: 0,
    },
    update: {
      pendingReplyToEmail: email,
      pendingReplyToCodeHash: codeHash,
      pendingReplyToExpiresAt: expiresAt,
      pendingReplyToAttempts: 0,
    },
  });

  const branding = await organizationEmailBranding(db, actor.organizationId);
  const rendered = renderBrandedEmail(branding, {
    subject: `${branding.name} — Verify your WorkPulse reply-to email`,
    greeting: 'Hello,',
    paragraphs: [
      `Enter this 6-digit verification code in WorkPulse Organization Settings to confirm that ${email} can receive replies for ${branding.name}:`,
      `Verification code: ${code}`,
      'This code expires in 15 minutes. If you did not request this change, you can ignore this email.',
    ],
  });

  const delivery = await sendWorkPulseManagedEmail(
    actor.organizationId,
    { ...rendered, to: email },
    {
      category: 'REPLY_TO_VERIFICATION',
      actorId: actor.userId,
      db,
    }
  );

  if (!delivery.success) {
    return {
      ok: false,
      error: delivery.warning || 'Could not send verification email to that address. Verify WorkPulse SMTP configuration.',
    };
  }

  return { ok: true, pendingEmail: email };
}

export async function verifyReplyToCode(
  db: PrismaClient,
  actor: EmailActor,
  rawCode: unknown
): Promise<{ ok: boolean; error?: string; replyToEmail?: string }> {
  const code = String(rawCode ?? '').trim();
  if (!/^\d{6}$/.test(code)) {
    return { ok: false, error: 'Enter the 6-digit verification code sent to your reply-to address.' };
  }

  const record = await db.organizationEmailIntegration.findUnique({
    where: { organizationId: actor.organizationId },
    select: {
      pendingReplyToEmail: true,
      pendingReplyToCodeHash: true,
      pendingReplyToExpiresAt: true,
      pendingReplyToAttempts: true,
    },
  });

  if (!record?.pendingReplyToEmail || !record.pendingReplyToCodeHash || !record.pendingReplyToExpiresAt) {
    return { ok: false, error: 'No pending reply-to verification found. Request a new code.' };
  }
  if (record.pendingReplyToExpiresAt <= new Date()) {
    return { ok: false, error: 'Verification code expired. Request a new verification code.' };
  }
  if (record.pendingReplyToAttempts >= 5) {
    return { ok: false, error: 'Too many incorrect attempts. Request a new verification code.' };
  }

  const expectedHash = hashVerificationCode(actor.organizationId, record.pendingReplyToEmail, code);
  if (!hashesEqual(expectedHash, record.pendingReplyToCodeHash)) {
    await db.organizationEmailIntegration.update({
      where: { organizationId: actor.organizationId },
      data: { pendingReplyToAttempts: { increment: 1 } },
    });
    return { ok: false, error: 'Incorrect verification code. Please check your inbox and try again.' };
  }

  await db.organizationEmailIntegration.update({
    where: { organizationId: actor.organizationId },
    data: {
      replyToEmail: record.pendingReplyToEmail,
      replyToVerifiedAt: new Date(),
      pendingReplyToEmail: null,
      pendingReplyToCodeHash: null,
      pendingReplyToExpiresAt: null,
      pendingReplyToAttempts: 0,
    },
  });

  return { ok: true, replyToEmail: record.pendingReplyToEmail };
}

export async function clearReplyToEmail(db: PrismaClient, actor: EmailActor) {
  await db.organizationEmailIntegration.upsert({
    where: { organizationId: actor.organizationId },
    create: { organizationId: actor.organizationId },
    update: {
      replyToEmail: null,
      replyToVerifiedAt: null,
      pendingReplyToEmail: null,
      pendingReplyToCodeHash: null,
      pendingReplyToExpiresAt: null,
      pendingReplyToAttempts: 0,
    },
  });
}

export async function sendManagedTestEmail(
  db: PrismaClient,
  actor: EmailActor,
  recipient: unknown
): Promise<{ success: boolean; code: string; recipient?: string; warning?: string }> {
  const parsed = deliverableEmail.safeParse(String(recipient ?? '').trim());
  if (!parsed.success) {
    return { success: false, code: 'INVALID_TEST_RECIPIENT', warning: 'Enter a valid deliverable recipient email address.' };
  }

  const allowed = await db.$transaction(tx =>
    consumeAuthenticationAttempt(tx, 'email-integration-test:' + actor.organizationId, 5)
  );
  if (!allowed) {
    return { success: false, code: 'TEST_LIMIT', warning: 'Too many test emails sent recently. Please wait 15 minutes.' };
  }

  const message = await organizationTestEmail(db, actor.organizationId);
  const result = await sendWorkPulseManagedEmail(
    actor.organizationId,
    { ...message, to: parsed.data },
    {
      category: 'TEST_EMAIL',
      actorId: actor.userId,
      dedupeKey: `test:${parsed.data.toLowerCase()}`,
      db,
    }
  );
  return {
    success: result.success,
    code: result.code,
    recipient: parsed.data,
    ...(result.warning ? { warning: result.warning } : {}),
  };
}
