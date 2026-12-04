import { Prisma } from '@prisma/client';
import { PayrollError } from './domain';

export function calculateHourlyBasicPay(rate: Prisma.Decimal, attendance: {
  workedSeconds: number | null;
  overtimeSeconds: number | null;
}[], paidLeaveSeconds = 0) {
  let payableSeconds = paidLeaveSeconds;
  for (const day of attendance) {
    if (day.workedSeconds === null || day.workedSeconds < 0) {
      throw new PayrollError('SETUP_REQUIRED', 'Resolve missing worked hours before generating hourly payroll.');
    }
    payableSeconds += Math.max(0, day.workedSeconds - (day.overtimeSeconds ?? 0));
  }
  return { payableSeconds, amount: rate.mul(payableSeconds).div(3600).toDecimalPlaces(2) };
}
