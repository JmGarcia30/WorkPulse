import { prisma } from '@/lib/db/prisma';
import { serviceLabels, workspaceServices } from '@/lib/tenant/services';
import { reviewServiceAccess } from './service-actions';

export async function ServiceRequestReview({ organizationId }: { organizationId: string }) {
  const organization = await prisma.organization.findUniqueOrThrow({
    where: { id: organizationId }, select: { requestedServices: true, enabledServices: true },
  });
  if (!organization.enabledServices.length) return null;
  const requested = workspaceServices.filter(service => organization.requestedServices.includes(service));
  return <section className="space-y-3 rounded border p-4">
    <h2 className="font-semibold">Workspace services</h2>
    <p>Active services: {workspaceServices.filter(service => organization.enabledServices.includes(service)).map(service => serviceLabels[service]).join(', ')}</p>
    {!!requested.length && <form action={reviewServiceAccess} className="space-y-3">
      <p>Requested services: {requested.map(service => serviceLabels[service]).join(', ')}</p>
      <input type="hidden" name="organizationId" value={organizationId} />
      {requested.map(service => <input key={service} type="hidden" name="services" value={service} />)}
      <div className="flex gap-3">
        <button className="wp-button-primary" name="decision" value="approve">Approve services</button>
        <button className="rounded border px-3" name="decision" value="reject">Reject changes</button>
      </div>
    </form>}
  </section>;
}
