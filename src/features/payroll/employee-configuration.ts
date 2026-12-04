import { CompensationType, CompensationStatus, PayFrequency, PayrollPeriodStatus, Prisma, Role } from '@prisma/client';
import { prisma } from '@/lib/db/prisma';
import { PayrollError, parseCompensationType } from './domain';
import { payrollCalendarSchema, validatePayrollCalendar } from './calendar';
import { hasWorkspaceService } from '@/lib/tenant/services';
import { lockPayrollEmployee, lockPayrollPeriod, payrollTransaction, type PayrollDb } from './transactions';
import { validateEmployeeAttendanceRates, type EmployeeAttendanceRates } from './attendance-rates';

export type SaveEmployeePayrollConfigurationInput = {
  organizationId: string;
  actorUserId: string;
  employeeId: string;
  payrollPeriodId: string;
  monthlyBaseSalary: string;
  compensationType?: string;
  overtimePayPerHour: string;
  undertimeDeductionPerHour: string;
  lateDeductionPerMinute: string;
  absenceDeductionPerDay: string;
  notifyOnPayslipReady: boolean;
};

function parsePesos(value: string, label: string): Prisma.Decimal {
  if (!/^(?:0|[1-9][0-9]{0,9})(?:\.[0-9]{1,2})?$/.test(value.trim())) {
    throw new PayrollError('INVALID_RATE', `${label} must be a positive PHP amount with up to two decimal places.`);
  }
  const amount = new Prisma.Decimal(value);
  if (!amount.isFinite() || amount.lte(0) || amount.gt('9999999999.99')) {
    throw new PayrollError('INVALID_RATE', `${label} must be greater than zero and within the supported amount range.`);
  }
  return amount;
}

