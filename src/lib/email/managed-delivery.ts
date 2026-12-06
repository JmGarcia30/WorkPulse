import 'server-only';
import { createHash } from 'node:crypto';
import nodemailer from 'nodemailer';
import { Prisma, type PrismaClient } from '@prisma/client';
import { prisma as defaultPrisma } from '@/lib/db/prisma';
import { isSagaOrganizationSlug } from '@/lib/tenant/saga';
import { organizationEmailBranding } from '@/features/email-integration/test-email-template';
import { sendOrganizationEmail, type CompanyEmail } from '@/features/email-integration/service';
import { emailMessage } from '@/features/email-integration/messages';
import { deliverableEmail, emailDeliveryAllowed } from './delivery-policy';

export type ManagedEmailCategory =
  | 'ORG_ACTIVATION'
  | 'EMPLOYEE_ACTIVATION'
  | 'HR_WORKFLOW'
  | 'TEST_EMAIL'
  | 'REPLY_TO_VERIFICATION';

export type ManagedEmailResult = {
  success: boolean;
  mode: 'workpulse_managed' | 'gmail_api' | 'not_sent';
  id: string;
  code: string;
  warning?: string;
};

function unquoteEnv(value: string | undefined) {
  const clean = (value ?? '').trim();
  if (
    clean.length >= 2 &&
    ((clean.startsWith('"') && clean.endsWith('"')) || (clean.startsWith("'") && clean.endsWith("'")))
  ) {
    return clean.slice(1, -1);
  }
  return clean;
}

export function managedPlatformSmtpConfig() {
  const host = unquoteEnv(process.env.PLATFORM_SMTP_HOST);
  const user = unquoteEnv(process.env.PLATFORM_SMTP_USER);
  const pass = unquoteEnv(process.env.PLATFORM_SMTP_PASSWORD);
  const from = unquoteEnv(process.env.PLATFORM_EMAIL_FROM);
  const port = Number(unquoteEnv(process.env.PLATFORM_SMTP_PORT) || '587');
  const configured = Boolean(host && user && pass && deliverableEmail.safeParse(from).success);
  return {
    configured,
    host,
    user,
    pass,
    from,
    port: Number.isInteger(port) && port > 0 && port <= 65535 ? port : 587,
  };
}

