import { dailyPayBases, payFrequencies, weekdays, type Configuration } from './schema';

export function ApplicationSummary({ data, organization, email, workspace }: {
  data: Configuration; organization: string; email: string; workspace: string;
}) {
  const { profile, branding, workforce, policies } = data;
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
      ['Employment types', workforce.employmentTypes.join(', ')], ['Working days', workforce.days.map(day => weekdays[day - 1]).join(', ')],
      ['Working hours', workforce.start + ' to ' + workforce.end],
      ['Meal break', workforce.breakStart ? workforce.breakStart + ' for 1 hour' : 'None configured'],
    ] },
    { title: 'HR configuration', rows: [
      ['Attendance', 'Clock in and out on working days · ' + policies.graceMinutes + ' min grace'],
      ['Payroll frequency', payFrequencies[policies.payFrequency]], ['Daily pay basis', dailyPayBases[policies.dailyPayBasis]],
      ['Paid leave', policies.paidLeave.join(', ') || 'None configured'], ['Unpaid leave', policies.unpaidLeave.join(', ') || 'None configured'],
      ['Career portal', policies.careersEnabled ? 'Enabled' : 'Disabled'], ['Subscription', policies.planTier === 'PRO' ? 'Pro' : 'Basic'],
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
