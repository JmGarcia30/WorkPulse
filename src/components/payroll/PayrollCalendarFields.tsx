'use client';

import { Calendar, CalendarDays, Clock, Wallet } from 'lucide-react';
import { useState } from 'react';
import { compensationBases, nextPayday, type FixedPayrollCalendar, type Payday } from '@/features/payroll/calendar-rules';

const basisCards: Array<{
  value: (typeof compensationBases)[number];
  title: string;
  subtitle: string;
  Icon: typeof Clock;
}> = [
  { value: 'HOURLY', title: 'Hourly Rate', subtitle: 'Pay based on hours worked.', Icon: Clock },
  { value: 'DAILY', title: 'Daily Rate', subtitle: 'Pay based on days worked.', Icon: CalendarDays },
  { value: 'MONTHLY', title: 'Monthly Salary', subtitle: 'Fixed salary per month.', Icon: Wallet },
];

function parsePayday(raw: string): Payday {
  return raw === 'MONTH_END' ? 'MONTH_END' : Number(raw);
}

function formatUtcDate(date: Date) {
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    weekday: 'short',
    timeZone: 'UTC',
  });
}

export function PayrollCalendarFields({
  calendar,
  basis,
  className = 'wp-input',
}: {
  calendar?: FixedPayrollCalendar;
  basis?: (typeof compensationBases)[number];
  className?: string;
}) {
  const [selectedBasis, setSelectedBasis] = useState<(typeof compensationBases)[number]>(basis ?? 'MONTHLY');
  const [frequency, setFrequency] = useState<FixedPayrollCalendar['frequency']>(calendar?.frequency ?? 'SEMI_MONTHLY');
  const [cutoff, setCutoff] = useState<number>(calendar?.cutoff ?? 15);
  const [firstPayday, setFirstPayday] = useState<Payday>(calendar?.firstPayday ?? (calendar?.frequency === 'MONTHLY' ? 'MONTH_END' : 25));
  const [secondPayday, setSecondPayday] = useState<Payday>(calendar?.secondPayday ?? 10);

  const semi = frequency === 'SEMI_MONTHLY';
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();
  const monthEndDate = new Date(Date.UTC(y, m + 1, 0));
  const safeCutoff = Math.min(27, Math.max(1, Number.isFinite(cutoff) ? cutoff : 15));
  const firstCutoffDate = semi ? new Date(Date.UTC(y, m, safeCutoff)) : monthEndDate;
  const firstPreview = nextPayday(firstCutoffDate, firstPayday);
  const secondPreview = semi ? nextPayday(monthEndDate, secondPayday) : null;

  return (
    <div className="space-y-5 sm:col-span-2">
      <fieldset className="space-y-2.5">
        <legend className="text-sm font-semibold text-slate-900">Default compensation basis</legend>
        <div className="grid gap-3 sm:grid-cols-3">
          {basisCards.map(({ value, title, subtitle, Icon }) => {
            const active = selectedBasis === value;
            return (
              <label
                key={value}
                className={
                  'flex cursor-pointer flex-col gap-2 rounded-xl border p-3.5 transition-colors ' +
                  (active
                    ? 'border-[#7A0000] bg-[#FDF2F2] text-slate-950'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300')
                }
              >
                <div className="flex items-center justify-between">
                  <span
                    className={
                      'flex h-8 w-8 items-center justify-center rounded-lg ' +
                      (active ? 'bg-[#7A0000] text-white' : 'bg-slate-100 text-slate-600')
                    }
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <input
                    type="radio"
                    name="compensationBasis"
                    value={value}
                    checked={active}
                    onChange={() => setSelectedBasis(value)}
                    className="h-4 w-4 accent-[#7A0000]"
                  />
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-950">{title}</p>
                  <p className="mt-0.5 text-xs text-slate-600">{subtitle}</p>
                </div>
              </label>
            );
          })}
        </div>
      </fieldset>

      <div className="grid gap-4 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2">
        <fieldset className="space-y-2 sm:col-span-2">
          <legend className="text-sm font-semibold text-slate-900">Payroll frequency</legend>
          <div className="flex flex-wrap gap-3">
            {[
              { value: 'MONTHLY' as const, label: 'Monthly' },
              { value: 'SEMI_MONTHLY' as const, label: 'Semi-monthly (twice a month)' },
            ].map(option => {
              const active = frequency === option.value;
              return (
                <label
                  key={option.value}
                  className={
                    'inline-flex cursor-pointer items-center gap-2 rounded-lg border px-3.5 py-2 text-sm font-medium transition-colors ' +
                    (active
                      ? 'border-[#7A0000] bg-[#FDF2F2] text-[#7A0000]'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50')
                  }
                >
                  <input
                    type="radio"
                    name="payFrequency"
                    value={option.value}
                    checked={active}
                    onChange={() => {
                      setFrequency(option.value);
                      if (option.value === 'MONTHLY' && !calendar) setFirstPayday('MONTH_END');
                      if (option.value === 'SEMI_MONTHLY' && !calendar) {
                        setFirstPayday(25);
                        setSecondPayday(10);
                      }
                    }}
                    className="h-4 w-4 accent-[#7A0000]"
                  />
                  {option.label}
                </label>
              );
            })}
          </div>
        </fieldset>

        {semi && (
          <label className="grid gap-1.5 text-sm font-medium text-slate-800 sm:col-span-2 sm:max-w-xs">
            First cutoff day
            <input
              className={className}
              name="cutoffDay"
              type="number"
              min={1}
              max={27}
              value={cutoff}
              onChange={event => setCutoff(Number(event.target.value))}
              required
            />
          </label>
        )}

        <PaydayField
          label={semi ? 'Payday for 1st coverage (days 1–' + safeCutoff + ')' : 'Monthly payday'}
          name="firstPayday"
          value={firstPayday}
          onChange={val => setFirstPayday(parsePayday(val))}
          className={className}
        />

        {semi && (
          <PaydayField
            label={'Payday for 2nd coverage (days ' + (safeCutoff + 1) + '–month-end)'}
            name="secondPayday"
            value={secondPayday}
            onChange={val => setSecondPayday(parsePayday(val))}
            className={className}
          />
        )}

        <div className="rounded-xl border border-[#F3D8D8] bg-[#FDF8F8] p-4 sm:col-span-2">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[#7A0000]">
            <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
            Payroll calendar preview
          </div>
          <p className="mt-1 text-xs text-slate-600">
            {semi
              ? `Coverage runs days 1–${safeCutoff} and ${safeCutoff + 1}–month-end. Short months and leap years clamp automatically.`
              : 'Coverage runs from the 1st through the last day of the month. Short months clamp automatically.'}
          </p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div className="rounded-lg border border-slate-200 bg-white px-3.5 py-2.5">
              <p className="text-sm font-semibold text-slate-950">{formatUtcDate(firstPreview)}</p>
              <p className="text-xs text-slate-500">{semi ? '1st Payroll' : 'Monthly Payroll'}</p>
            </div>
            {semi && secondPreview && (
              <div className="rounded-lg border border-slate-200 bg-white px-3.5 py-2.5">
                <p className="text-sm font-semibold text-slate-950">{formatUtcDate(secondPreview)}</p>
                <p className="text-xs text-slate-500">2nd Payroll</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function PaydayField({
  label,
  name,
  value,
  onChange,
  className,
}: {
  label: string;
  name: string;
  value: Payday;
  onChange(value: string): void;
  className: string;
}) {
  return (
    <label className="grid gap-1.5 text-sm font-medium text-slate-800">
      {label}
      <select className={className} name={name} value={String(value)} onChange={event => onChange(event.target.value)}>
        {Array.from({ length: 31 }, (_, index) => index + 1).map(day => (
          <option key={day} value={day}>
            Day {day}
          </option>
        ))}
        <option value="MONTH_END">Last day of the month</option>
      </select>
    </label>
  );
}