function sanitizeHeaderDisplayName(value: string) {
  const cleaned = value.replace(/[\r\n"<>]+/g, ' ').replace(/\s+/g, ' ').trim();
  return (cleaned || 'WorkPulse Organization').slice(0, 100);
}

function hashRecipient(email: string) {
  return createHash('sha256').update(email.trim().toLowerCase()).digest('hex');
}

function recipientDomain(email: string) {
  return (email.trim().split('@')[1] || '').toLowerCase().slice(0, 255);
}

function startOfUtcDay(now: Date) {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

function nextUtcDay(now: Date) {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
}

export async function recordEmailAudit(
  db: PrismaClient | Prisma.TransactionClient,
  input: {
    organizationId?: string | null;
    actorId?: string | null;
    category: string;
    channel: string;
    to: string;
    dedupeKey?: string;
    status: 'SENT' | 'FAILED' | 'RATE_LIMITED' | 'BLOCKED' | 'DUPLICATE_SKIPPED';
    errorCode?: string;
  }
) {
  await db.organizationEmailAudit.create({
    data: {
      organizationId: input.organizationId ?? null,
      actorId: input.actorId ?? null,
      category: input.category,
      channel: input.channel,
      recipientHash: hashRecipient(input.to),
      recipientDomain: recipientDomain(input.to),
      dedupeKey: input.dedupeKey ?? null,
      status: input.status,
      errorCode: input.errorCode ?? null,
    },
  });
}

async function reserveManagedQuota(
  db: PrismaClient,
  organizationId: string,
  category: ManagedEmailCategory,
  to: string,
  actorId?: string,
  dedupeKey?: string
): Promise<{ ok: true } | { ok: false; code: string }> {
  const now = new Date();
  const orgHourlyLimit = Math.max(1, Number(process.env.WORKPULSE_ORG_HOURLY_EMAIL_LIMIT || '30'));
  const orgDailyLimit = Math.max(1, Number(process.env.WORKPULSE_ORG_DAILY_EMAIL_LIMIT || '100'));
  const globalDailyLimit = Math.max(50, Number(process.env.WORKPULSE_GLOBAL_DAILY_EMAIL_LIMIT || '450'));
  const dayStart = startOfUtcDay(now);

  return db.$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM "Organization" WHERE id = ${organizationId} FOR UPDATE`;

    if (dedupeKey) {
      const recentCutoff = new Date(now.getTime() - 30_000);
      const duplicate = await tx.organizationEmailAudit.findFirst({
        where: {
          organizationId,
          dedupeKey,
          status: 'SENT',
          createdAt: { gte: recentCutoff },
        },
        select: { id: true },
      });
      if (duplicate) {
        await recordEmailAudit(tx, {
          organizationId,
          actorId,
          category,
          channel: 'workpulse_managed',
          to,
          dedupeKey,
          status: 'DUPLICATE_SKIPPED',
          errorCode: 'DUPLICATE_SUPPRESSED',
        });
        return { ok: false, code: 'DUPLICATE_SUPPRESSED' };
      }
    }

    const globalSentToday = await tx.organizationEmailAudit.count({
      where: {
        channel: 'workpulse_managed',
        status: 'SENT',
        createdAt: { gte: dayStart },
      },
    });
    if (globalSentToday >= globalDailyLimit) {
      await recordEmailAudit(tx, {
        organizationId,
        actorId,
        category,
        channel: 'workpulse_managed',
        to,
        dedupeKey,
        status: 'RATE_LIMITED',
        errorCode: 'GLOBAL_SENDING_LIMIT',
      });
      return { ok: false, code: 'SENDING_LIMIT' };
    }

    const integration = await tx.organizationEmailIntegration.findUnique({
      where: { organizationId },
      select: {
        hourlySendCount: true,
        hourlySendResetAt: true,
        dailySendCount: true,
        dailySendResetAt: true,
      },
    });

    const hourlyResetExpired = !integration?.hourlySendResetAt || integration.hourlySendResetAt <= now;
    const dailyResetExpired = !integration?.dailySendResetAt || integration.dailySendResetAt <= now;
    const nextHourlyCount = (hourlyResetExpired ? 0 : integration?.hourlySendCount ?? 0) + 1;
    const nextDailyCount = (dailyResetExpired ? 0 : integration?.dailySendCount ?? 0) + 1;

    if (nextHourlyCount > orgHourlyLimit || nextDailyCount > orgDailyLimit) {
      await recordEmailAudit(tx, {
        organizationId,
        actorId,
        category,
        channel: 'workpulse_managed',
        to,
        dedupeKey,
        status: 'RATE_LIMITED',
        errorCode: 'ORG_SENDING_LIMIT',
      });
      return { ok: false, code: 'SENDING_LIMIT' };
    }

    await tx.organizationEmailIntegration.upsert({
      where: { organizationId },
      create: {
        organizationId,
        hourlySendCount: 1,
        hourlySendResetAt: new Date(now.getTime() + 3600_000),
        dailySendCount: 1,
        dailySendResetAt: nextUtcDay(now),
      },
      update: {
        hourlySendCount: nextHourlyCount,
        hourlySendResetAt: hourlyResetExpired ? new Date(now.getTime() + 3600_000) : integration.hourlySendResetAt,
        dailySendCount: nextDailyCount,
        dailySendResetAt: dailyResetExpired ? nextUtcDay(now) : integration.dailySendResetAt,
      },
    });

    return { ok: true };
  });
}

export async function sendWorkPulseManagedEmail(
  organizationId: string,
  message: CompanyEmail,
  options: {
    category: ManagedEmailCategory;
    actorId?: string;
    dedupeKey?: string;
    db?: PrismaClient;
  }
): Promise<ManagedEmailResult> {
  const db = options.db ?? defaultPrisma;
  const org = await db.organization.findUnique({
    where: { id: organizationId },
    select: {
      id: true,
      slug: true,
      emailIntegration: {
        select: {
          status: true,
          credentials: true,
          email: true,
          testedAt: true,
        },
      },
    },
  });

  if (!org) {
    return {
      success: false,
      mode: 'not_sent',
      id: '',
      code: 'ORGANIZATION_NOT_FOUND',
      warning: 'Organization not found.',
    };
  }

  // Optional per-organization Gmail OAuth: if explicitly connected and verified via test email, use it.
  const hasActiveGmail =
    !isSagaOrganizationSlug(org.slug) &&
    org.emailIntegration?.status === 'CONNECTED' &&
    Boolean(org.emailIntegration.credentials) &&
    Boolean(org.emailIntegration.email) &&
    Boolean(org.emailIntegration.testedAt);

  if (hasActiveGmail) {
    if (!emailDeliveryAllowed(message.to, 'gmail', { approvedOrganization: true })) {
      await recordEmailAudit(db, {
        organizationId,
        actorId: options.actorId,
        category: options.category,
        channel: 'gmail_api',
        to: message.to,
        dedupeKey: options.dedupeKey,
        status: 'BLOCKED',
        errorCode: 'DELIVERY_BLOCKED',
      });
      return {
        success: false,
        mode: 'not_sent',
        id: '',
        code: 'DELIVERY_BLOCKED',
        warning: 'Recipient address is not permitted for delivery.',
      };
    }
    const gmailResult = await sendOrganizationEmail(db, organizationId, message);
    await recordEmailAudit(db, {
      organizationId,
      actorId: options.actorId,
      category: options.category,
      channel: 'gmail_api',
      to: message.to,
      dedupeKey: options.dedupeKey,
      status: gmailResult.success ? 'SENT' : 'FAILED',
      errorCode: gmailResult.success ? undefined : gmailResult.code,
    });
    return {
      success: gmailResult.success,
      mode: 'gmail_api',
      id: '',
      code: gmailResult.code,
      ...(gmailResult.success ? {} : { warning: emailMessage(gmailResult.code) }),
    };
  }

  if (!emailDeliveryAllowed(message.to, 'managed', { approvedOrganization: true })) {
    await recordEmailAudit(db, {
      organizationId,
      actorId: options.actorId,
      category: options.category,
      channel: 'workpulse_managed',
      to: message.to,
      dedupeKey: options.dedupeKey,
      status: 'BLOCKED',
      errorCode: 'DELIVERY_BLOCKED',
    });
    return {
      success: false,
      mode: 'not_sent',
      id: '',
      code: 'DELIVERY_BLOCKED',
      warning: 'Enter a valid deliverable recipient email address.',
    };
  }

  const smtpConfig = managedPlatformSmtpConfig();
  if (!smtpConfig.configured) {
    await recordEmailAudit(db, {
      organizationId,
      actorId: options.actorId,
      category: options.category,
      channel: 'workpulse_managed',
      to: message.to,
      dedupeKey: options.dedupeKey,
      status: 'FAILED',
      errorCode: 'SMTP_NOT_CONFIGURED',
    });
    return {
      success: false,
      mode: 'not_sent',
      id: '',
      code: 'SMTP_NOT_CONFIGURED',
      warning: 'WorkPulse email delivery is not configured yet.',
    };
  }

  const quota = await reserveManagedQuota(
    db,
    organizationId,
    options.category,
    message.to,
    options.actorId,
    options.dedupeKey
  );
  if (!quota.ok) {
    return {
      success: false,
      mode: 'not_sent',
      id: '',
      code: quota.code,
      warning:
        quota.code === 'DUPLICATE_SUPPRESSED'
          ? 'A matching email was already sent to this recipient moments ago.'
          : 'Organization sending limit reached. Please try again later.',
    };
  }

  const branding = await organizationEmailBranding(db, organizationId);
  const senderDisplay = sanitizeHeaderDisplayName(`${branding.senderDisplayName || branding.name} via WorkPulse`);
  const plainText =
    message.text || message.html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

  try {
    const transporter = nodemailer.createTransport({
      host: smtpConfig.host,
      port: smtpConfig.port,
      secure: smtpConfig.port === 465,
      requireTLS: smtpConfig.port !== 465,
      auth: { user: smtpConfig.user, pass: smtpConfig.pass },
      connectionTimeout: 8000,
      greetingTimeout: 8000,
      socketTimeout: 12000,
    });

    const info = await transporter.sendMail({
      from: { name: senderDisplay, address: smtpConfig.from },
      ...(branding.replyToEmail ? { replyTo: branding.replyToEmail } : {}),
      to: message.to,
      subject: message.subject.replace(/[\r\n]+/g, ' '),
      text: plainText,
      html: message.html,
      attachments: message.inlineLogo
        ? [
            {
              filename: 'organization-logo',
              content: message.inlineLogo.content,
              contentType: message.inlineLogo.contentType,
              cid: message.inlineLogo.cid,
              contentDisposition: 'inline',
            },
          ]
        : undefined,
    });

    const accepted = info.accepted.length > 0 && info.rejected.length === 0;
    await db.organizationEmailIntegration.upsert({
      where: { organizationId },
      create: { organizationId, lastSentAt: new Date() },
      update: { lastSentAt: new Date() },
    });
    await recordEmailAudit(db, {
      organizationId,
      actorId: options.actorId,
      category: options.category,
      channel: 'workpulse_managed',
      to: message.to,
      dedupeKey: options.dedupeKey,
      status: accepted ? 'SENT' : 'FAILED',
      errorCode: accepted ? undefined : 'SEND_FAILED',
    });

    return {
      success: accepted,
      mode: accepted ? 'workpulse_managed' : 'not_sent',
      id: info.messageId || '',
      code: accepted ? 'SENT' : 'SEND_FAILED',
      ...(accepted ? {} : { warning: 'Email delivery could not be confirmed by the mail server.' }),
    };
  } catch (error) {
    const errCode =
      error && typeof error === 'object' && 'code' in error && typeof error.code === 'string'
        ? error.code
        : 'SEND_FAILED';
    console.warn('[WorkPulse Managed Email] SMTP delivery failed:', { organizationId, category: options.category, errCode });
    await recordEmailAudit(db, {
      organizationId,
      actorId: options.actorId,
      category: options.category,
      channel: 'workpulse_managed',
      to: message.to,
      dedupeKey: options.dedupeKey,
      status: 'FAILED',
      errorCode: 'SEND_FAILED',
    });
    return {
      success: false,
      mode: 'not_sent',
      id: '',
      code: 'SEND_FAILED',
      warning: 'Email delivery failed. Verify WorkPulse SMTP configuration and try again.',
    };
  }
}
