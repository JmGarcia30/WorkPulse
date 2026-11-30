import { Prisma } from '@prisma/client';
import { attendanceDateForInstant, parseAttendanceDate, instantForLocalSecond } from '@/features/attendance/domain';
import { forecastWeekly, recommend, shiftDate, type WeeklyObservation } from './forecast';

// Called only after persisted actor validation and the FULL entitlement branch.
export async function readForecasts(db: Prisma.TransactionClient, organizationId: string, timeZone: string,
  cohort: string[] | null, asOf: Date) {
  const today = parseAttendanceDate(attendanceDateForInstant(asOf, timeZone));
  const nextFrom = today.subtract({ days: today.dayOfWeek - 1 }).toString();
  const start = shiftDate(nextFrom, -16 * 7);
  const startInstant = instantForLocalSecond(start, 0, timeZone);
  const endInstant = instantForLocalSecond(nextFrom, 0, timeZone);
  const sqlCohort = cohort === null ? Prisma.empty : cohort.length ? Prisma.sql`AND e."id" IN (${Prisma.join(cohort)})` : Prisma.sql`AND FALSE`;
  const [attendance, applications] = await Promise.all([
    db.$queryRaw<Array<{ from: string; records: bigint; present: bigint; dates: bigint }>>(Prisma.sql`
      SELECT to_char(date_trunc('week', d."attendanceDate"), 'YYYY-MM-DD') AS "from",
        COUNT(*) AS records, COUNT(*) FILTER (WHERE d."attendanceStatus" = 'PRESENT') AS present,
        COUNT(DISTINCT d."attendanceDate") AS dates
      FROM "DailyAttendanceRecord" d JOIN "Employee" e ON e."id" = d."employeeId"
      WHERE d."organizationId" = ${organizationId} AND e."organizationId" = ${organizationId}
        AND d."attendanceDate" >= ${start}::date AND d."attendanceDate" < ${nextFrom}::date
        AND d."finalizedAt" IS NOT NULL AND d."finalizedAt" <= ${asOf}
        AND d."disposition" = 'NORMAL' AND d."attendanceStatus" IN ('PRESENT', 'ABSENT', 'INCOMPLETE')
        ${sqlCohort}
      GROUP BY date_trunc('week', d."attendanceDate") ORDER BY "from"
    `),
    db.$queryRaw<Array<{ from: string; records: bigint; first: Date }>>(Prisma.sql`
      SELECT to_char(date_trunc('week', a."appliedAt" AT TIME ZONE 'UTC' AT TIME ZONE ${timeZone}), 'YYYY-MM-DD') AS "from",
        COUNT(*) AS records,
        (SELECT MIN(a0."appliedAt") FROM "Application" a0 JOIN "Job" j0 ON j0."id" = a0."jobId"
          WHERE j0."organizationId" = ${organizationId} AND a0."appliedAt" < ${endInstant}) AS first
      FROM "Application" a JOIN "Job" j ON j."id" = a."jobId"
      WHERE j."organizationId" = ${organizationId} AND a."appliedAt" >= ${startInstant}
        AND a."appliedAt" < ${endInstant}
      GROUP BY 1 ORDER BY "from"
    `),
  ]);
  const first = applications[0]?.first;
  const firstDate = first ? attendanceDateForInstant(first, timeZone) : null;
  const attendanceHistory: WeeklyObservation[] = [], recruitmentHistory: WeeklyObservation[] = [];
  for (let i = 0; i < 16; i++) {
    const from = shiftDate(start, i * 7);
    const a = attendance.find(row => row.from === from), r = applications.find(row => row.from === from);
    attendanceHistory.push({ from, records: Number(a?.records ?? 0),
      value: a && Number(a.records) >= 10 && Number(a.dates) >= 3 ? 100 * Number(a.present) / Number(a.records) : null });
    // Exclude the first activity week. Absent application rows do not prove zero activity:
    // there is no completeness ledger, so gaps must remain unknown.
    recruitmentHistory.push({ from, records: Number(r?.records ?? 0),
      value: firstDate && firstDate < from && r ? Number(r.records) : null });
  }
  const attendanceForecast = forecastWeekly(attendanceHistory, 'attendance', nextFrom);
  const recruitmentForecast = forecastWeekly(recruitmentHistory, 'recruitment', nextFrom);
  return { attendance: attendanceForecast, recruitment: recruitmentForecast,
    recommendations: recommend([attendanceForecast, recruitmentForecast]), generatedAt: asOf.toISOString(),
    historyFrom: start, historyTo: shiftDate(nextFrom, -1), timeZone };
}
