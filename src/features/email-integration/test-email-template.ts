import { isSagaOrganizationSlug } from '@/lib/tenant/saga';
import { readableForeground } from '@/features/organization-branding/schema';
import { publicOrigin, tenantOrigin } from '@/lib/tenant/host';
import 'server-only';
import { readFile, realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import type { Prisma } from '@prisma/client';
import { localStorageProvider } from '@/lib/storage';
import type { CompanyEmail } from './service';
import type { EmailInlineLogo } from './google';

const escape = (value: string) => value.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char] || char);
const logoCid = 'workpulse-organization-logo';
const maxLogoBytes = 2 * 1024 * 1024;
const mimeTypes: Record<string, string> = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp' };

export function publicEmailLogoUrl(value: string | null | undefined) {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password ? url.href : undefined;
  } catch { return undefined; }
}

export type EmailBranding = {
  name: string;
  slug: string;
  logoUrl?: string;
  inlineLogo?: EmailInlineLogo;
  timeZone?: string;
  primaryColor?: string;
  accentColor?: string;
  senderDisplayName?: string;
  replyToEmail?: string;
  workspaceUrl?: string;
};

export type BrandedEmailContent = {
  subject: string; greeting: string; paragraphs: string[]; hrDepartment?: boolean;
  details?: { label: string; value: string }[]; action?: { label: string; url: string }; signature?: boolean;
};

export function emailOrganizationName(branding: EmailBranding) {
  return isSagaOrganizationSlug(branding.slug) ? 'St. Aloysius Gonzaga Academy' : branding.name.replace(/\s+/g, ' ').trim();
}

export function renderBrandedEmail(branding: EmailBranding, content: BrandedEmailContent): Omit<CompanyEmail, 'to'> {
  const name = emailOrganizationName(branding);
  const senderDisplay = (branding.senderDisplayName || name).replace(/[\r\n]+/g, ' ').trim();
  const heading = isSagaOrganizationSlug(branding.slug) || content.hrDepartment ? name + ' – Human Resources Department' : name;
  const primaryColor = /^#[0-9a-fA-F]{6}$/.test(branding.primaryColor || '') ? branding.primaryColor! : '#282934';
  const accentColor = /^#[0-9a-fA-F]{6}$/.test(branding.accentColor || '') ? branding.accentColor! : '#167D77';
  const primaryForeground = readableForeground(primaryColor);
  const logo = branding.inlineLogo ? 'cid:' + branding.inlineLogo.cid : publicEmailLogoUrl(branding.logoUrl);
  const lines = (value: string) => escape(value).replace(/\r?\n/g, '<br/>');
  const actionUrl = publicEmailLogoUrl(content.action?.url);
  const details = (content.details || []).filter(item => item.value.trim());
  const signature = content.signature ? `Kind regards,\nHuman Resources Department\n${name}` : '';
  const actionText = actionUrl && content.action ? `${content.action.label}: ${actionUrl}` : '';
  const replyNote = branding.replyToEmail ? `Replies go to ${branding.replyToEmail}.` : '';
  const footerLine = `Sent by ${senderDisplay} via WorkPulse${replyNote ? ' · ' + replyNote : ''}`;
  const body = `<p style="margin:0 0 16px">${lines(content.greeting)}</p>${content.paragraphs.map(paragraph => `<p style="margin:0 0 16px">${lines(paragraph)}</p>`).join('')}${details.length ? `<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;margin:0 0 20px">${details.map(detail => `<tr><td style="padding:6px 12px 6px 0;vertical-align:top;font-weight:600;color:#282934">${escape(detail.label)}</td><td style="padding:6px 0;vertical-align:top;color:#243244">${lines(detail.value)}</td></tr>`).join('')}</table>` : ''}${actionUrl && content.action ? `<p style="margin:0 0 20px"><a href="${escape(actionUrl)}" style="display:inline-block;padding:10px 18px;border-radius:6px;background:${escape(primaryColor)};color:${escape(primaryForeground)};font-weight:600;text-decoration:none">${escape(content.action.label)}</a></p>` : ''}${signature ? `<p style="margin:20px 0 0">${lines(signature)}</p>` : ''}`;
  return {
    subject: content.subject.replace(/[\r\n]+/g, ' '),
    text: [heading, content.greeting, ...content.paragraphs, ...details.map(detail => `${detail.label}: ${detail.value}`), actionText, signature, footerLine].filter(Boolean).join('\n\n'),
    html: `<!doctype html><html><body style="margin:0;padding:24px 12px;background:#f5f6f8;color:#243244;font-family:Arial,Helvetica,sans-serif"><table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:8px;overflow:hidden"><tr><td style="height:4px;background:${escape(accentColor)};font-size:0;line-height:0">&nbsp;</td></tr><tr><td style="padding:26px 28px 20px;border-bottom:1px solid #e2e8f0">${logo ? `<img src="${escape(logo)}" alt="${escape(name)} logo" width="64" height="64" style="display:block;max-width:64px;height:auto;margin:0 0 14px;border:0;border-radius:6px" />` : ''}<h1 style="margin:0;font-size:20px;line-height:1.45;font-weight:600;color:#1e293b">${escape(heading)}</h1></td></tr><tr><td style="padding:24px 28px;font-size:15px;line-height:1.7">${body}</td></tr><tr><td style="padding:16px 28px;border-top:1px solid #e2e8f0;background:#faf8f6;color:#64748b;font-size:12px;line-height:1.5">${escape(footerLine)}</td></tr></table></body></html>`,
    ...(branding.inlineLogo ? { inlineLogo: branding.inlineLogo } : {}),
  };
}

