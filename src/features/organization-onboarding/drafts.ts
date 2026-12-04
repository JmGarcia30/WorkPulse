import 'server-only';
import { randomBytes } from 'node:crypto';
import { Prisma, type PrismaClient } from '@prisma/client';
import { hashActivationToken, isActivationTokenFormatValid } from '@/features/employee-self-service/activation';
import { validateBrandImage } from '@/features/organization-branding/assets';
import sharp from 'sharp';
import { configuration, consentVersion, draftConfiguration, sections, type Configuration, type Section } from './schema';

export const sessionSeconds = 7 * 24 * 60 * 60;
export const logoLimit = 512 * 1024;
export const sessionCookie = process.env.NODE_ENV === 'production' ? '__Host-workpulse_onboarding' : 'workpulse_onboarding';
export class ApplicationError extends Error {
  constructor(message: string, public readonly code?: 'DUPLICATE_APPLICATION') { super(message); }
}

export async function lockApplication(tx: Prisma.TransactionClient, registrationId: string) {
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${'workspace-application:' + registrationId}, 0))::text`;
}

export function canResumeApplication(status?: string) {
  return status === 'DRAFT' || status === 'PENDING';
}

export async function openApplication(tx: Prisma.TransactionClient, registrationId: string, slug?: string) {
  const session = randomBytes(32).toString('base64url');
  const sessionData = { sessionHash: hashActivationToken(session), sessionExpiresAt: new Date(Date.now() + sessionSeconds * 1000) };
  const existing = await tx.workspaceApplication.findUnique({ where: { registrationId }, select: { status: true } });
  if (existing) {
    const changed = await tx.workspaceApplication.updateMany({ where: { registrationId, status: { in: ['DRAFT', 'PENDING'] } }, data: sessionData });
    if (!changed.count) throw new ApplicationError('Check your email for the decision on your application.');
  } else {
    if (!slug) throw new ApplicationError('Your application could not be found. Contact WorkPulse support.');
    await tx.workspaceApplication.create({ data: { registrationId, slug, ...sessionData } });
  }
  return session;
}

export function verifiedApplication(db: PrismaClient | Prisma.TransactionClient, token: string) {
  if (!isActivationTokenFormatValid(token)) return null;
  return db.workspaceApplication.findFirst({
    where: { sessionHash: hashActivationToken(token), sessionExpiresAt: { gt: new Date() }, registration: { verifiedAt: { not: null } } },
    include: { registration: { select: { email: true, companyName: true, administratorName: true } } },
  });
}

export function nextSection(draft: unknown) {
  const parsed = draftConfiguration.parse(draft);
  const missing = sections.findIndex(section => !parsed[section] || (section === 'workforce' && parsed.services?.includes('ATTENDANCE') && !parsed.workforce?.days.length));
  return missing < 0 ? sections.length + 1 : missing + 1;
}

async function updateDraft(db: PrismaClient, token: string, work: (tx: Prisma.TransactionClient, application: NonNullable<Awaited<ReturnType<typeof verifiedApplication>>>) => Promise<void>) {
  await db.$transaction(async tx => {
    const initial = await verifiedApplication(tx, token);
    if (!initial) throw new ApplicationError('Your onboarding session expired. Verify your email again to resume.');
    await lockApplication(tx, initial.registrationId);
    const application = await verifiedApplication(tx, token);
    if (!application || application.status !== 'DRAFT') throw new ApplicationError('This application can no longer be edited.');
    await work(tx, application);
  });
}

export async function saveApplicationSection(db: PrismaClient, token: string, section: Section, value: Configuration[Section], file?: File, removeLogo = false) {
  await updateDraft(db, token, async (tx, application) => {
    if (sections.indexOf(section) + 1 > nextSection(application.configuration)) throw new ApplicationError('Complete the previous steps first.');
    let logo: Buffer | undefined;
    if (section === 'branding' && file?.size) {
      try {
        const image = await validateBrandImage(file, logoLimit);
        logo = await sharp(image.buffer, { limitInputPixels: 4_000_000 }).rotate()
          .resize(320, 320, { fit: 'inside', withoutEnlargement: true }).png().toBuffer();
      } catch { throw new ApplicationError('Upload a valid PNG, JPEG, or WebP logo up to 512 KB and four million pixels.'); }
    }
    const draft = draftConfiguration.parse(application.configuration);
    await tx.workspaceApplication.update({ where: { registrationId: application.registrationId }, data: {
      configuration: { ...draft, [section]: value },
      ...(logo ? { logo: Uint8Array.from(logo), logoMimeType: 'image/png' } : section === 'branding' && removeLogo ? { logo: null, logoMimeType: null } : {}),
    } });
  });
}

export async function submitWorkspaceApplication(db: PrismaClient, token: string, consent: boolean) {
  if (!consent) throw new ApplicationError('Confirm the application terms and privacy notice.');
  await updateDraft(db, token, async (tx, application) => {
    const data = configuration.parse(application.configuration);
    if (data.services?.includes('ATTENDANCE') && !data.workforce.days.length) throw new ApplicationError('Choose at least one working day in Workforce structure.');
    if (data.services?.includes('PAYROLL') && (!data.policies.payrollCalendar || !data.policies.compensationBasis || data.policies.payrollCalendar.frequency !== data.policies.payFrequency)) throw new ApplicationError('Choose the supported pay frequency, paydays and default compensation basis in Service configuration.');
    if (!data.services) throw new ApplicationError('Select your services before submitting.');
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${'workspace-slug:' + application.slug}, 0))::text`;
    const [organization, alias, pending] = await Promise.all([
      tx.organization.findFirst({ where: { slug: { equals: application.slug, mode: 'insensitive' } }, select: { id: true } }),
      tx.organizationSlugAlias.findUnique({ where: { slug: application.slug }, select: { slug: true } }),
      tx.workspaceApplication.findFirst({ where: { slug: application.slug, status: 'PENDING' }, select: { registrationId: true } }),
    ]);
    if (organization || alias || pending) throw new ApplicationError('That workspace address is already in use or under review.', 'DUPLICATE_APPLICATION');
    await tx.workspaceApplication.update({ where: { registrationId: application.registrationId }, data: {
      status: 'PENDING', submittedAt: new Date(), planTier: data.services ? null : data.policies.planTier, consentVersion,
    } });
  });
}
