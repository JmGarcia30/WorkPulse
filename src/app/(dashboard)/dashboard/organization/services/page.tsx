import { InitialPayrollSetup } from '@/components/payroll/InitialPayrollSetup';
import { WorkspaceServicesForm } from '@/components/organization/WorkspaceServicesForm';
import { TenantLink } from '@/components/ui/TenantLink';
import { notFound } from 'next/navigation';
import { requireBackOfficeContext } from '@/lib/auth/guards';
import { prisma } from '@/lib/db/prisma';
import { serviceLabels, workspaceServices, type WorkspaceService } from '@/lib/tenant/services';

export default async function WorkspaceServicesPage() {
  const user = await requireBackOfficeContext();
  if (!['ORGANIZATION_ADMIN', 'HR_ADMIN'].includes(user.role)) notFound();

  const organization = await prisma.organization.findUniqueOrThrow({
    where: { id: user.organizationId },
    select: { enabledServices: true, requestedServices: true, payrollCalendar: true },
  });

  if (!organization.enabledServices.length) notFound();

  const enabledServices = organization.enabledServices.filter((s): s is WorkspaceService =>
    (workspaceServices as readonly string[]).includes(s)
  );
  const requestedServices = organization.requestedServices.filter((s): s is WorkspaceService =>
    (workspaceServices as readonly string[]).includes(s)
  );

  const setupLinks = [
    { service: 'ATTENDANCE', href: '/dashboard/attendance/schedules', label: 'Create work schedules and assign employees' },
    { service: 'LEAVE', href: '/dashboard/leave/settings', label: 'Configure leave policies and eligibility' },
    { service: 'RECRUITMENT', href: '/dashboard/hiring/settings', label: 'Review recruitment documents' },
    { service: 'HR', href: '/dashboard/settings/email-integration', label: 'Configure organization email identity and delivery' },
    { service: 'ESS', href: '/dashboard/employees', label: 'Manage employee accounts and invitations' },
    { service: 'PAYROLL', href: '/dashboard/payroll/settings', label: 'Set compensation and verify statutory inputs' },
    { service: 'ANALYTICS', href: '/dashboard/analytics', label: 'Open workforce analytics' },
  ].filter(link => organization.enabledServices.includes(link.service));

  return (
    <div className="space-y-6 text-[#282934]">
      <section className="wp-card space-y-5 p-6">
        <div className="space-y-1.5">
          <h1 className="wp-page-title text-[#282934]">Workspace services</h1>
          <p className="text-sm text-[#626b66]">
            Manage the WorkPulse modules enabled for your organization or request changes for Platform Administrator review.
          </p>
          <p className="text-xs font-medium text-[#282934]">
            Active services:{' '}
            <span className="font-normal text-[#626b66]">
              {workspaceServices
                .filter(service => enabledServices.includes(service))
                .map(service => serviceLabels[service])
                .join(', ')}
            </span>
          </p>
        </div>

        {!!setupLinks.length && (
          <section className="rounded-xl border border-slate-200 bg-[#FAF8F6] p-4 space-y-2">
            <h2 className="text-sm font-semibold text-[#282934]">Service setup shortcuts</h2>
            <ul className="grid gap-1.5 sm:grid-cols-2 text-sm">
              {setupLinks.map(link => (
                <li key={link.href}>
                  <TenantLink href={link.href} className="text-[#282934] underline underline-offset-2 hover:opacity-80">
                    {link.label}
                  </TenantLink>
                </li>
              ))}
            </ul>
          </section>
        )}

        {organization.enabledServices.includes('PAYROLL') && !organization.payrollCalendar && (
          <InitialPayrollSetup />
        )}

        <section className="space-y-3 border-t border-slate-200 pt-5">
          <div>
            <h2 className="wp-section-title text-[#282934]">Available &amp; active services</h2>
            <p className="text-xs text-[#626b66]">
              Select the services your organization needs, then submit for Platform Administrator approval.
            </p>
          </div>
          <WorkspaceServicesForm
            enabledServices={enabledServices}
            requestedServices={requestedServices}
          />
        </section>
      </section>
    </div>
  );
}
