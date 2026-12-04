'use client';

import { useState } from 'react';
import { compensationBases, type FixedPayrollCalendar } from '@/features/payroll/calendar-rules';

export function PayrollCalendarFields({ calendar, basis, className = 'wp-input' }: {
  calendar?: FixedPayrollCalendar;
  basis?: (typeof compensationBases)[number];
  className?: string;
}) {
  const [frequency, setFrequency] = useState(calendar?.frequency ?? 'SEMI_MONTHLY');
  const [cutoff, setCutoff] = useState(calendar?.cutoff ?? 15);
  const semi = frequency === 'SEMI_MONTHLY';
  return <fieldset className="grid gap-4 rounded-lg border p-4 sm:col-span-2 sm:grid-cols-2">
    <legend className="px-1 text-sm font-semibold">Pay calendar</legend>
    <label className="grid gap-1 text-sm">Pay frequency
      <select className={className} name="payFrequency" value={frequency} onChange={event => setFrequency(event.target.value as typeof frequency)}>
        <option value="MONTHLY">Monthly</option><option value="SEMI_MONTHLY">Twice a month</option>
      </select>
    </label>
    <label className="grid gap-1 text-sm">Default compensation basis
      <select className={className} name="compensationBasis" defaultValue={basis ?? 'MONTHLY'}>
        <option value="HOURLY">Hourly</option><option value="DAILY">Daily</option><option value="MONTHLY">Monthly salary</option>
      </select>
    </label>
    {semi && <label className="grid gap-1 text-sm">First cutoff day
      <input className={className} name="cutoffDay" type="number" min={1} max={27} value={cutoff} onChange={event => setCutoff(Number(event.target.value))} required />
    </label>}
    <p className="self-end text-sm sm:col-span-2">{semi
      ? `Coverage is day 1 through day ${cutoff}, then day ${cutoff + 1} through month-end. Each cutoff closes its coverage period.`
      : 'Coverage runs from the first day through month-end. Month-end is the cutoff.'}</p>
    <PaydayField key={frequency} label={semi ? 'Payday for first coverage' : 'Payday'} name="firstPayday" initial={calendar?.firstPayday ?? (semi ? 25 : 'MONTH_END')} className={className} />
    {semi && <PaydayField label="Payday for month-end coverage" name="secondPayday" initial={calendar?.secondPayday ?? 10} className={className} />}
    <p className="text-xs sm:col-span-2">Payment uses the first occurrence of the selected day on or after cutoff. Short months use their last day.</p>
  </fieldset>;
}

function PaydayField({ label, name, initial, className }: { label: string; name: string; initial: string | number; className: string }) {
  return <label className="grid gap-1 text-sm">{label}
    <select className={className} name={name} defaultValue={initial}>
      {Array.from({ length: 31 }, (_, index) => index + 1).map(day => <option key={day} value={day}>Day {day}</option>)}
      <option value="MONTH_END">Last day of the month</option>
    </select>
  </label>;
}
