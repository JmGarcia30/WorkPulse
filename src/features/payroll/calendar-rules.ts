import { z } from 'zod';

export const supportedPayrollFrequencies = ['MONTHLY', 'SEMI_MONTHLY'] as const;
export const compensationBases = ['HOURLY', 'DAILY', 'MONTHLY'] as const;

const payday = z.union([z.literal('MONTH_END'), z.number().int().min(1).max(31)]);
export type Payday = z.infer<typeof payday>;

function monthEnd(year: number, month: number) {
  return new Date(Date.UTC(year, month + 1, 0));
}

/** The first occurrence on or after cutoff. A short month uses its last day. */
export function nextPayday(cutoff: Date, rule: Payday) {
  const year = cutoff.getUTCFullYear();
  const month = cutoff.getUTCMonth();
  function inMonth(offset: number) {
    const end = monthEnd(year, month + offset);
    return rule === 'MONTH_END' ? end : new Date(Date.UTC(year, month + offset, Math.min(rule, end.getUTCDate())));
  }
  const thisMonth = inMonth(0);
  return thisMonth >= cutoff ? thisMonth : inMonth(1);
}

export const fixedPayrollCalendarSchema = z.object({
  frequency: z.enum(supportedPayrollFrequencies),
  cutoff: z.number().int().min(1).max(27),
  firstPayday: payday,
  secondPayday: payday.optional(),
}).superRefine((value, context) => {
  if (value.frequency === 'MONTHLY') return;
  const second = value.secondPayday;
  if (!second) {
    context.addIssue({ code: 'custom', path: ['secondPayday'], message: 'Choose the payday for month-end coverage.' });
    return;
  }
  // Two consecutive years cover all month lengths and the December rollover.
  for (let index = 0; index < 24; index++) {
    const firstPay = nextPayday(new Date(Date.UTC(2027, index, value.cutoff)), value.firstPayday);
    const secondPay = nextPayday(monthEnd(2027, index), second);
    const followingPay = nextPayday(new Date(Date.UTC(2027, index + 1, value.cutoff)), value.firstPayday);
    if (firstPay >= secondPay || secondPay >= followingPay) {
      context.addIssue({ code: 'custom', path: ['secondPayday'], message: 'Choose distinct paydays that follow coverage order. For a 15th cutoff and paydays on the 10th and 25th, use the 25th for first coverage and the 10th for month-end coverage.' });
      break;
    }
  }
});

export type FixedPayrollCalendar = z.infer<typeof fixedPayrollCalendarSchema>;

export function fixedPaydayForCoverage(calendar: FixedPayrollCalendar, start: Date, end: Date) {
  return nextPayday(end, calendar.frequency === 'SEMI_MONTHLY' && start.getUTCDate() > 1 ? calendar.secondPayday! : calendar.firstPayday);
}

export function readPayrollDefaults(form: FormData) {
  const rule = (field: string) => {
    const raw = form.get(field);
    return raw === 'MONTH_END' ? raw : raw ? Number(raw) : undefined;
  };
  const frequency = form.get('payFrequency');
  return z.object({ calendar: fixedPayrollCalendarSchema, basis: z.enum(compensationBases) }).safeParse({
    calendar: {
      frequency, cutoff: frequency === 'MONTHLY' ? 15 : Number(form.get('cutoffDay')),
      firstPayday: rule('firstPayday'), secondPayday: frequency === 'SEMI_MONTHLY' ? rule('secondPayday') : undefined,
    },
    basis: form.get('compensationBasis'),
  });
}
