import { z } from 'zod';

export const categories = ['rejectedWithdrawn', 'closedApplications', 'activeEmployees', 'separatedEmployees', 'hiredApplications'] as const;
export type Category = typeof categories[number];
export const labels: Record<Category, string> = {
  rejectedWithdrawn: 'Rejected and withdrawn applicants',
  closedApplications: 'Other completed or closed applications',
  activeEmployees: 'Active / inactive employees (review interval only)',
  separatedEmployees: 'Separated employees',
  hiredApplications: 'Hired applicants linked to employment',
};
const months = z.number().int().min(1).max(1200);
export const durationUnits = ['days', 'months', 'years'] as const;
export const durationLimits = { days: 36525, months: 1200, years: 100 } as const;
const durationSchema = z.object({
  amount: z.number().int().min(1),
  unit: z.enum(durationUnits),
}).strict().refine(duration => duration.amount <= durationLimits[duration.unit], { path: ['amount'] });
const periodSchema = z.union([months, durationSchema]);
export type RetentionPeriod = z.infer<typeof periodSchema>;
export const periodsSchema = z.object({ rejectedWithdrawn: periodSchema, closedApplications: periodSchema, activeEmployees: periodSchema, separatedEmployees: periodSchema, hiredApplications: periodSchema }).strict();
export function retentionDuration(period: RetentionPeriod) {
  return typeof period === 'number' ? { amount: period, unit: 'months' as const } : period;
}
export type Periods = z.infer<typeof periodsSchema>;
// Discussion proposals only; never applied until the organization approves.
export const proposedPeriods: Periods = { rejectedWithdrawn: 12, closedApplications: 24, activeEmployees: 12, separatedEmployees: 120, hiredApplications: 120 };
export const policyInputSchema = z.object({
  expectedVersion: z.number().int().min(0),
  noticeVersion: z.string().trim().min(1).max(80).regex(/^[A-Za-z0-9._-]+$/),
  noticeBody: z.string().trim().min(100).max(20000).transform(value => value.replace(/\r\n?/g, '\n')),
  periods: periodsSchema,
  approvalReference: z.string().trim().min(10).max(2000),
  approved: z.literal(true),
});
export type PolicyInput = z.infer<typeof policyInputSchema>;
export function canManageRetention(role: string) { return role === 'HR_ADMIN' || role === 'ORGANIZATION_ADMIN'; }
export function acknowledgmentValid(form: FormData, version: string) {
  return form.get('privacyAcknowledgment') === 'acknowledged' && form.get('privacyNoticeVersion') === version;
}
export function addCalendarMonths(date: Date, months: number) {
  const result = new Date(date);
  const day = result.getUTCDate();
  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() + months);
  const last = new Date(Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)).getUTCDate();
  result.setUTCDate(Math.min(day, last));
  return result;
}
export function addRetentionDuration(anchor: Date, period: RetentionPeriod) {
  const { amount, unit } = retentionDuration(period);
  if (unit === 'days') {
    const date = new Date(anchor);
    date.setUTCDate(date.getUTCDate() + amount);
    return date;
  }
  return addCalendarMonths(anchor, unit === 'years' ? amount * 12 : amount);
}
export function reviewTiming(anchor: Date | null, period: RetentionPeriod | undefined, now = new Date()) {
  if (!period) return { dueAt: null, status: 'Policy approval required' };
  if (!anchor) return { dueAt: null, status: 'Review required: missing lifecycle date' };
  const dueAt = addRetentionDuration(anchor, period);
  return { dueAt, status: dueAt <= now ? 'Review required' : dueAt.getTime() <= now.getTime() + 30 * 86400000 ? 'Approaching review (30 days)' : 'Scheduled' };
}
export function applicationCategory(input: { status: string; linked: boolean; jobStatus: string }): Category | null {
  if (input.linked || input.status === 'HIRED') return 'hiredApplications';
  if (input.status === 'REJECTED' || input.status === 'WITHDRAWN') return 'rejectedWithdrawn';
  if (input.jobStatus === 'CLOSED' || input.jobStatus === 'ARCHIVED') return 'closedApplications';
  return null;
}
