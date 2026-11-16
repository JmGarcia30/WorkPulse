import 'server-only';
import { prisma } from '@/lib/db/prisma';
import type { UserSessionPayload } from '@/lib/auth/session';
import { authorizeRetention } from './service';
import { applicationCategory, periodsSchema, reviewTiming, type Category } from './domain';
export const PAGE_SIZE = 50;
export type ReviewRow = { id: string; type: 'APPLICATION' | 'EMPLOYEE'; name: string; category: Category; anchor: Date | null; dueAt: Date | null; status: string; safeguards: string[]; documents: number; acknowledgment: string; linkedIds: string[] };
export async function retentionDashboard(actor: UserSessionPayload, after = '', employeeAfter = '', auditAfter = '') {
  await authorizeRetention(actor);
  const organizationId = actor.organizationId;
  const employeeSelect = {
    id: true, employeeStatus: true,
    separationCases: { where: { organizationId, status: 'COMPLETED' as const }, orderBy: { completedAt: 'desc' as const }, take: 1, select: { proposedEffectiveDate: true } },
  };
  const [organization, applications, employees, audits] = await Promise.all([
    prisma.organization.findUniqueOrThrow({ where: { id: organizationId }, select: { name: true, contactEmail: true, retentionPolicy: true } }),
    prisma.application.findMany({ where: { job: { organizationId }, ...(after ? { id: { gt: after } } : {}) }, orderBy: { id: 'asc' }, take: PAGE_SIZE + 1,
      select: { id: true, status: true, privacyNoticeVersion: true, privacyAcknowledgedAt: true,
        applicant: { select: { firstName: true, lastName: true, employees: { where: { organizationId }, select: employeeSelect } } },
        job: { select: { id: true, status: true } }, employee: { where: { organizationId }, select: { ...employeeSelect, organizationId: true } },
        history: { where: { toStatus: { in: ['REJECTED', 'WITHDRAWN', 'HIRED'] } }, orderBy: { createdAt: 'desc' }, take: 1, select: { toStatus: true, createdAt: true } },
        _count: { select: { documents: true, recruitmentDocuments: true } },
      } }),
    prisma.employee.findMany({ where: { organizationId, ...(employeeAfter ? { id: { gt: employeeAfter } } : {}) }, orderBy: { id: 'asc' }, take: PAGE_SIZE + 1,
      select: { ...employeeSelect, firstName: true, lastName: true, createdAt: true, sourceApplicationId: true,
        statusHistory: { orderBy: { createdAt: 'desc' }, take: 1, select: { toStatus: true, createdAt: true } },
      } }),
    prisma.retentionEvent.findMany({ where: { organizationId, ...(auditAfter ? { id: { lt: auditAfter } } : {}) }, orderBy: { id: 'desc' }, take: PAGE_SIZE + 1, include: { actor: { select: { name: true } } } }),
  ]);
  const policy = organization.retentionPolicy;
  const periods = policy ? periodsSchema.parse(policy.periods) : null;
  const appPage = applications.slice(0, PAGE_SIZE), employeePage = employees.slice(0, PAGE_SIZE);
  const closures = await prisma.accountSecurityEvent.findMany({ where: { organizationId, subjectIdentifier: { in: appPage.map(app => app.job.id) }, action: { in: ['JOB_CLOSED', 'JOB_ARCHIVED'] }, success: true }, orderBy: { createdAt: 'desc' }, select: { subjectIdentifier: true, action: true, createdAt: true }, distinct: ['subjectIdentifier', 'action'] });
  const rows: ReviewRow[] = [];
  for (const app of appPage) {
    // Legacy conversions can retain sourceApplicationId without applicantId.
    // Preserve that explicit employment link and its holds in the same tenant.
    const linked = [...app.applicant.employees];
    if (app.employee?.organizationId === organizationId && !linked.some(employee => employee.id === app.employee?.id)) linked.push(app.employee);
    const category = applicationCategory({ status: app.status, linked: linked.length > 0 || app.employee?.organizationId === organizationId, jobStatus: app.job.status });
    if (!category) continue;
    const separated = linked.length > 0 && linked.every(employee => employee.employeeStatus === 'SEPARATED');
    const separationDates = linked.map(employee => employee.separationCases[0]?.proposedEffectiveDate).filter((date): date is Date => !!date);
    const terminal = app.history[0]?.toStatus === app.status ? app.history[0].createdAt : null;
    const anchor = category === 'hiredApplications' ? (separated && separationDates.length === linked.length ? new Date(Math.max(...separationDates.map(date => date.getTime()))) : null)
      : category === 'rejectedWithdrawn' ? terminal : (closures.find(event => event.subjectIdentifier === app.job.id && event.action === 'JOB_CLOSED') ?? closures.find(event => event.subjectIdentifier === app.job.id))?.createdAt ?? null;
    rows.push({ id: app.id, type: 'APPLICATION', name: app.applicant.firstName + ' ' + app.applicant.lastName, category, anchor, ...reviewTiming(anchor, periods?.[category]),
      ...(category === 'hiredApplications' && linked.some(employee => employee.employeeStatus !== 'SEPARATED') ? { status: 'Preserved during employment' } : {}),
      safeguards: [ 'Shared applicant identity and uploaded documents must be assessed separately.', ...(category === 'hiredApplications' ? ['Employment-linked recruitment: preserve employment, payroll and statutory evidence.', ...(!separated ? ['Preserve while employment is active or linkage/separation is unresolved.'] : [])] : []) ],
      documents: app._count.documents + app._count.recruitmentDocuments,
      acknowledgment: app.privacyAcknowledgedAt ? (app.privacyNoticeVersion + ' | ' + app.privacyAcknowledgedAt.toISOString()) : 'Legacy application: no recorded acknowledgment', linkedIds: linked.map(employee => employee.id),
    });
  }
  for (const employee of employeePage) {
    const separated = employee.employeeStatus === 'SEPARATED';
    const category = separated ? 'separatedEmployees' : 'activeEmployees';
    const anchor = separated ? employee.separationCases[0]?.proposedEffectiveDate ?? null : employee.statusHistory[0]?.createdAt ?? employee.createdAt;
    rows.push({ id: employee.id, type: 'EMPLOYEE', name: employee.firstName + ' ' + employee.lastName, category, anchor, ...reviewTiming(anchor, periods?.[category]),
      safeguards: [separated ? 'Preserve necessary employment, payroll and statutory records pending an approved disposal process.' : 'Active / inactive employee: preservation required; interval is a review reminder only.', 'Recruitment links and associated files remain preserved.'], documents: 0, acknowledgment: 'Employment record', linkedIds: employee.sourceApplicationId ? [employee.sourceApplicationId] : [],
    });
  }
  // Include linked records so holds on either side are visible; never expose another tenant.
  const targetIds = [...new Set(rows.flatMap(row => [row.id, ...row.linkedIds]))];
  const events = await prisma.retentionEvent.findMany({ where: { organizationId, targetId: { in: targetIds }, targetType: { in: ['APPLICATION', 'EMPLOYEE'] } }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], distinct: ['targetType', 'targetId', 'action'], select: { id: true, targetId: true, targetType: true, action: true, snapshot: true, createdAt: true, reason: true } });
  return { organization, policy, rows, events, audits: audits.slice(0, PAGE_SIZE), nextAudit: audits.length > PAGE_SIZE ? audits[PAGE_SIZE - 1].id : null,
    nextApplication: applications.length > PAGE_SIZE ? appPage[PAGE_SIZE - 1].id : null, nextEmployee: employees.length > PAGE_SIZE ? employeePage[PAGE_SIZE - 1].id : null };
}
