import { Role } from '@prisma/client';

// ESS is always resolved through the active account/employee ownership checks.
// These roles confer no Finance or Executive workspace permissions.
export const employeeAccessRoles: Role[] = [
  Role.EMPLOYEE,
  Role.ORGANIZATION_ADMIN,
  Role.HR_ADMIN,
  Role.HIRING_MANAGER,
  Role.FINANCE_OFFICER,
  Role.ORGANIZATION_HEAD,
];
export function hasEmployeeSelfRole(role: Role) { return employeeAccessRoles.includes(role); }
export function isSelfServiceOnlyRole(role: Role) {
  return role === Role.EMPLOYEE || role === Role.ORGANIZATION_HEAD;
}
export const accessRoleLabels = {
  EMPLOYEE: 'Employee',
  ORGANIZATION_ADMIN: 'Organization Administrator',
  HR_ADMIN: 'HR Administrator',
  HIRING_MANAGER: 'Hiring Manager',
  FINANCE_OFFICER: 'Finance Officer',
  ORGANIZATION_HEAD: 'Organization Head',
} as const;

// Navigation convenience only. Back-office routes still require a fresh server-side
// session/tenant role check; an employee title never grants this permission.
export function canReturnFromEssToHr(role: Role): boolean {
  return (
    role === Role.ORGANIZATION_ADMIN ||
    role === Role.HR_ADMIN ||
    role === Role.HIRING_MANAGER ||
    role === Role.FINANCE_OFFICER
  );
}
