import 'server-only';

import { randomBytes } from 'node:crypto';
import { EmployeeAccountStatus, EmployeeStatus, Prisma, Role, type PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { platformEmail, platformName } from '@/features/platform-admin/credentials';
import { workspaceActivationOrigin } from '@/features/platform-admin/onboarding';
import { sendPlatformEmail } from '@/lib/email';
import { staffTokenHash } from '@/lib/auth/staff-security';

export const assignableStaffRoles = ['HR_ADMIN', 'HIRING_MANAGER', 'FINANCE_OFFICER', 'ORGANIZATION_ADMIN'] as const;
export const manageableUserRoles = ['ORGANIZATION_ADMIN', 'HR_ADMIN', 'HIRING_MANAGER', 'FINANCE_OFFICER', 'EMPLOYEE'] as const;

export class OrganizationUserError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'OrganizationUserError';
  }
}

const inviteStaffSchema = z.object({
  name: platformName,
  email: platformEmail,
  role: z.enum(assignableStaffRoles),
});

const changeUserRoleSchema = z.object({
  targetUserId: z.string().trim().min(1).max(200),
  role: z.enum(manageableUserRoles),
});

async function assertOrganizationAdmin(tx: Prisma.TransactionClient, organizationId: string, actorUserId: string) {
  const actor = await tx.user.findFirst({
    where: { id: actorUserId, organizationId },
    select: { id: true, role: true },
  });
  if (!actor || actor.role !== Role.ORGANIZATION_ADMIN) {
    throw new OrganizationUserError('Only an Organization Administrator can manage workspace staff and roles.');
  }
  return actor;
}

export async function listOrganizationUsers(db: PrismaClient, actor: { organizationId: string; userId: string; role: Role }) {
  if (actor.role !== Role.ORGANIZATION_ADMIN) {
    throw new OrganizationUserError('Only an Organization Administrator can view workspace staff accounts.');
  }
  const users = await db.user.findMany({
    where: { organizationId: actor.organizationId },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      passwordHash: true,
      createdAt: true,
      employeeAccount: {
        select: {
          status: true,
          employee: { select: { id: true, employeeNumber: true, employeeStatus: true } },
        },
      },
    },
    orderBy: [{ role: 'asc' }, { name: 'asc' }],
  });
  return users.map(user => ({
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    activated: !!user.passwordHash,
    createdAt: user.createdAt.toISOString(),
    employee: user.employeeAccount
      ? {
          id: user.employeeAccount.employee.id,
          employeeNumber: user.employeeAccount.employee.employeeNumber,
          accountStatus: user.employeeAccount.status,
        }
      : null,
  }));
}

export async function inviteOrganizationStaffUser(
  db: PrismaClient,
  actor: { organizationId: string; userId: string },
  raw: unknown,
  sender: typeof sendPlatformEmail = sendPlatformEmail
) {
  const parsed = inviteStaffSchema.safeParse(raw);
  if (!parsed.success) {
    throw new OrganizationUserError(parsed.error.issues[0]?.message ?? 'Enter a valid name, email, and role.');
  }
  const input = parsed.data;
  const token = randomBytes(32).toString('hex');
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 24 * 60 * 60 * 1000);

  const created = await db.$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${actor.userId} FOR UPDATE`;
    await assertOrganizationAdmin(tx, actor.organizationId, actor.userId);
    const existing = await tx.user.findFirst({
      where: { email: { equals: input.email, mode: 'insensitive' } },
      select: { id: true },
    });
    if (existing) {
      throw new OrganizationUserError('An account with this email already exists.');
    }
    const org = await tx.organization.findUniqueOrThrow({
      where: { id: actor.organizationId },
      select: { slug: true, name: true },
    });
    const user = await tx.user.create({
      data: {
        organizationId: actor.organizationId,
        name: input.name,
        email: input.email,
        role: input.role,
        passwordHash: null,
      },
      select: { id: true, email: true, name: true, role: true },
    });
    await tx.staffPasswordReset.create({
      data: {
        tokenHash: staffTokenHash(token),
        organizationId: actor.organizationId,
        userId: user.id,
        expiresAt,
      },
    });
    await tx.accountSecurityEvent.create({
      data: {
        organizationId: actor.organizationId,
        actorIdentifier: actor.userId,
        subjectIdentifier: user.id,
        action: 'STAFF_ACCOUNT_INVITED',
        success: true,
      },
    });
    return { user, org };
  });

  const setupUrl = `${workspaceActivationOrigin(created.org.slug).replace(/\/$/, '')}/reset-password#token=${token}`;
  let warning: string | undefined;
  try {
    const delivery = await sender({
      to: created.user.email,
      subject: `You were invited to ${created.org.name} on WorkPulse`,
      text: `Hello ${created.user.name},\n\nAn Organization Administrator invited you to ${created.org.name} on WorkPulse.\nSet your password using this single-use link within 24 hours: ${setupUrl}`,
      html: `<p>Hello ${created.user.name},</p><p>An Organization Administrator invited you to <strong>${created.org.name}</strong> on WorkPulse.</p><p><a href="${setupUrl}">Set your password</a> (expires in 24 hours).</p>`,
      sensitive: true,
      requireConfiguredSender: true,
      senderName: 'WorkPulse Security',
    });
    if (!delivery.success) {
      warning = 'Staff account created, but invitation email was not delivered. They can request a reset once SMTP is active.';
    }
  } catch {
    warning = 'Staff account created, but invitation email could not be delivered.';
  }

  return { userId: created.user.id, warning };
}

