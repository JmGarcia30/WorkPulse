import { Role } from '@prisma/client';
import { notFound } from 'next/navigation';
import { requireBackOfficeContext } from '@/lib/auth/guards';
import { getRequestOrganizationBranding } from '@/lib/tenant/server';
import { BrandingSettingsForm } from '@/components/organization-branding/BrandingSettingsForm';
import { TenantLink } from '@/components/ui/TenantLink';
import { prisma } from '@/lib/db/prisma';
import { WorkforceSettings } from '@/features/organization-onboarding/workforce-settings';

export default async function OrganizationSettingsPage() {
  const user = await requireBackOfficeContext();
  if (user.role !== Role.ORGANIZATION_ADMIN && user.role !== Role.HR_ADMIN) notFound();
  const [branding, organization] = await Promise.all([
    getRequestOrganizationBranding(user.organizationId),
    prisma.organization.findUnique({ where: { id: user.organizationId }, select: {
      industry: true, workforceSize: true, departments: true, jobPositions: true, employmentTypes: true, defaultPayFrequency: true,
    } }),
  ]);
  if (!branding) notFound();
  return <div className="space-y-8"><header className="border-b pb-6"><p className="wp-eyebrow">Administration</p><h1 className="wp-page-title mt-2">Organization settings</h1><p className="mt-3 max-w-2xl text-sm text-[var(--wp-text-muted)]">Control the trusted identity shown across your tenant workspace. Canonical name, workspace slug, and timezone remain governed by organization records.</p></header><div className="flex flex-wrap gap-4">{user.role === Role.ORGANIZATION_ADMIN && <TenantLink href="/dashboard/organization/users" className="text-sm underline">Manage staff &amp; roles</TenantLink>}<TenantLink href="/dashboard/settings/exit" className="text-sm underline">Configure resignation notice policy</TenantLink><TenantLink href="/dashboard/settings/retention" className="text-sm underline">Data Retention</TenantLink></div><BrandingSettingsForm branding={branding} />
    {organization?.industry && <WorkforceSettings workforce={organization} />}
  </div>;
}
