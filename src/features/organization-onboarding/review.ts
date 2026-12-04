import 'server-only';
import { type Prisma, type PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { sendPlatformEmail } from '@/lib/email';
import { localStorageProvider } from '@/lib/storage';
import { initializeOrganization, OrganizationOnboardingError, workspaceActivationOrigin } from '@/features/platform-admin/onboarding';
import { activateWorkspaceApplicationSubscription } from '@/features/subscriptions/service';
import { configuration, recruitmentDocuments, seconds } from './schema';
import { ApplicationError, lockApplication } from './drafts';

const decisionInput = z.discriminatedUnion('decision', [
  z.object({ decision: z.literal('APPROVED'), durationMonths: z.number().int().min(1).max(120).optional() }),
  z.object({ decision: z.literal('REJECTED'), reason: z.string().trim().min(5).max(1000) }),
]);
type Decision = z.infer<typeof decisionInput>;
const notificationCooldownMs = 60_000;
const options = { maxWait: 10_000, timeout: 30_000 };

async function assertReviewer(tx: Prisma.TransactionClient, reviewerId: string) {
  await tx.$queryRaw`SELECT id FROM "PlatformAdministrator" WHERE id = ${reviewerId} FOR SHARE`;
  const reviewer = await tx.platformAdministrator.findFirst({ where: { id: reviewerId, disabledAt: null }, select: { id: true } });
  if (!reviewer) throw new ApplicationError('Platform administrator access is required.');
}

export async function reviewWorkspaceApplication(db: PrismaClient, reviewerId: string, registrationId: string, raw: Decision, sender = sendPlatformEmail) {
  const decision = decisionInput.safeParse(raw);
  if (!decision.success) throw new ApplicationError('Enter a valid subscription term or a rejection reason of 5 to 1,000 characters.');
  let uploadedKey: string | undefined;
  try {
    await db.$transaction(async tx => {
      await assertReviewer(tx, reviewerId);
      await lockApplication(tx, registrationId);
      const application = await tx.workspaceApplication.findUnique({ where: { registrationId }, include: { registration: true } });
      if (application?.status !== 'PENDING') throw new ApplicationError('This application is no longer pending.');
      const now = new Date();
      const reviewed = { reviewedById: reviewerId, reviewedAt: now, notificationStatus: 'PENDING' as const };
      await tx.registrationSecurityEvent.create({ data: { category: decision.data.decision, operation: 'decision',
        actorAdministratorId: reviewerId, applicationId: registrationId } });
      if (decision.data.decision === 'REJECTED') {
        await tx.workspaceApplication.update({ where: { registrationId }, data: { ...reviewed, status: 'REJECTED',
          rejectionReason: decision.data.reason, logo: null, logoMimeType: null } });
        await tx.companyRegistration.update({ where: { id: registrationId }, data: { passwordHash: null } });
        return;
      }

      const planTier = application.planTier;
      const { durationMonths } = decision.data;
      const registration = application.registration;
      if (!registration.verifiedAt || !registration.passwordHash) throw new ApplicationError('This application is missing verified registration details.');
      const { profile, services, branding, workforce, policies } = configuration.parse(application.configuration);
      if (!services && (!planTier || !durationMonths || policies.planTier !== planTier)) throw new ApplicationError('The legacy application subscription could not be verified.');
      const provisioned = await initializeOrganization(tx, {
        name: registration.companyName, slug: application.slug, contactEmail: profile.contactEmail,
        timeZone: profile.timeZone, administratorEmail: registration.email,
      }, { name: registration.administratorName, passwordHash: null });
      const organizationId = provisioned.org.id;
      const userId = provisioned.user.id;
      if (!services && planTier && durationMonths) await activateWorkspaceApplicationSubscription(tx, reviewerId, { organizationId, planTier, durationMonths }, now);
      if (application.logo && application.logoMimeType) {
        const extensions: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };
        const extension = extensions[application.logoMimeType];
        if (!extension) throw new ApplicationError('The organization logo format is invalid.');
        const file = await localStorageProvider.upload(Buffer.from(application.logo), 'brand.' + extension, application.logoMimeType, 'branding-' + organizationId);
        uploadedKey = file.storageKey;
      }
      await tx.organization.update({ where: { id: organizationId }, data: {
        hiringDocumentRequirements: services?.includes('RECRUITMENT') && policies.requiredRecruitmentDocuments ? Object.fromEntries(['TEACHING', 'NON_TEACHING'].map(category => [category,
          [...new Set(policies.requiredRecruitmentDocuments)].map(type => ({ type, title: recruitmentDocuments[type], isRequired: true, isConditional: false, submissionTarget: 'Hiring team' }))])) : undefined,
        industry: profile.industry, workforceSize: profile.size, careersEnabled: (!services || services.includes('RECRUITMENT')) && policies.careersEnabled,
        departments: workforce.departments, jobPositions: workforce.positions, employmentTypes: workforce.employmentTypes,
        defaultPayFrequency: !services || services.includes('PAYROLL') ? policies.payFrequency : null,
        enabledServices: services,
        defaultCompensationBasis: services?.includes('PAYROLL') ? policies.compensationBasis : undefined,
        payrollCalendar: services?.includes('PAYROLL') ? policies.payrollCalendar ?? { frequency: policies.payFrequency, lag: policies.payLagDays ?? 0, secondLag: policies.secondPayLagDays, cutoff: policies.cutoffDay ?? 15, anchor: policies.payrollAnchor ?? null } : undefined,
      } });
      await tx.organizationBranding.create({ data: { organizationId, displayName: services ? registration.companyName : undefined, ...branding, logoStorageKey: uploadedKey,
        address: profile.address, contactEmail: profile.contactEmail, contactPhone: profile.phone } });
      if (!services || services.includes('ATTENDANCE')) await tx.workScheduleGroup.create({ data: {
        organizationId, scheduleKey: 'standard', name: 'Standard working hours', createdById: userId,
        versions: { create: { version: 1, displayName: 'Standard working hours', lateGraceSeconds: policies.graceMinutes * 60, createdById: userId,
          days: { create: Array.from({ length: 7 }, (_, index) => {
            const isoWeekday = index + 1;
            const isWorkday = workforce.days.includes(isoWeekday);
            return {
              isoWeekday, isWorkday,
              expectedStartSecond: isWorkday ? seconds(workforce.start) : null,
              expectedEndSecond: isWorkday ? seconds(workforce.end) : null,
              ...(isWorkday && workforce.breakStart ? { breaks: { create: { startSecond: seconds(workforce.breakStart), endSecond: seconds(workforce.breakStart) + 3600 } } } : {}),
            };
          }) },
        } },
      } });
      if (!services || services.includes('PAYROLL')) await tx.organizationPayrollPolicy.create({ data: { organizationId, version: 1, effectiveFrom: new Date(now.toISOString().slice(0, 10)),
        dailyPayBasis: policies.dailyPayBasis, createdById: userId,
        lateDeductionRule: policies.lateRate ? 'PER_MINUTE' : 'NONE', lateDeductionParameter: policies.lateRate || null,
        undertimeDeductionRule: policies.undertimeRate ? 'PER_MINUTE' : 'NONE', undertimeDeductionParameter: policies.undertimeRate || null,
        absenceDeductionRule: policies.deductAbsences ? 'DAILY_RATE_PER_ABSENT_DAY' : 'NONE', overtimeHourlyRate: policies.overtimeRate || null } });
      const leave = [...policies.paidLeave.map(name => ({ name, isPaid: true })), ...policies.unpaidLeave.map(name => ({ name, isPaid: false }))];
      if (leave.length && (!services || services.includes('LEAVE'))) await tx.leaveType.createMany({ data: leave.map((type, index) => ({
        organizationId, ...type, code: 'ORG-' + (index + 1), countingMode: 'SCHEDULED_WORK_DAYS',
        policyReference: 'Organization application. Review eligibility and entitlements in Leave settings.',
      })) });
      await tx.companyRegistration.update({ where: { id: registrationId }, data: { organizationId } });
      await tx.platformOrganizationAudit.create({ data: { organizationId, actorAdministratorId: reviewerId,
        action: 'WORKSPACE_APPLICATION_APPROVED', operationKey: 'workspace-application:' + registrationId } });
      await tx.workspaceApplication.update({ where: { registrationId }, data: {
        ...reviewed, status: 'APPROVED', durationMonths: services ? null : durationMonths, logo: null, logoMimeType: null,
      } });
    }, options);
  } catch (error) {
    if (uploadedKey) {
      const persisted = await db.organizationBranding.findFirst({ where: { logoStorageKey: uploadedKey }, select: { id: true } }).catch(() => ({ id: 'unknown' }));
      if (!persisted) await localStorageProvider.delete(uploadedKey).catch(() => {});
    }
    if (error instanceof OrganizationOnboardingError) throw new ApplicationError(error.message);
    if (error instanceof Error && error.message === 'SUBSCRIPTION_PLAN_UNAVAILABLE') throw new ApplicationError('The selected subscription is no longer active.');
    throw error;
  }
  return deliverWorkspaceDecision(db, reviewerId, registrationId, sender);
}

