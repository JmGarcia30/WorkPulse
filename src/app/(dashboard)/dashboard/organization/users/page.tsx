import { Role } from '@prisma/client';
import { notFound } from 'next/navigation';
import { TenantLink } from '@/components/ui/TenantLink';
import { requireBackOfficeContext } from '@/lib/auth/guards';
import { prisma } from '@/lib/db/prisma';
import { StaffUsersPanel } from '@/features/organization-users/StaffUsersPanel';
import { listOrganizationUsers } from '@/features/organization-users/service';

export default async function OrganizationUsersPage() {
  const user = await requireBackOfficeContext();
  if (user.role !== Role.ORGANIZATION_ADMIN) notFound();
  const users = await listOrganizationUsers(prisma, user);

  return (
    <div className="space-y-6">
      <header className="border-b pb-5">
        <TenantLink href="/dashboard/organization" className="text-sm underline">
          Back to organization settings
        </TenantLink>
        <p className="wp-eyebrow mt-3">Administration</p>
        <h1 className="wp-page-title mt-1">Staff &amp; role management</h1>
        <p className="mt-2 max-w-2xl text-sm text-[var(--wp-text-muted)]">
          Invite authorized staff and assign workspace roles for HR, Recruitment, and Payroll operations.
        </p>
      </header>
      <StaffUsersPanel users={users} />
    </div>
  );
}
