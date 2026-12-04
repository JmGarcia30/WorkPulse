import 'server-only';

import { getSession } from './session';
import { prisma } from '@/lib/db/prisma';
import { hasWorkspaceService, type WorkspaceService } from '@/lib/tenant/services';

export async function requireOrganizationService(organizationId: string, service: WorkspaceService) {
  const organization = await prisma.organization.findUnique({
    where: { id: organizationId }, select: { enabledServices: true },
  });
  if (!organization || !hasWorkspaceService(organization.enabledServices, service)) throw new Error('SERVICE_UNAVAILABLE');
}

export async function getServiceSession(service: WorkspaceService) {
  const session = await getSession();
  if (session) await requireOrganizationService(session.organizationId, service);
  return session;
}
