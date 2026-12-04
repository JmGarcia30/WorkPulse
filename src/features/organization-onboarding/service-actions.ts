'use server';

import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/db/prisma';
import { requireBackOfficeContext } from '@/lib/auth/guards';
import { requirePlatformAdministrator } from '@/features/platform-admin/session';
import { serviceSelection } from './schema';

export async function requestServiceAccess(form: FormData) {
  const session = await requireBackOfficeContext();
  if (!['ORGANIZATION_ADMIN', 'HR_ADMIN'].includes(session.role)) throw new Error('FORBIDDEN');
  const selected = serviceSelection.parse(form.getAll('services'));
  const result = await prisma.organization.updateMany({
    where: { id: session.organizationId, enabledServices: { isEmpty: false } },
    data: { requestedServices: selected },
  });
  if (!result.count) throw new Error('This workspace uses its existing service agreement.');
  revalidatePath('/dashboard/organization/services');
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