export async function assertAnotherActiveOrganizationAdminExists(
  tx: Prisma.TransactionClient,
  organizationId: string,
  excludeUserId: string
) {
  await tx.$queryRaw`SELECT id FROM "User" WHERE "organizationId" = ${organizationId} AND role = 'ORGANIZATION_ADMIN' FOR UPDATE`;
  const candidates = await tx.user.findMany({
    where: {
      organizationId,
      role: Role.ORGANIZATION_ADMIN,
      id: { not: excludeUserId },
      passwordHash: { not: null },
    },
    select: {
      id: true,
      employeeAccount: {
        select: {
          status: true,
          employee: { select: { employeeStatus: true } },
        },
      },
    },
  });
  const activeUsableCount = candidates.filter(
    candidate =>
      !candidate.employeeAccount ||
      (candidate.employeeAccount.status === EmployeeAccountStatus.ACTIVE &&
        candidate.employeeAccount.employee.employeeStatus === EmployeeStatus.ACTIVE)
  ).length;
  if (activeUsableCount === 0) {
    throw new OrganizationUserError("Cannot remove the organization's last active Organization Administrator.");
  }
}

export async function updateOrganizationUserRole(
  db: PrismaClient,
  actor: { organizationId: string; userId: string },
  raw: unknown
) {
  const parsed = changeUserRoleSchema.safeParse(raw);
  if (!parsed.success) {
    throw new OrganizationUserError(parsed.error.issues[0]?.message ?? 'Select a valid user and role.');
  }
  const input = parsed.data;

  return db.$transaction(async tx => {
    const lockIds = [actor.userId, input.targetUserId].sort();
    await tx.$queryRaw`SELECT id FROM "User" WHERE id IN (${Prisma.join(lockIds)}) ORDER BY id FOR UPDATE`;
    await assertOrganizationAdmin(tx, actor.organizationId, actor.userId);
    const target = await tx.user.findFirst({
      where: { id: input.targetUserId, organizationId: actor.organizationId },
      select: { id: true, role: true },
    });
    if (!target) {
      throw new OrganizationUserError('User account not found in this organization.');
    }
    if (target.role === input.role) {
      return { changed: false };
    }
    if (target.role === Role.ORGANIZATION_ADMIN && input.role !== Role.ORGANIZATION_ADMIN) {
      await assertAnotherActiveOrganizationAdminExists(tx, actor.organizationId, target.id);
    }
    await tx.user.update({
      where: { id: target.id },
      data: { role: input.role },
    });
    await tx.staffSession.deleteMany({
      where: { userId: target.id, organizationId: actor.organizationId },
    });
    await tx.accountSecurityEvent.create({
      data: {
        organizationId: actor.organizationId,
        actorIdentifier: actor.userId,
        subjectIdentifier: target.id,
        action: 'ROLE_CHANGED',
        success: true,
      },
    });
    return { changed: true };
  });
}
