'use server';

import { revalidatePath } from 'next/cache';
import { Role } from '@prisma/client';
import { prisma } from '@/lib/db/prisma';
import { requireBackOfficeContext } from '@/lib/auth/guards';
import {
  inviteOrganizationStaffUser,
  OrganizationUserError,
  updateOrganizationUserRole,
} from './service';

export type OrganizationUserActionState = {
  error?: string;
  success?: string;
  warning?: string;
};

export async function inviteOrganizationStaffAction(
  _state: OrganizationUserActionState,
  form: FormData
): Promise<OrganizationUserActionState> {
  const actor = await requireBackOfficeContext();
  if (actor.role !== Role.ORGANIZATION_ADMIN) throw new Error('FORBIDDEN');
  try {
    const result = await inviteOrganizationStaffUser(prisma, actor, Object.fromEntries(form));
    revalidatePath('/dashboard/organization/users');
    return {
      success: 'Staff account created and invitation issued.',
      warning: result.warning,
    };
  } catch (error) {
    return {
      error: error instanceof OrganizationUserError ? error.message : 'Unable to create staff account.',
    };
  }
}

export async function updateOrganizationUserRoleAction(
  _state: OrganizationUserActionState,
  form: FormData
): Promise<OrganizationUserActionState> {
  const actor = await requireBackOfficeContext();
  if (actor.role !== Role.ORGANIZATION_ADMIN) throw new Error('FORBIDDEN');
  try {
    const result = await updateOrganizationUserRole(prisma, actor, Object.fromEntries(form));
    revalidatePath('/dashboard/organization/users');
    return {
      success: result.changed
        ? 'Role updated. Active sessions for this account were revoked.'
        : 'This account already has the selected role.',
    };
  } catch (error) {
    return {
      error: error instanceof OrganizationUserError ? error.message : 'Unable to update access role.',
    };
  }
}
