'use server';

import { initializeApprovedPayroll } from './payroll-setup';
import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/db/prisma';
import { requireBackOfficeContext } from '@/lib/auth/guards';
import { requirePlatformAdministrator } from '@/features/platform-admin/session';
import { readPayrollDefaults } from '@/features/payroll/calendar-rules';
import { serviceSelection } from './schema';

export async function requestServiceAccess(
  form: FormData
): Promise<{ ok: boolean; error?: string; requestedServices?: string[] }> {
  const session = await requireBackOfficeContext();
  if (!['ORGANIZATION_ADMIN', 'HR_ADMIN'].includes(session.role)) {
    return { ok: false, error: 'You are not authorized to request workspace service changes.' };
  }
  const parsed = serviceSelection.safeParse(form.getAll('services'));
  if (!parsed.success) {
    return { ok: false, error: 'Select valid workspace services.' };
  }
  const selected = parsed.data;
  const result = await prisma.organization.updateMany({
    where: { id: session.organizationId, enabledServices: { isEmpty: false } },
    data: { requestedServices: selected },
  });
  if (!result.count) {
    return { ok: false, error: 'This workspace uses its existing service agreement.' };
  }
  revalidatePath('/dashboard/organization/services');
  return { ok: true, requestedServices: selected };
}

export async function reviewServiceAccess(form: FormData) {
  const reviewer = await requirePlatformAdministrator();
  const id = String(form.get('organizationId') ?? '');
  const requested = serviceSelection.parse(form.getAll('services'));
  const decision = String(form.get('decision'));
  if (!['approve', 'reject'].includes(decision)) throw new Error('Choose a review decision.');
  await prisma.$transaction(async tx => {
    const changed = await tx.organization.updateMany({
      where: { id, requestedServices: { equals: requested }, enabledServices: { isEmpty: false } },
      data: decision === 'approve' ? { enabledServices: requested, requestedServices: [], ...(requested.includes('RECRUITMENT') ? {} : { careersEnabled: false }) } : { requestedServices: [] },
    });
    if (!changed.count) throw new Error('The request has changed. Refresh and review the current request.');
    await tx.platformOrganizationAudit.create({ data: {
      organizationId: id, actorAdministratorId: reviewer.id,
      action: decision === 'approve' ? 'SERVICE_ACCESS_APPROVED' : 'SERVICE_ACCESS_REJECTED',
    } });
  });
  revalidatePath('/platform/organizations/' + id);
  revalidatePath('/dashboard/organization/services');
}
export type PayrollSetupState = { error?: string };

export async function saveInitialPayrollSetup(_state: PayrollSetupState, form: FormData): Promise<PayrollSetupState> {
  const session = await requireBackOfficeContext();
  if (!['ORGANIZATION_ADMIN', 'HR_ADMIN'].includes(session.role)) return { error: 'Only HR administrators may configure payroll.' };
  const parsed = readPayrollDefaults(form);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Check your payroll settings.' };
  const { calendar, basis } = parsed.data;
  const changed = await initializeApprovedPayroll(prisma, session.organizationId, calendar, basis);
  if (!changed.count) return { error: 'Payroll is unavailable or already has a calendar. Refresh to see the current setup.' };
  revalidatePath('/dashboard/organization/services');
  revalidatePath('/dashboard/payroll');
  return {};
}