export function renderTestEmail(branding: EmailBranding): Omit<CompanyEmail, 'to'> {
  return renderBrandedEmail(branding, {
    subject: emailOrganizationName(branding) + ' — Email delivery test',
    greeting: 'Hello,',
    paragraphs: [
      `This is a test email from ${emailOrganizationName(branding)} sent through WorkPulse.`,
      branding.replyToEmail
        ? `Replies to this message are configured to go to ${branding.replyToEmail}.`
        : 'You can verify an organization reply-to email address under Email Integration in Organization Settings.',
    ],
  });
}

function inlineImage(buffer: Buffer, contentType: string): EmailInlineLogo | undefined {
  return buffer.length > 0 && buffer.length <= maxLogoBytes && Object.values(mimeTypes).includes(contentType)
    ? { content: buffer, contentType, cid: logoCid } : undefined;
}
async function optionalStoredLogo(key: string) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const file = await Promise.race([
      localStorageProvider.get(key),
      new Promise<never>((_, reject) => { timer = setTimeout(() => reject(Error('LOGO_TIMEOUT')), 2000); }),
    ]);
    return inlineImage(file.buffer, file.contentType);
  } catch { return undefined; }
  finally { if (timer) clearTimeout(timer); }
}
async function optionalPublicFile(value: string) {
  if (!value.startsWith('/') || value.startsWith('//')) return undefined;
  try {
    const pathname = decodeURIComponent(new URL(value, 'https://local.invalid').pathname);
    const root = await realpath(path.resolve('public'));
    const filename = await realpath(path.resolve(root, '.' + pathname));
    if (!filename.startsWith(root + path.sep)) return undefined;
    const contentType = mimeTypes[path.extname(filename).toLowerCase()];
    if (!contentType || (await stat(filename)).size > maxLogoBytes) return undefined;
    return inlineImage(await readFile(filename), contentType);
  } catch { return undefined; }
}

export async function organizationEmailBranding(tx: Pick<Prisma.TransactionClient, 'organization'>, organizationId: string): Promise<EmailBranding> {
  const org = await tx.organization.findUniqueOrThrow({ where: { id: organizationId }, select: {
    id: true, name: true, slug: true, logoUrl: true, timeZone: true,
    branding: { select: { displayName: true, logoStorageKey: true, primaryColor: true, accentColor: true } },
    emailIntegration: { select: { senderDisplayName: true, replyToEmail: true, replyToVerifiedAt: true } },
  } });
  let inlineLogo: EmailInlineLogo | undefined;
  const key = org.branding?.logoStorageKey;
  // Uploaded logos are private. Read only the selected tenant's namespace and
  // embed bytes, never a private storage key or an authenticated image endpoint.
  if (key) {
    const prefix = [`branding-${org.id}/`, `workpulse/branding-${org.id}/`].find(value => key.startsWith(value));
    if (prefix && /^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(key.slice(prefix.length))) inlineLogo = await optionalStoredLogo(key);
  }
  const publicLogo = publicEmailLogoUrl(org.logoUrl);
  if (!inlineLogo && !publicLogo && org.logoUrl) inlineLogo = await optionalPublicFile(org.logoUrl);
  const displayName = org.branding?.displayName?.trim() || org.name;
  const verifiedReplyTo =
    org.emailIntegration?.replyToEmail && org.emailIntegration?.replyToVerifiedAt
      ? org.emailIntegration.replyToEmail
      : undefined;
  let workspaceUrl: string | undefined;
  try {
    workspaceUrl = tenantOrigin(org.slug);
  } catch {
    workspaceUrl = publicOrigin();
  }
  return {
    name: displayName,
    slug: org.slug,
    logoUrl: publicLogo,
    inlineLogo,
    timeZone: org.timeZone,
    primaryColor: org.branding?.primaryColor || '#282934',
    accentColor: org.branding?.accentColor || '#167D77',
    senderDisplayName: org.emailIntegration?.senderDisplayName?.trim() || displayName,
    replyToEmail: verifiedReplyTo,
    workspaceUrl,
  };
}
export async function organizationTestEmail(tx: Prisma.TransactionClient, organizationId: string) {
  return renderTestEmail(await organizationEmailBranding(tx, organizationId));
}
