'use client';

import { useActionState } from 'react';
import { accessRoleLabels } from '@/lib/auth/access-roles';
import { TenantLink } from '@/components/ui/TenantLink';
import { inviteOrganizationStaffAction, updateOrganizationUserRoleAction } from './actions';

type OrganizationUserRow = {
  id: string;
  name: string;
  email: string;
  role: string;
  activated: boolean;
  employee: { id: string; employeeNumber: string; accountStatus: string } | null;
};

const invitableRoles = ['HR_ADMIN', 'HIRING_MANAGER', 'FINANCE_OFFICER', 'ORGANIZATION_ADMIN'] as const;
const assignableRoles = ['ORGANIZATION_ADMIN', 'HR_ADMIN', 'HIRING_MANAGER', 'FINANCE_OFFICER', 'EMPLOYEE'] as const;

function RoleEditorRow({ user }: { user: OrganizationUserRow }) {
  const [state, action, pending] = useActionState(updateOrganizationUserRoleAction, {});
  return (
    <tr className="border-b border-[var(--wp-border)] last:border-b-0">
      <td className="py-3 pr-4">
        <p className="font-medium text-[var(--wp-text)]">{user.name}</p>
        <p className="text-xs text-[var(--wp-text-muted)]">{user.email}</p>
      </td>
      <td className="py-3 pr-4 text-xs text-[var(--wp-text-muted)]">
        {user.activated ? 'Active' : 'Pending password setup'}
      </td>
      <td className="py-3 pr-4 text-xs">
        {user.employee ? (
          <TenantLink href={`/dashboard/employees/${user.employee.id}?tab=account`} className="underline">
            {user.employee.employeeNumber} ({user.employee.accountStatus})
          </TenantLink>
        ) : (
          <span className="text-[var(--wp-text-muted)]">Staff only</span>
        )}
      </td>
      <td className="py-3">
        <form action={action} className="flex flex-wrap items-center gap-2">
          <input type="hidden" name="targetUserId" value={user.id} />
          <select
            name="role"
            defaultValue={user.role}
            aria-label={`Access role for ${user.email}`}
            disabled={pending}
            className="wp-input w-auto min-w-[190px] py-1.5 text-xs"
          >
            {assignableRoles.map(role => (
              <option key={role} value={role}>
                {accessRoleLabels[role]}
              </option>
            ))}
          </select>
          <button type="submit" disabled={pending} className="wp-button-secondary px-3 py-1.5 text-xs">
            {pending ? 'Saving...' : 'Update'}
          </button>
        </form>
        {state.error && <p role="alert" className="mt-1 text-xs text-red-700">{state.error}</p>}
        {state.success && <p role="status" className="mt-1 text-xs text-emerald-700">{state.success}</p>}
      </td>
    </tr>
  );
}

export function StaffUsersPanel({ users }: { users: OrganizationUserRow[] }) {
  const [inviteState, inviteAction, invitePending] = useActionState(inviteOrganizationStaffAction, {});

  return (
    <div className="space-y-8">
      <section className="wp-card space-y-4 p-6">
        <div>
          <h2 className="text-lg font-semibold">Invite staff account</h2>
          <p className="mt-1 text-sm text-[var(--wp-text-muted)]">
            Create a workspace staff login and assign HR Administrator, Hiring Manager, Finance Officer, or Organization Administrator permissions.
          </p>
        </div>

        <form action={inviteAction} className="grid gap-4 sm:grid-cols-3" aria-busy={invitePending}>
          <label className="wp-label">
            Full name
            <input name="name" type="text" required maxLength={100} className="wp-input mt-1.5" placeholder="e.g., Maria Santos" />
          </label>
          <label className="wp-label">
            Work email
            <input name="email" type="email" required maxLength={254} className="wp-input mt-1.5" placeholder="maria@organization.com" />
          </label>
          <label className="wp-label">
            Assigned role
            <select name="role" defaultValue="HR_ADMIN" className="wp-input mt-1.5">
              {invitableRoles.map(role => (
                <option key={role} value={role}>
                  {accessRoleLabels[role]}
                </option>
              ))}
            </select>
          </label>
          <div className="sm:col-span-3">
            <button type="submit" disabled={invitePending} className="wp-button-primary">
              {invitePending ? 'Inviting...' : 'Create & invite staff'}
            </button>
          </div>
        </form>

        {inviteState.error && <p role="alert" className="text-sm text-red-700">{inviteState.error}</p>}
        {inviteState.success && <p role="status" className="text-sm text-emerald-700">{inviteState.success}</p>}
        {inviteState.warning && <p role="status" className="text-sm text-amber-800">{inviteState.warning}</p>}
      </section>

      <section className="wp-card space-y-4 p-6">
        <div>
          <h2 className="text-lg font-semibold">Workspace accounts</h2>
          <p className="mt-1 text-sm text-[var(--wp-text-muted)]">
            Only Organization Administrators can assign or modify system access roles. The last Organization Administrator cannot be removed.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--wp-border)] text-xs uppercase tracking-wide text-[var(--wp-text-muted)]">
                <th className="py-2 pr-4">User</th>
                <th className="py-2 pr-4">Status</th>
                <th className="py-2 pr-4">Employee Record</th>
                <th className="py-2">Access Role</th>
              </tr>
            </thead>
            <tbody>
              {users.map(user => (
                <RoleEditorRow key={user.id} user={user} />
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
