import { z } from 'zod';
import { fixedPayrollCalendarSchema, fixedPaydayForCoverage } from './calendar-rules';
import { PayrollError, inclusiveCalendarDays } from './domain';

const legacyPayrollCalendarSchema = z.object({
  frequency: z.enum(['MONTHLY', 'SEMI_MONTHLY', 'WEEKLY', 'BIWEEKLY']),
  cutoff: z.number().int().min(1).max(27),
  lag: z.number().int().min(0).max(31),
  secondLag: z.number().int().min(0).max(31).optional(),
  anchor: z.iso.date().nullable(),
});
export const payrollCalendarSchema = z.union([fixedPayrollCalendarSchema, legacyPayrollCalendarSchema]);
export type PayrollCalendar = z.infer<typeof payrollCalendarSchema>;

export function validatePayrollCalendar(calendar: PayrollCalendar, start: Date, end: Date, payday: Date) {
  const monthEnd = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0));
  const sameMonth = start.getUTCFullYear() === end.getUTCFullYear() && start.getUTCMonth() === end.getUTCMonth();
  const first = start.getUTCDate();
  const last = end.getUTCDate();
  let matches: boolean;
  if (calendar.frequency === 'MONTHLY') {
    matches = first === 1 && end.getTime() === monthEnd.getTime();
  } else if (calendar.frequency === 'SEMI_MONTHLY') {
    matches = sameMonth && ((first === 1 && last === calendar.cutoff) || (first === calendar.cutoff + 1 && end.getTime() === monthEnd.getTime()));
  } else {
    const length = calendar.frequency === 'WEEKLY' ? 7 : 14;
    const anchor = 'anchor' in calendar && calendar.anchor ? new Date(calendar.anchor + 'T00:00:00.000Z') : null;
    matches = !!anchor && start >= anchor && (inclusiveCalendarDays(anchor, start) - 1) % length === 0 && inclusiveCalendarDays(start, end) === length;
  }
  if (!matches) throw new PayrollError('INVALID_DATE_RANGE', 'Coverage must match this workspace’s payroll calendar.');
  let expectedPayday: Date;
  if ('firstPayday' in calendar) {
    expectedPayday = fixedPaydayForCoverage(calendar, start, end);
  } else {
    expectedPayday = new Date(end);
    const lag = calendar.frequency === 'SEMI_MONTHLY' && first > 1 ? calendar.secondLag ?? calendar.lag : calendar.lag;
    expectedPayday.setUTCDate(expectedPayday.getUTCDate() + lag);
  }
  if (payday.getTime() !== expectedPayday.getTime()) {
    throw new PayrollError('INVALID_PAY_DATE', 'The configured payday is ' + expectedPayday.toISOString().slice(0, 10) + '.');
  }
}