const escape = (value: string) => value.replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[character] ?? character);

export async function deliverWorkspaceDecision(db: PrismaClient, reviewerId: string, registrationId: string, sender = sendPlatformEmail) {
  const claim = await db.$transaction(async tx => {
    await assertReviewer(tx, reviewerId);
    await lockApplication(tx, registrationId);
    const result = await tx.workspaceApplication.findUnique({ where: { registrationId }, include: {
      registration: { select: { email: true, companyName: true } },
    } });
    if (!result || !['APPROVED', 'REJECTED'].includes(result.status)) throw new ApplicationError('Only reviewed applications can be notified.');
    if (result.notificationStatus === 'SENT') return null;
    if (result.notificationAttemptAt && Date.now() - result.notificationAttemptAt.getTime() < notificationCooldownMs) {
      throw new ApplicationError('A delivery attempt was made recently. Wait one minute before retrying.');
    }
    const attempt = new Date();
    await tx.workspaceApplication.update({ where: { registrationId }, data: { notificationStatus: 'PENDING', notificationAttemptAt: attempt } });
    await tx.registrationSecurityEvent.create({ data: { category: result.notificationAttemptAt ? 'NOTIFICATION_RETRY' : 'NOTIFICATION_ATTEMPT',
      operation: 'notification', actorAdministratorId: reviewerId, applicationId: registrationId } });
    return { ...result, attempt };
  }, options);
  if (!claim) return true;
  let accepted = false;
  try {
    const approved = claim.status === 'APPROVED';
    const loginUrl = approved ? workspaceActivationOrigin(claim.slug) + '/login' : '';
    const message = approved
      ? `Your application for ${claim.registration.companyName} is approved. Sign in using the email and password you chose at registration: ${loginUrl}`
      : `Your application for ${claim.registration.companyName} was rejected. Reason: ${claim.rejectionReason}`;
    accepted = (await sender({
      to: claim.registration.email, subject: approved ? 'Your WorkPulse workspace is approved' : 'Your WorkPulse application was rejected',
      text: message, html: `<p>${escape(message)}</p>${approved ? `<p><a href="${escape(loginUrl)}">Sign in to WorkPulse</a></p>` : ''}`,
      sensitive: true, requireConfiguredSender: true,
    })).success;
  } catch { /* Delivery credentials and message bodies stay out of logs. */ }
  return db.$transaction(async tx => {
    await lockApplication(tx, registrationId);
    const result = await tx.workspaceApplication.updateMany({ where: { registrationId, notificationAttemptAt: claim.attempt },
      data: { notificationStatus: accepted ? 'SENT' : 'FAILED' } });
    if (!result.count) return false;
    await tx.registrationSecurityEvent.create({ data: { category: accepted ? 'NOTIFICATION_ACCEPTED' : 'NOTIFICATION_FAILED',
      operation: 'notification', actorAdministratorId: reviewerId, applicationId: registrationId } });
    if (accepted && claim.status === 'APPROVED') {
      const registration = await tx.companyRegistration.findUniqueOrThrow({ where: { id: registrationId } });
      const user = await tx.user.updateMany({ where: { organizationId: registration.organizationId!, email: registration.email, passwordHash: null },
        data: { passwordHash: registration.passwordHash } });
      if (user.count !== 1 || !registration.passwordHash) throw new ApplicationError('The approved administrator account could not be activated. Retry delivery.');
      await tx.companyRegistration.update({ where: { id: registrationId }, data: { passwordHash: null } });
    }
    return accepted;
  }, options);
}