export async function saveEmployeePayrollConfiguration(input: SaveEmployeePayrollConfigurationInput, db: PayrollDb = prisma) {
  return payrollTransaction(db, async tx => {
    const actor = await tx.user.findFirst({
      where: { id: input.actorUserId, organizationId: input.organizationId, role: { in: [Role.ORGANIZATION_ADMIN, Role.HR_ADMIN] } },
      select: { organization: { select: { enabledServices: true, payrollCalendar: true, defaultCompensationBasis: true } } },
    });
    if (!actor || !hasWorkspaceService(actor.organization.enabledServices, 'PAYROLL')) throw new PayrollError('FORBIDDEN', 'Only authorized HR administrators may save payroll configuration.');

    await lockPayrollPeriod(tx, input.organizationId, input.payrollPeriodId);
    await lockPayrollEmployee(tx, input.organizationId, input.employeeId);

    const [employee, period] = await Promise.all([
      tx.employee.findFirst({ where: { id: input.employeeId, organizationId: input.organizationId, employeeStatus: 'ACTIVE' }, select: { id: true } }),
      tx.payrollPeriod.findFirst({ where: { id: input.payrollPeriodId, organizationId: input.organizationId } }),
    ]);
    if (!employee) throw new PayrollError('EMPLOYEE_NOT_FOUND', 'Select an active employee from your organization.');
    if (!period) throw new PayrollError('NOT_FOUND', 'Select an existing payroll period.');
    if (period.status === PayrollPeriodStatus.FINALIZED) {
      throw new PayrollError('FINALIZED', 'This cutoff is finalized. Choose an open future cutoff to change salary or attendance rates.');
    }
    const start = period.periodStart;
    const end = period.periodEnd;
    const modular = actor.organization.enabledServices.length > 0;
    const calendar = actor.organization.payrollCalendar ? payrollCalendarSchema.parse(actor.organization.payrollCalendar) : null;
    if (modular && !calendar) throw new PayrollError('SETUP_REQUIRED', 'Save the pay calendar in Workspace Services first.');
    if (calendar) validatePayrollCalendar(calendar, start, end, period.payDate);
    const firstDay = start.getUTCDate() === 1;
    const lastOfMonth = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0)).getUTCDate();
    const sameMonth = start.getUTCFullYear() === end.getUTCFullYear() && start.getUTCMonth() === end.getUTCMonth();
    const cutoff = calendar?.cutoff ?? 15;
    const semi = sameMonth && ((firstDay && end.getUTCDate() === cutoff) || (start.getUTCDate() === cutoff + 1 && end.getUTCDate() === lastOfMonth));
    const monthly = sameMonth && firstDay && end.getUTCDate() === lastOfMonth;
    if (!semi && !monthly) {
      throw new PayrollError('SETUP_REQUIRED', 'This simple configuration supports full monthly or standard 1–15 / 16–month-end cutoffs. Use the existing advanced workflow for other schedules.');
    }
    const frequency = semi ? PayFrequency.SEMI_MONTHLY : PayFrequency.MONTHLY;
    const rateFields = [input.overtimePayPerHour, input.undertimeDeductionPerHour, input.lateDeductionPerMinute, input.absenceDeductionPerDay];
    const hasIndividualRates = !modular || rateFields.some(value => value.trim());
    const rates: EmployeeAttendanceRates | null = hasIndividualRates ? {
      overtimePayPerHour: parsePesos(input.overtimePayPerHour, 'Overtime pay per hour'),
      undertimeDeductionPerHour: parsePesos(input.undertimeDeductionPerHour, 'Undertime deduction per hour'),
      lateDeductionPerMinute: parsePesos(input.lateDeductionPerMinute, 'Late deduction per minute'),
      absenceDeductionPerDay: parsePesos(input.absenceDeductionPerDay, 'Absence deduction per day'),
    } : null;

    const monthStart = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), 1));
    const monthEnd = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0));
    const applicable = await tx.employeeCompensation.findMany({
      where: {
        organizationId: input.organizationId, employeeId: employee.id, status: CompensationStatus.ACTIVE,
        effectiveFrom: { lte: start }, OR: [{ effectiveTo: null }, { effectiveTo: { gte: end } }],
      },
      orderBy: { effectiveFrom: 'desc' },
    });
    if (applicable.length > 1) throw new PayrollError('SETUP_REQUIRED', 'Multiple employee salary records cover this cutoff. Resolve the overlap before saving.');
    const current = applicable[0];
    const basis = modular ? parseCompensationType(input.compensationType || current?.compensationType || actor.organization.defaultCompensationBasis || 'MONTHLY') : CompensationType.MONTHLY;
    const baseRate = parsePesos(input.monthlyBaseSalary, 'Base compensation');
    if (rates) {
      if (basis !== 'MONTHLY') throw new PayrollError('INVALID_RATE', 'Hourly and daily compensation use the organization attendance policy.');
      validateEmployeeAttendanceRates(baseRate, rates);
    }
    if (current && ((!modular && current.compensationType !== CompensationType.MONTHLY) || current.currency !== 'PHP' || current.payFrequency !== frequency)) {
      throw new PayrollError('SETUP_REQUIRED', 'The employee has a different compensation arrangement. Use the existing verified compensation workflow for that arrangement.');
    }
    const data = {
      baseRate, compensationType: basis,
      overtimePayPerHour: rates?.overtimePayPerHour ?? null,
      undertimeDeductionPerHour: rates?.undertimeDeductionPerHour ?? null,
      lateDeductionPerMinute: rates?.lateDeductionPerMinute ?? null,
      absenceDeductionPerDay: rates?.absenceDeductionPerDay ?? null,
      notifyOnPayslipReady: input.notifyOnPayslipReady,
    };
    if (current) {
      const sameRates = (['overtimePayPerHour', 'undertimeDeductionPerHour', 'lateDeductionPerMinute', 'absenceDeductionPerDay'] as const)
        .every(key => data[key] === null ? current[key] === null : current[key]?.eq(data[key]));
      const same = current.baseRate.eq(baseRate) && current.compensationType === basis && sameRates
        && current.notifyOnPayslipReady === input.notifyOnPayslipReady;
      if (same) return { id: current.id, saved: false };
      const used = await tx.payrollEntry.findMany({
        where: { organizationId: input.organizationId, employeeId: employee.id, employeeCompensationId: current.id },
        select: { payrollPeriod: { select: { periodStart: true, periodEnd: true } } },
      });
      if (used.length === 0) {
        await tx.employeeCompensation.update({ where: { id: current.id }, data });
        return { id: current.id, saved: true };
      }
      if (current.effectiveFrom >= monthStart || used.some(row => row.payrollPeriod.periodEnd >= monthStart)) {
        throw new PayrollError('SETUP_REQUIRED', 'This salary record already has payroll calculations for the selected month. To preserve history, configure a future month after the existing entries.');
      }
      if (current.effectiveTo && current.effectiveTo < monthEnd) {
        throw new PayrollError('SETUP_REQUIRED', 'Compensation does not cover the full contribution month.');
      }
      const previousDay = new Date(monthStart.getTime() - 86_400_000);
      await tx.employeeCompensation.update({ where: { id: current.id }, data: { effectiveTo: previousDay } });
      const created = await tx.employeeCompensation.create({
        data: {
          organizationId: input.organizationId, employeeId: employee.id,
          currency: 'PHP',
          payFrequency: current.payFrequency, effectiveFrom: monthStart,
          effectiveTo: current.effectiveTo, status: CompensationStatus.ACTIVE, ...data,
        },
      });
      return { id: created.id, saved: true };
    }
    const overlap = await tx.employeeCompensation.findFirst({
      where: {
        organizationId: input.organizationId, employeeId: employee.id,
        effectiveFrom: { lte: monthEnd },
        OR: [{ effectiveTo: null }, { effectiveTo: { gte: monthStart } }],
      },
      select: { id: true },
    });
    if (overlap) throw new PayrollError('SETUP_REQUIRED', 'An existing compensation record overlaps this month. Resolve it in employee compensation records.');
    const created = await tx.employeeCompensation.create({
      data: {
        organizationId: input.organizationId, employeeId: employee.id,
        currency: 'PHP',
        payFrequency: frequency,
        effectiveFrom: monthStart, status: CompensationStatus.ACTIVE, ...data,
      },
    });
    return { id: created.id, saved: true };
  });
}
