import { Building2, Layers, Palette, Settings2, Users } from 'lucide-react';
import Link from 'next/link';
import { hasWorkspaceService, serviceLabels } from '@/lib/tenant/services';
import { dailyPayBases, payFrequencies, weekdays, type Configuration } from './schema';

export function ApplicationSummary({
  data,
  organization,
  email,
  workspace,
}: {
  data: Configuration;
  organization: string;
  email: string;
  workspace: string;
}) {
  const { profile, services, branding, workforce, policies } = data;
  const has = (service: keyof typeof serviceLabels) => hasWorkspaceService(services, service);
  const calendar = policies.payrollCalendar;
  const day = (value: number | 'MONTH_END') => (value === 'MONTH_END' ? 'Last day of month' : 'Day ' + value);

  const payrollSummary = has('PAYROLL')
    ? calendar
      ? `${policies.compensationBasis?.toLowerCase() ?? 'monthly'} · ${payFrequencies[policies.payFrequency]} · ${
          calendar.frequency === 'SEMI_MONTHLY'
            ? `${day(calendar.firstPayday)} & ${day(calendar.secondPayday!)}`
            : day(calendar.firstPayday)
        }`
      : `${payFrequencies[policies.payFrequency]} · ${policies.payLagDays ?? 0} days after cutoff`
    : 'Not enabled';

  const sections = [
    {
      step: 1,
      title: 'Organization profile',
      Icon: Building2,
      summary: `${organization} · ${profile.industry} (${profile.size}) · ${profile.timeZone}`,
      details: [
        ['Business address', profile.address],
        ['Contact', `${profile.contactEmail} · ${profile.phone}`],
        ['Administrator email', email],
      ],
    },
    {
      step: 2,
      title: 'Selected services',
      Icon: Layers,
      summary: services?.map(service => serviceLabels[service]).join(', ') ?? 'Core HR',
      details: [],
    },
    {
      step: 3,
      title: 'Workspace personalization',
      Icon: Palette,
      summary: `Primary ${branding.primaryColor} · Accent ${branding.accentColor} · ${workspace}`,
      details: [],
    },
    {
      step: 4,
      title: 'Workforce structure',
      Icon: Users,
      summary: `${workforce.departments.length} departments · ${workforce.positions.length} positions · ${workforce.employmentTypes.join(', ')}`,
      details: [
        ['Departments', workforce.departments.join(', ')],
        ['Job positions', workforce.positions.join(', ')],
        ...(has('ATTENDANCE')
          ? [
              ['Working days', workforce.days.map(d => weekdays[d - 1]).join(', ')],
              ['Hours', `${workforce.start} to ${workforce.end}${workforce.breakStart ? ` (break at ${workforce.breakStart})` : ''}`],
            ]
          : []),
      ],
    },
    {
      step: 5,
      title: 'Service configuration',
      Icon: Settings2,
      summary: payrollSummary,
      details: [
        ...(has('ATTENDANCE') ? [['Attendance grace period', `${policies.graceMinutes} minutes`]] : []),
        ...(has('PAYROLL')
          ? [
              ['Daily pay basis', dailyPayBases[policies.dailyPayBasis]],
              ['Overtime / Late / Undertime', `PHP ${policies.overtimeRate ?? 0}/hr · ${policies.lateRate ?? 0}/min · ${policies.undertimeRate ?? 0}/min`],
            ]
          : []),
        ...(has('LEAVE')
          ? [
              ['Paid leave', policies.paidLeave.join(', ') || 'None configured'],
              ['Unpaid leave', policies.unpaidLeave.join(', ') || 'None configured'],
            ]
          : []),
        ...(has('RECRUITMENT') ? [['Career portal', policies.careersEnabled ? 'Enabled' : 'Disabled']] : []),
      ],
    },
  ];

  return (
    <div className="space-y-3">
      {sections.map(({ step, title, Icon, summary, details }) => (
        <section key={title} className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#FDF2F2] text-[#7A0000]">
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-slate-950">{title}</h3>
                <p className="mt-0.5 break-words text-xs text-slate-600">{summary}</p>
              </div>
            </div>
            <Link
              href={`/register/onboarding?step=${step}`}
              className="shrink-0 text-xs font-semibold text-[#7A0000] hover:underline"
            >
              Edit
            </Link>
          </div>
          {details.length > 0 && (
            <dl className="mt-3 grid gap-x-6 gap-y-1.5 border-t border-slate-100 pt-3 text-xs sm:grid-cols-2">
              {details.map(([label, value]) => (
                <div key={label} className="min-w-0">
                  <dt className="font-medium text-slate-500">{label}</dt>
                  <dd className="break-words text-slate-800">{value}</dd>
                </div>
              ))}
            </dl>
          )}
        </section>
      ))}
    </div>
  );
}
