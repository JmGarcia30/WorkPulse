import { InitialPayrollSetup } from '@/components/payroll/InitialPayrollSetup';
import { SubmitButton } from '@/components/ui/SubmitButton';
import { TenantLink } from '@/components/ui/TenantLink';
import { notFound } from 'next/navigation';
import { requireBackOfficeContext } from '@/lib/auth/guards';
import { prisma } from '@/lib/db/prisma';
import { serviceLabels, workspaceServices } from '@/lib/tenant/services';
import { requestServiceAccess } from '@/features/organization-onboarding/service-actions';

export default async function WorkspaceServicesPage() {
  const user = await requireBackOfficeContext();
  if (!['ORGANIZATION_ADMIN', 'HR_ADMIN'].includes(user.role)) notFound();
  const organization = await prisma.organization.findUniqueOrThrow({
    where: { id: user.organizationId }, select: { enabledServices: true, requestedServices: true, payrollCalendar: true },
  });
  if (!organization.enabledServices.length) notFound();
  const pending = organization.requestedServices.length > 0;
  const selected = pending ? organization.requestedServices : organization.enabledServices;
  const setupLinks = [
    { service: 'ATTENDANCE', href: '/dashboard/attendance/schedules', label: 'Create work schedules and assign employees' },
    { service: 'LEAVE', href: '/dashboard/leave/settings', label: 'Configure leave policies and eligibility' },
    { service: 'RECRUITMENT', href: '/dashboard/hiring/settings', label: 'Review recruitment documents' },
    { service: 'RECRUITMENT', href: '/dashboard/settings/email-integration', label: 'Connect the organization Gmail account' },
    { service: 'ESS', href: '/dashboard/employees', label: 'Manage employee accounts and invitations' },
    { service: 'PAYROLL', href: '/dashboard/payroll/settings', label: 'Set compensation and verify statutory inputs' },
    { service: 'ANALYTICS', href: '/dashboard/analytics', label: 'Open workforce analytics' },
  ].filter(link => organization.enabledServices.includes(link.service));
  return <section className="wp-card space-y-4 p-6">
    <h1 className="text-xl font-semibold">Workspace services</h1>
    <p>Active services: {workspaceServices.filter(service => organization.enabledServices.includes(service)).map(service => serviceLabels[service]).join(', ')}</p>
    {pending && <p role="status">Your service request is under review.</p>}
    {!!setupLinks.length && <section className="space-y-2">
      <h2 className="text-lg font-semibold">Service setup</h2>
      <ul className="space-y-1 text-sm">
        {setupLinks.map(link => <li key={link.href}><TenantLink href={link.href} className="underline">{link.label}</TenantLink></li>)}
      </ul>
    </section>}
    {organization.enabledServices.includes('PAYROLL') && !organization.payrollCalendar && <InitialPayrollSetup />}
    <form action={requestServiceAccess} className="grid gap-3">
      <h2 className="text-lg font-semibold">Request changes</h2>
      {workspaceServices.map(service => <label key={service} className="flex items-center gap-2">
        <input type="checkbox" name="services" value={service} defaultChecked={selected.includes(service)} disabled={service === 'HR'} /> {serviceLabels[service]}
      </label>)}
      <p className="text-sm">Payroll and Leave include Attendance for work schedules. Changes take effect after platform review.</p>
      <SubmitButton idleLabel="Request service changes" pendingLabel="Submitting request..." className="wp-button-primary w-fit" />
    </form>
  </section>;
}
