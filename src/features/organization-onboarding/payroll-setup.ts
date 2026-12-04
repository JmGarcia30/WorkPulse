import { Prisma, type CompensationType } from '@prisma/client';
import type { FixedPayrollCalendar } from '@/features/payroll/calendar-rules';

export async function initializeApprovedPayroll(db: Pick<Prisma.TransactionClient, 'organization'>, organizationId: string, calendar: FixedPayrollCalendar, basis: CompensationType) {
  return db.organization.updateMany({
    where: { id: organizationId, enabledServices: { has: 'PAYROLL' }, payrollCalendar: { equals: Prisma.DbNull } },
    data: { payrollCalendar: calendar, defaultPayFrequency: calendar.frequency, defaultCompensationBasis: basis },
  });
}
