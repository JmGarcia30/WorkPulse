import { createHash } from 'node:crypto';
import { AttendanceDisposition, AttendanceStatus } from '@prisma/client';

export type PayrollAttendanceFact = {
  attendanceDate: Date;
  attendanceStatus: AttendanceStatus;
  disposition: AttendanceDisposition;
  lateSeconds: number | null;
  undertimeSeconds: number | null;
  overtimeSeconds?: number | null;
  workedSeconds?: number | null;
  scheduledStartAt?: Date | null;
  scheduledEndAt?: Date | null;
  scheduledUnpaidBreakSeconds?: number;
};

/** Financial attendance policies require a complete, resolved period. */
export function attendanceReadinessIssue(days: PayrollAttendanceFact[], expectedDays: number): string | null {
  if (days.length !== expectedDays) return `Attendance must be materialized for all ${expectedDays} calendar days before this payroll policy can be calculated.`;
  const missing = days.filter(day => day.attendanceStatus === AttendanceStatus.NO_SCHEDULE).length;
  if (missing) return `Work schedule is missing for ${missing} attendance day(s). Assign the schedule and evaluate attendance before payroll.`;
  const unresolved = days.filter(day => day.attendanceStatus === AttendanceStatus.OPEN || day.attendanceStatus === AttendanceStatus.INCOMPLETE);
  if (unresolved.length) return `Attendance is unresolved for ${unresolved.length} day(s) (OPEN/INCOMPLETE). Complete or review attendance before payroll.`;
  return null;
}

/** Hash only calculation inputs, not recalculation timestamps or display data. */
export function payrollAttendanceEvidence(days: PayrollAttendanceFact[], version: 'v1' | 'v2' | 'v3' = 'v1'): string {
  const facts = [...days].sort((a, b) => a.attendanceDate.getTime() - b.attendanceDate.getTime()).map(day => [
    day.attendanceDate.toISOString().slice(0, 10), day.attendanceStatus, day.disposition, day.lateSeconds, day.undertimeSeconds,
    ...(version !== 'v1' ? [day.overtimeSeconds ?? null] : []),
    ...(version === 'v3' ? [day.workedSeconds ?? null, day.scheduledStartAt?.toISOString(), day.scheduledEndAt?.toISOString(), day.scheduledUnpaidBreakSeconds ?? 0] : []),
  ]);
  return 'attendance-' + version + ':' + createHash('sha256').update(JSON.stringify(facts)).digest('hex');
}
