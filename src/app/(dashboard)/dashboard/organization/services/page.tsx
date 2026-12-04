import { notFound } from 'next/navigation';
import { requireBackOfficeContext } from '@/lib/auth/guards';
import { prisma } from '@/lib/db/prisma';
import { serviceLabels, workspaceServices } from '@/lib/tenant/services';
import { requestServiceAccess } from '@/features/organization-onboarding/service-actions';

export default async function WorkspaceServicesPage() {
  const user = await requireBackOfficeContext();
  if (!['ORGANIZATION_ADMIN', 'HR_ADMIN'].includes(user.role)) notFound();
  const organization = await prisma.organization.findUniqueOrThrow({
    where: { id: user.organizationId }, select: { enabledServices: true, requestedServices: true },
  });
  if (!organization.enabledServices.length) notFound();
  const pending = organization.requestedServices.length > 0;
  const selected = pending ? organization.requestedServices : organization.enabledServices;
  return <section className="wp-card space-y-4 p-6">
    <h1 className="text-xl font-semibold">Workspace services</h1>
    <p>Active services: {workspaceServices.filter(service => organization.enabledServices.includes(service)).map(service => serviceLabels[service]).join(', ')}</p>
    {pending && <p role="status">Your service request is under review.</p>}
    <form action={requestServiceAccess} className="grid gap-3">
      {workspaceServices.map(service => <label key={service} className="flex items-center gap-2">
        <input type="checkbox" name="services" value={service} defaultChecked={selected.includes(service)} disabled={service === 'HR'} /> {serviceLabels[service]}
      </label>)}
      <p className="text-sm">Payroll and Leave include Attendance for work schedules. Changes take effect after platform review.</p>
      <button className="wp-button-primary w-fit">Request service changes</button>
    </form>
  </section>;
}
