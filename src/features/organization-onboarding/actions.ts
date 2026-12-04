'use server';

import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/db/prisma';
import { requireRegistrationHost } from '@/features/company-registration/host';
import { requirePlatformAdministrator } from '@/features/platform-admin/session';
import { requireBackOfficeContext } from '@/lib/auth/guards';
import { ApplicationError, logoLimit, saveApplicationSection, sessionCookie, submitWorkspaceApplication, verifiedApplication } from './drafts';
import { auditRegistration, registrationClientIp } from '@/features/company-registration/security';
import { publicOrigin } from '@/lib/tenant/host';
import { parseSection, readWorkforceDefaults, sections } from './schema';
import { deliverWorkspaceDecision, reviewWorkspaceApplication } from './review';

export type WizardState = { error?: string; fields?: Record<string, string[] | undefined> };
export async function saveWorkspaceStep(_state: WizardState, form: FormData): Promise<WizardState> {
  await requireRegistrationHost();
  const token = (await cookies()).get(sessionCookie)?.value ?? '';
  const step = Number(form.get('step'));
  const section = sections[step - 1];
  const reviewStep = sections.length + 1;
  if (step !== reviewStep && !section) return { error: 'Select a valid onboarding step.' };
  try {
    if (step === reviewStep) {
      await submitWorkspaceApplication(prisma, token, form.get('consent') === 'on');
    } else {
      const parsed = parseSection(section, form);
      if (!parsed.success) return section === 'services'
        ? { fields: { services: ['Choose services from the list.'] } }
        : { fields: Object.fromEntries(Object.entries(parsed.error.flatten().fieldErrors)), error: parsed.error.issues[0]?.message };
      const logo = form.get('logo');
      if (section === 'branding' && logo instanceof File && logo.size > logoLimit) {
        return { fields: { logo: ['Use a logo no larger than 512 KB.'] } };
      }
      await saveApplicationSection(prisma, token, section, parsed.data, section === 'branding' && logo instanceof File ? logo : undefined,
        section === 'branding' && form.get('removeLogo') === 'on');
    }
  } catch (error) {
    if (error instanceof ApplicationError && error.code === 'DUPLICATE_APPLICATION') {
      const application = await verifiedApplication(prisma, token);
      const ip = registrationClientIp(await headers(), new URL(publicOrigin()).hostname);
      if (ip && application) await auditRegistration(prisma, { operation: 'application', category: error.code, ip, email: application.registration.email }).catch(() => {});
    }
    return { error: error instanceof ApplicationError ? error.message : 'Unable to save this step. Check the fields and try again.' };
  }
  redirect(step === reviewStep ? '/register/onboarding' : '/register/onboarding?step=' + (step + 1));
}

export type ReviewState = { error?: string; message?: string };

export async function saveWorkforceDefaults(_state: ReviewState, form: FormData): Promise<ReviewState> {
  const actor = await requireBackOfficeContext();
  if (!['HR_ADMIN', 'ORGANIZATION_ADMIN'].includes(actor.role)) return { error: 'Only HR administrators may edit workforce defaults.' };
  const fields = readWorkforceDefaults(form);
  const frequency = String(form.get('payFrequency'));
  if (!fields.success) return { error: fields.error.issues[0].message };
  if (frequency !== 'MONTHLY' && frequency !== 'SEMI_MONTHLY' && frequency !== 'WEEKLY' && frequency !== 'BIWEEKLY') return { error: 'Choose a valid pay frequency.' };
  await prisma.organization.update({ where: { id: actor.organizationId }, data: {
    departments: fields.data.departments, jobPositions: fields.data.positions, employmentTypes: fields.data.employmentTypes,
    defaultPayFrequency: frequency,
  } });
  revalidatePath('/dashboard/organization');
  revalidatePath('/dashboard/employees/new');
  return { message: 'Workforce defaults saved.' };
}

export async function reviewWorkspaceAction(_state: ReviewState, form: FormData): Promise<ReviewState> {
  const reviewer = await requirePlatformAdministrator();
  const registrationId = String(form.get('registrationId') ?? '');
  const action = form.get('decision');
  if (!registrationId || !['APPROVED', 'REJECTED', 'RESEND'].includes(String(action))) return { error: 'Select a valid application action.' };
  try {
    const accepted = action === 'RESEND'
      ? await deliverWorkspaceDecision(prisma, reviewer.id, registrationId)
      : await reviewWorkspaceApplication(prisma, reviewer.id, registrationId, action === 'REJECTED'
        ? { decision: 'REJECTED', reason: String(form.get('reason') ?? '') }
        : { decision: 'APPROVED', durationMonths: form.has('durationMonths') ? Number(form.get('durationMonths')) : undefined });
    return accepted ? { message: 'Decision email accepted by the mail provider.' }
      : { error: 'The decision is recorded. Email delivery failed. Use Resend notification after one minute.' };
  } catch (error) {
    return { error: error instanceof ApplicationError ? error.message : 'The request could not be completed. Check the application status before retrying.' };
  } finally {
    revalidatePath('/platform/applications');
    revalidatePath('/platform/applications/' + registrationId);
  }
}
