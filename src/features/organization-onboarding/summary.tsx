import { hasWorkspaceService, serviceLabels } from '@/lib/tenant/services';
import { dailyPayBases, payFrequencies, weekdays, type Configuration } from './schema';

export function ApplicationSummary({ data, organization, email, workspace }: {
  data: Configuration; organization: string; email: string; workspace: string;
}) {
  const { profile, services, branding, workforce, policies } = data;
  const has = (service: keyof typeof serviceLabels) => hasWorkspaceService(services, service);
  const calendar = policies.payrollCalendar;
  const day = (value: number | 'MONTH_END') => value === 'MONTH_END' ? 'Last day of the month' : 'Day ' + value;
  const groups = [
    { title: 'Organization profile', rows: [
      ['Organization', organization], ['Industry', profile.industry], ['Size', profile.size],
      ['Business address', profile.address], ['Contact', profile.contactEmail + ' · ' + profile.phone],
      ['Administrator email', email], ['Time zone', profile.timeZone],
    ] },
    { title: 'Workspace personalization', rows: [
      ['Workspace URL', workspace], ['Primary color', branding.primaryColor], ['Accent color', branding.accentColor],
    ] },
    { title: 'Workforce structure', rows: [
      ['Departments', workforce.departments.join(', ')], ['Job positions', workforce.positions.join(', ')],
      ['Employment types', workforce.employmentTypes.join(', ')], ...has('ATTENDANCE') ? [['Working days', workforce.days.map(day => weekdays[day - 1]).join(', ')],
      ['Working hours', workforce.start + ' to ' + workforce.end],
      ['Meal break', workforce.breakStart ? workforce.breakStart + ' for 1 hour' : 'None configured']] : [],
    ] },
    { title: 'HR configuration', rows: [
      ...(has('ATTENDANCE') ? [['Attendance', policies.graceMinutes + ' minute grace period']] : []),
      ...(has('PAYROLL') ? [['Payroll frequency', payFrequencies[policies.payFrequency]], ['Daily pay basis', dailyPayBases[policies.dailyPayBasis]],
        ...(calendar ? [
          ['Default compensation basis', policies.compensationBasis?.toLowerCase() ?? 'Monthly'],
          ['Coverage', calendar.frequency === 'SEMI_MONTHLY' ? `Days 1–${calendar.cutoff} and ${calendar.cutoff + 1}–month-end` : 'First day to month-end'],
          [calendar.frequency === 'SEMI_MONTHLY' ? 'First coverage payday' : 'Payday', day(calendar.firstPayday)],
          ...(calendar.secondPayday ? [['Month-end coverage payday', day(calendar.secondPayday)]] : []),
        ] : [['Payday', (policies.payLagDays ?? 0) + ' calendar days after cutoff']]), ['Overtime hourly rate', policies.overtimeRate ?? 0], ['Late deduction per minute', policies.lateRate ?? 0], ['Undertime deduction per minute', policies.undertimeRate ?? 0], ['Absence deduction', policies.deductAbsences ? 'Daily rate' : 'None']] : []),
      ...(has('LEAVE') ? [['Paid leave', policies.paidLeave.join(', ') || 'None configured'], ['Unpaid leave', policies.unpaidLeave.join(', ') || 'None configured']] : []),
      ...(has('RECRUITMENT') ? [['Career portal', policies.careersEnabled ? 'Enabled' : 'Disabled']] : []), ['Requested services', services?.map(service => serviceLabels[service]).join(', ') ?? (policies.planTier === 'PRO' ? 'Legacy Pro application' : 'Legacy Basic application')],
    ] },
  ];
  return <div className="grid gap-4 sm:grid-cols-2">
    {groups.map(group => <section className="rounded-xl border border-slate-200 p-4" key={group.title}>
      <h3 className="mb-3 text-sm font-semibold">{group.title}</h3>
      <dl className="space-y-2 text-sm">
        {group.rows.map(([label, value]) => <div className="grid gap-0.5" key={label}>
          <dt className="text-xs font-medium text-slate-600">{label}</dt><dd className="break-words">{value}</dd>
        </div>)}
      </dl>
    </section>)}
  </div>;
}
