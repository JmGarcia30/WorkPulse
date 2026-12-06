'use client';

import {
  BarChart3,
  Briefcase,
  CalendarCheck,
  Check,
  Clock,
  Info,
  Upload,
  UserCheck,
  Users,
  Wallet,
} from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { startTransition, useActionState, useEffect, useState } from 'react';
import { PayrollCalendarFields } from '@/components/payroll/PayrollCalendarFields';
import { readableForeground } from '@/features/organization-branding/schema';
import { hasWorkspaceService, serviceLabels, workspaceServices, type WorkspaceService } from '@/lib/tenant/services';
import { saveWorkspaceStep } from './actions';
import { SelectableOptionList } from './item-list';
import {
  commonPaidLeaveTypes,
  commonUnpaidLeaveTypes,
  dailyPayBases,
  defaultWorkforceSuggestions,
  defaults,
  gracePeriodPresets,
  industries,
  recruitmentDocuments,
  stepTitles,
  suggestions,
  timeZones,
  weekdays,
  workforceSizes,
  type Configuration,
} from './schema';
import { ApplicationSummary } from './summary';

const inputClass =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 placeholder:text-slate-400 focus:border-[#7A0000] focus:outline-none';

const serviceMeta: Record<WorkspaceService, { desc: string; Icon: typeof Users }> = {
  HR: { desc: 'Employee records, departments, and organization management.', Icon: Users },
  RECRUITMENT: { desc: 'Job postings, applications, and AI-assisted resume parsing.', Icon: Briefcase },
  ATTENDANCE: { desc: 'Timekeeping, work schedules, and attendance monitoring.', Icon: Clock },
  PAYROLL: { desc: 'Salary computation, deductions, and payslips.', Icon: Wallet },
  LEAVE: { desc: 'Leave requests, balances, and policies.', Icon: CalendarCheck },
  ESS: { desc: 'Self-service portal for attendance, leave, and payslips.', Icon: UserCheck },
  ANALYTICS: { desc: 'Workforce reports and decision support.', Icon: BarChart3 },
};

export function WorkspaceWizard({
  step,
  draft,
  name,
  email,
  workspace,
  savedLogo,
}: {
  step: number;
  draft: Partial<Configuration>;
  name: string;
  email: string;
  workspace: string;
  savedLogo?: string;
}) {
  const [state, action, pending] = useActionState(saveWorkspaceStep, {});
  const initialIndustry = draft.profile?.industry ?? '';
  const [industry, setIndustry] = useState(
    industries.includes(initialIndustry) ? initialIndustry : initialIndustry ? 'Other' : ''
  );
  const [selectedServices, setSelectedServices] = useState<string[]>(draft.services ?? ['HR']);
  const [primary, setPrimary] = useState(draft.branding?.primaryColor ?? defaults.primaryColor);
  const [accent, setAccent] = useState(draft.branding?.accentColor ?? defaults.accentColor);
  const [logo, setLogo] = useState<File | null>(null);
  const [preview, setPreview] = useState('');
  const [removeLogo, setRemoveLogo] = useState(false);
  const [departments, setDepartments] = useState<string[]>(draft.workforce?.departments ?? []);
  const [positions, setPositions] = useState<string[]>(draft.workforce?.positions ?? []);
  const [employmentTypes, setEmploymentTypes] = useState<string[]>(
    draft.workforce?.employmentTypes ?? ['Full-Time', 'Part-Time']
  );
  const [workingDays, setWorkingDays] = useState<number[]>(draft.workforce?.days ?? [1, 2, 3, 4, 5]);
  const initialGrace = draft.policies?.graceMinutes ?? 0;
  const isPresetGrace = gracePeriodPresets.includes(initialGrace as (typeof gracePeriodPresets)[number]);
  const [graceMinutes, setGraceMinutes] = useState<number>(initialGrace);
  const [customGrace, setCustomGrace] = useState<boolean>(!isPresetGrace);
  const [paidLeave, setPaidLeave] = useState<string[]>(
    draft.policies !== undefined ? draft.policies.paidLeave : ['Vacation Leave', 'Sick Leave']
  );
  const [unpaidLeave, setUnpaidLeave] = useState<string[]>(
    draft.policies !== undefined ? draft.policies.unpaidLeave : ['Leave Without Pay']
  );
  const industrySuggestion =
    (draft.profile?.industry && suggestions[draft.profile.industry]) || defaultWorkforceSuggestions;

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  function field(key: string, label: string, element: React.ReactNode) {
    return (
      <label className="grid content-start gap-1.5 text-sm font-medium text-slate-800">
        {label}
        {element}
        {state.fields?.[key]?.[0] && (
          <span className="text-xs font-medium text-red-700" role="alert">
            {state.fields[key][0]}
          </span>
        )}
      </label>
    );
  }

  const has = (service: WorkspaceService) => hasWorkspaceService(draft.services, service);
  const logoSrc = preview || (!removeLogo ? savedLogo : undefined);
  const progressPct = Math.round((step / stepTitles.length) * 100);
  const attendanceIncludedByDependency =
    selectedServices.includes('PAYROLL') || selectedServices.includes('LEAVE');

  return (
    <div className="grid lg:grid-cols-[280px_1fr]">
      {/* Left Sidebar Stepper */}
      <aside className="flex flex-col justify-between border-b border-slate-200 bg-[#FAF8F6] p-5 lg:border-b-0 lg:border-r lg:p-6">
        <div>
          <Link href="/" aria-label="WorkPulse home" className="inline-flex items-center">
            <Image src="/branding/workpulse-logo.png" alt="WorkPulse" width={144} height={28} unoptimized priority />
          </Link>
          <p className="mt-5 text-xs font-semibold uppercase tracking-wide text-slate-500">
            Set up your organization
          </p>
          <ol aria-label="Onboarding progress" className="mt-3 grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-1 lg:gap-1">
            {stepTitles.map((title, index) => {
              const num = index + 1;
              const isCurrent = step === num;
              const isDone = num < step;
              return (
                <li
                  key={title}
                  aria-current={isCurrent ? 'step' : undefined}
                  className={
                    'flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs transition-colors ' +
                    (isCurrent
                      ? 'bg-[#FDF2F2] font-semibold text-[#7A0000]'
                      : isDone
                        ? 'font-medium text-slate-700'
                        : 'text-slate-400')
                  }
                >
                  <span
                    className={
                      'flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ' +
                      (isCurrent
                        ? 'bg-[#7A0000] text-white'
                        : isDone
                          ? 'bg-[#7A0000] text-white'
                          : 'border border-slate-300 bg-white text-slate-500')
                    }
                  >
                    {isDone ? <Check className="h-3 w-3" aria-hidden="true" /> : num}
                  </span>
                  <span className="leading-snug">{title}</span>
                </li>
              );
            })}
          </ol>
        </div>

        <div className="mt-5 hidden space-y-2 border-t border-slate-200 pt-4 lg:block">
          <div className="flex items-center justify-between text-xs font-medium text-slate-600">
            <span>Step {step} of {stepTitles.length}</span>
            <span>{progressPct}%</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
            <div
              className="h-full rounded-full bg-[#7A0000] transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="p-5 sm:p-8">
        <div className="mb-6">
          <p className="text-xs font-semibold uppercase tracking-wide text-[#7A0000]">
            Step {step} of {stepTitles.length} · {name}
          </p>
          <h1 className="mt-1 text-2xl font-bold text-slate-950">{stepTitles[step - 1]}</h1>
        </div>

        <form
          action={action}
          onSubmit={event => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            startTransition(() => action(form));
          }}
          className="space-y-6"
        >
          <input type="hidden" name="step" value={step} />

          {/* Step 1: Organization Profile */}
          {step === 1 && (
            <div className="grid gap-4 sm:grid-cols-2">
              {field('name', 'Organization name', <input className={inputClass + ' bg-slate-50'} value={name} readOnly />)}
              {field(
                'size',
                'Organization size',
                <select className={inputClass} name="size" defaultValue={draft.profile?.size ?? ''} required>
                  <option value="" disabled>Select size</option>
                  {workforceSizes.map(size => (
                    <option key={size}>{size}</option>
                  ))}
                </select>
              )}
              {field(
                'industry',
                'Industry or organization type',
                <select
                  className={inputClass}
                  name="industry"
                  value={industry}
                  onChange={event => setIndustry(event.target.value)}
                  required
                >
                  <option value="" disabled>Select industry</option>
                  {industries.map(item => (
                    <option key={item}>{item}</option>
                  ))}
                </select>
              )}
              {industry === 'Other' &&
                field(
                  'industry',
                  'Your industry',
                  <input
                    className={inputClass}
                    name="customIndustry"
                    maxLength={80}
                    defaultValue={initialIndustry === 'Other' ? '' : initialIndustry}
                    required
                  />
                )}
              {field(
                'timeZone',
                'Time zone',
                <select className={inputClass} name="timeZone" defaultValue={draft.profile?.timeZone ?? 'Asia/Manila'}>
                  {timeZones.map(zone => (
                    <option key={zone}>{zone}</option>
                  ))}
                </select>
              )}
              <div className="sm:col-span-2">
                {field(
                  'address',
                  'Business address',
                  <textarea
                    className={inputClass}
                    rows={2}
                    name="address"
                    defaultValue={draft.profile?.address}
                    maxLength={500}
                    required
                  />
                )}
              </div>
              {field(
                'contactEmail',
                'Organization contact email',
                <input
                  className={inputClass}
                  name="contactEmail"
                  type="email"
                  defaultValue={draft.profile?.contactEmail ?? email}
                  required
                />
              )}
              {field(
                'phone',
                'Contact number',
                <input className={inputClass} name="phone" type="tel" defaultValue={draft.profile?.phone} required />
              )}
            </div>
          )}

          {/* Step 2: Service Availment */}
          {step === 2 && (
            <fieldset className="space-y-4">
              <legend className="text-sm text-slate-600">
                Choose the WorkPulse services your organization needs. You can request additional services later.
              </legend>
              <div className="grid gap-3 sm:grid-cols-2">
                {workspaceServices.map(service => {
                  const isHr = service === 'HR';
                  const isAutoAttendance = service === 'ATTENDANCE' && attendanceIncludedByDependency;
                  const checked = isHr || isAutoAttendance || selectedServices.includes(service);
                  const { desc, Icon } = serviceMeta[service];
                  return (
                    <label
                      key={service}
                      className={
                        'flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition-colors ' +
                        (checked
                          ? 'border-[#7A0000] bg-[#FDF2F2]'
                          : 'border-slate-200 bg-white hover:border-slate-300')
                      }
                    >
                      <span
                        className={
                          'mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ' +
                          (checked ? 'bg-[#7A0000] text-white' : 'bg-slate-100 text-slate-600')
                        }
                      >
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-sm font-semibold text-slate-950">{serviceLabels[service]}</span>
                          {isHr ? (
                            <input type="checkbox" checked disabled className="mt-0.5 h-4 w-4 accent-[#7A0000]" />
                          ) : (
                            <input
                              type="checkbox"
                              name="services"
                              value={service}
                              checked={checked}
                              onChange={event => {
                                const on = event.target.checked;
                                setSelectedServices(prev =>
                                  on ? [...new Set([...prev, service])] : prev.filter(s => s !== service)
                                );
                              }}
                              className="mt-0.5 h-4 w-4 accent-[#7A0000]"
                            />
                          )}
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-slate-600">
                          {desc}
                          {isHr ? ' (Included)' : isAutoAttendance ? ' (Included with Payroll/Leave)' : ''}
                        </p>
                      </div>
                    </label>
                  );
                })}
              </div>
              <div className="flex items-center gap-2.5 rounded-xl border border-[#F3D8D8] bg-[#FDF8F8] px-4 py-3 text-xs text-[#7A0000]">
                <Info className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Attendance Management is automatically included when Payroll or Leave is selected.</span>
              </div>
              {state.fields?.services?.[0] && (
                <p role="alert" className="text-xs font-medium text-red-700">
                  {state.fields.services[0]}
                </p>
              )}
            </fieldset>
          )}

          {/* Step 3: Workspace Personalization */}
          {step === 3 && (
            <div className="grid gap-6 lg:grid-cols-2">
              <div className="space-y-4">
                <div className="rounded-xl border border-dashed border-slate-300 bg-[#FAF8F6] p-4">
                  <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white text-slate-600 shadow-sm">
                      <Upload className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <label className="block text-sm font-medium text-slate-900">
                        Organization logo (optional)
                        <input
                          className="mt-1.5 block w-full text-xs text-slate-600 file:mr-3 file:rounded-md file:border file:border-slate-300 file:bg-white file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-slate-700 hover:file:bg-slate-50"
                          type="file"
                          name="logo"
                          accept="image/png,image/jpeg,image/webp"
                          onChange={event => {
                            const file = event.target.files?.[0];
                            setLogo(file ?? null);
                            setPreview(file ? URL.createObjectURL(file) : '');
                          }}
                        />
                      </label>
                    </div>
                  </div>
                  <p className="mt-2 text-xs text-slate-500">PNG, JPEG, or WebP up to 512 KB.</p>
                  {state.fields?.logo?.[0] && (
                    <p role="alert" className="mt-1 text-xs font-medium text-red-700">{state.fields.logo[0]}</p>
                  )}
                  {savedLogo && !logo && (
                    <label className="mt-2 inline-flex items-center gap-2 text-xs text-slate-700">
                      <input type="checkbox" name="removeLogo" checked={removeLogo} onChange={event => setRemoveLogo(event.target.checked)} />
                      Remove saved logo
                    </label>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <label className="grid gap-1.5 text-sm font-medium text-slate-800">
                    Primary color
                    <div className="flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5">
                      <input
                        className="h-7 w-8 cursor-pointer rounded border-0 bg-transparent p-0"
                        type="color"
                        name="primaryColor"
                        value={primary}
                        onChange={event => setPrimary(event.target.value)}
                      />
                      <span className="font-mono text-xs uppercase text-slate-700">{primary}</span>
                    </div>
                  </label>
                  <label className="grid gap-1.5 text-sm font-medium text-slate-800">
                    Accent color
                    <div className="flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5">
                      <input
                        className="h-7 w-8 cursor-pointer rounded border-0 bg-transparent p-0"
                        type="color"
                        name="accentColor"
                        value={accent}
                        onChange={event => setAccent(event.target.value)}
                      />
                      <span className="font-mono text-xs uppercase text-slate-700">{accent}</span>
                    </div>
                  </label>
                </div>
                <button
                  type="button"
                  className="text-xs font-semibold text-[#7A0000] hover:underline"
                  onClick={() => {
                    setPrimary(defaults.primaryColor);
                    setAccent(defaults.accentColor);
                  }}
                >
                  Restore standard colors
                </button>
              </div>

              {/* Workspace Live Preview */}
              <div className="self-start overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                <div className="border-b border-slate-200 bg-slate-50 px-3.5 py-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Workspace preview
                </div>
                <div className="grid grid-cols-[120px_1fr]">
                  <div className="space-y-3 p-3" style={{ background: primary, color: readableForeground(primary) }}>
                    <div className="flex items-center gap-2">
                      {logoSrc ? (
                        <>
                          {/* eslint-disable-next-line @next/next/no-img-element -- Local preview uses a blob or a verified draft image. */}
                          <img src={logoSrc} alt="" className="h-7 w-7 rounded bg-white object-contain" />
                        </>
                      ) : (
                        <span className="grid h-7 w-7 shrink-0 place-items-center rounded border border-current text-xs font-bold">
                          {name.slice(0, 1)}
                        </span>
                      )}
                      <span className="truncate text-xs font-semibold">{name}</span>
                    </div>
                    <div className="space-y-1 text-[11px] opacity-90">
                      <div className="rounded px-2 py-1 font-medium" style={{ background: accent, color: readableForeground(accent) }}>
                        Overview
                      </div>
                      <div className="px-2 py-1">Employees</div>
                      <div className="px-2 py-1">Attendance</div>
                      <div className="px-2 py-1">Payroll</div>
                    </div>
                  </div>
                  <div className="space-y-3 p-4">
                    <div>
                      <p className="text-xs font-semibold text-slate-900">Dashboard</p>
                      <p className="mt-0.5 break-all text-[11px] text-slate-500">{workspace}</p>
                    </div>
                    <div className="flex h-16 items-end gap-1.5 border-b border-slate-100 pb-1">
                      {[45, 70, 55, 88, 65].map((pct, i) => (
                        <div
                          key={pct}
                          className="flex-1 rounded-t"
                          style={{ height: `${pct}%`, background: i % 2 === 0 ? primary : accent }}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Step 4: Workforce Structure */}
          {step === 4 && (
            <div className="space-y-6">
              <p className="text-sm text-slate-600">
                Select the options that apply to your organization, or add your own custom entries.
              </p>

              <div className="space-y-6">
                <div>
                  <SelectableOptionList
                    name="departments"
                    label="Departments"
                    description="Choose existing departments or add custom ones."
                    placeholder="Add a custom department (e.g., Legal)"
                    suggestions={industrySuggestion.departments}
                    values={departments}
                    limit={120}
                    onChange={setDepartments}
                  />
                  {state.fields?.departments?.[0] && (
                    <p role="alert" className="mt-1.5 text-xs font-medium text-red-700">{state.fields.departments[0]}</p>
                  )}
                </div>

                <div className="border-t border-slate-200 pt-5">
                  <SelectableOptionList
                    name="positions"
                    label="Job positions"
                    description="Select common roles or add organization-specific titles."
                    placeholder="Add a custom job position (e.g., Guidance Counselor)"
                    suggestions={industrySuggestion.positions}
                    values={positions}
                    limit={160}
                    onChange={setPositions}
                  />
                  {state.fields?.positions?.[0] && (
                    <p role="alert" className="mt-1.5 text-xs font-medium text-red-700">{state.fields.positions[0]}</p>
                  )}
                </div>

                <div className="border-t border-slate-200 pt-5">
                  <SelectableOptionList
                    name="employmentTypes"
                    label="Employment types"
                    description="Select the employment classifications used in your organization."
                    placeholder="Add a custom employment type (e.g., Seasonal)"
                    suggestions={defaultWorkforceSuggestions.employmentTypes}
                    values={employmentTypes}
                    limit={100}
                    onChange={setEmploymentTypes}
                  />
                  {state.fields?.employmentTypes?.[0] && (
                    <p role="alert" className="mt-1.5 text-xs font-medium text-red-700">{state.fields.employmentTypes[0]}</p>
                  )}
                </div>
              </div>

              {draft.profile?.industry && (
                <p className="text-xs text-slate-500">
                  Suggestions adapt to <span className="font-medium text-slate-700">{draft.profile.industry}</span>. You can customize every selection at any time.
                </p>
              )}

              {has('ATTENDANCE') && (
                <div className="space-y-4 border-t border-slate-200 pt-5">
                  <h2 className="text-sm font-semibold text-slate-900">Working schedule</h2>
                  <fieldset className="space-y-2">
                    <legend className="text-xs font-medium text-slate-600">Working days</legend>
                    <div className="flex flex-wrap gap-2">
                      {weekdays.map((day, index) => {
                        const dayNum = index + 1;
                        const active = workingDays.includes(dayNum);
                        return (
                          <label
                            key={day}
                            className={
                              'cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ' +
                              (active
                                ? 'border-[#7A0000] bg-[#7A0000] text-white'
                                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50')
                            }
                          >
                            <input
                              type="checkbox"
                              name="days"
                              value={dayNum}
                              checked={active}
                              onChange={event => {
                                const on = event.target.checked;
                                setWorkingDays(prev => (on ? [...prev, dayNum] : prev.filter(d => d !== dayNum)));
                              }}
                              className="sr-only"
                            />
                            {day.slice(0, 3)}
                          </label>
                        );
                      })}
                    </div>
                    {state.fields?.days?.[0] && (
                      <p role="alert" className="text-xs font-medium text-red-700">{state.fields.days[0]}</p>
                    )}
                  </fieldset>

                  <div className="grid gap-4 sm:grid-cols-3">
                    {field('start', 'Start time', <input type="time" name="start" className={inputClass} defaultValue={draft.workforce?.start ?? '08:00'} required />)}
                    {field('end', 'End time', <input type="time" name="end" className={inputClass} defaultValue={draft.workforce?.end ?? '17:00'} required />)}
                    {field('breakStart', 'Meal break (1-hr unpaid)', <input type="time" name="breakStart" className={inputClass} defaultValue={draft.workforce?.breakStart ?? '12:00'} />)}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Step 5: Service Configuration */}
          {step === 5 && (
            <div className="space-y-6">
              {!['ATTENDANCE', 'PAYROLL', 'LEAVE', 'RECRUITMENT'].some(service =>
                draft.services?.includes(service as WorkspaceService)
              ) ? (
                <p className="text-sm text-slate-600">Your selected services need no additional settings.</p>
              ) : (
                <p className="text-sm text-slate-600">Set up operational policies for the services your organization selected.</p>
              )}

              {has('ATTENDANCE') && (
                <section className="space-y-3 border-t border-slate-200 pt-5 first:border-t-0 first:pt-0">
                  <div className="flex items-center gap-2">
                    <Clock className="h-4 w-4 text-[#7A0000]" aria-hidden="true" />
                    <h2 className="text-sm font-semibold text-slate-950">Attendance policy</h2>
                  </div>

                  <fieldset className="space-y-2.5">
                    <legend className="text-sm font-medium text-slate-900">Late arrival grace period</legend>
                    <p className="text-xs text-slate-500">
                      How many minutes after the scheduled start time can employees arrive before being marked late?
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {gracePeriodPresets.map(preset => {
                        const active = !customGrace && graceMinutes === preset;
                        return (
                          <button
                            key={preset}
                            type="button"
                            aria-pressed={active}
                            onClick={() => {
                              setCustomGrace(false);
                              setGraceMinutes(preset);
                            }}
                            className={
                              'rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ' +
                              (active
                                ? 'border-[#7A0000] bg-[#7A0000] text-white'
                                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50')
                            }
                          >
                            {preset} min
                          </button>
                        );
                      })}
                      <button
                        type="button"
                        aria-pressed={customGrace}
                        onClick={() => setCustomGrace(true)}
                        className={
                          'rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ' +
                          (customGrace
                            ? 'border-[#7A0000] bg-[#7A0000] text-white'
                            : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50')
                        }
                      >
                        Custom
                      </button>
                    </div>

                    {customGrace ? (
                      <div className="max-w-xs space-y-1">
                        <input
                          type="number"
                          name="graceMinutes"
                          min={0}
                          max={60}
                          value={graceMinutes}
                          onChange={event => {
                            const next = Number(event.target.value);
                            setGraceMinutes(Number.isFinite(next) ? Math.min(60, Math.max(0, Math.trunc(next))) : 0);
                          }}
                          className={inputClass}
                          aria-label="Custom late arrival grace period in minutes"
                          required
                        />
                        <p className="text-xs text-slate-500">Enter 0 to 60 minutes.</p>
                      </div>
                    ) : (
                      <input type="hidden" name="graceMinutes" value={graceMinutes} />
                    )}

                    {state.fields?.graceMinutes?.[0] && (
                      <p role="alert" className="text-xs font-medium text-red-700">{state.fields.graceMinutes[0]}</p>
                    )}
                  </fieldset>
                </section>
              )}

              {has('PAYROLL') && (
                <section className="space-y-4 border-t border-slate-200 pt-5">
                  <div className="flex items-center gap-2">
                    <Wallet className="h-4 w-4 text-[#7A0000]" aria-hidden="true" />
                    <h2 className="text-sm font-semibold text-slate-950">Payroll configuration</h2>
                  </div>

                  <div className="grid gap-5 sm:grid-cols-2">
                    <PayrollCalendarFields
                      calendar={draft.policies?.payrollCalendar}
                      basis={draft.policies?.compensationBasis}
                      className={inputClass}
                    />
                    {field(
                      'dailyPayBasis',
                      'Daily payroll basis',
                      <select className={inputClass} name="dailyPayBasis" defaultValue={draft.policies?.dailyPayBasis ?? 'SCHEDULED_PAYABLE_DAYS'}>
                        {Object.entries(dailyPayBases).map(([value, label]) => (
                          <option key={value} value={value}>{label}</option>
                        ))}
                      </select>
                    )}
                    {field(
                      'overtimeRate',
                      'Overtime rate per hour (PHP)',
                      <input className={inputClass} type="number" step=".01" min={0} name="overtimeRate" placeholder="e.g., 150.00" defaultValue={draft.policies?.overtimeRate ?? 0} />
                    )}
                    {field(
                      'lateRate',
                      'Late deduction per minute (PHP)',
                      <input className={inputClass} type="number" step=".01" min={0} name="lateRate" placeholder="e.g., 5.00" defaultValue={draft.policies?.lateRate ?? 0} />
                    )}
                    {field(
                      'undertimeRate',
                      'Undertime deduction per minute (PHP)',
                      <input className={inputClass} type="number" step=".01" min={0} name="undertimeRate" placeholder="e.g., 5.00" defaultValue={draft.policies?.undertimeRate ?? 0} />
                    )}
                    <label className="inline-flex items-center gap-2 text-sm text-slate-800 sm:col-span-2">
                      <input type="checkbox" name="deductAbsences" defaultChecked={draft.policies?.deductAbsences} className="h-4 w-4 accent-[#7A0000]" />
                      Deduct a day of basic pay for each unexcused absence
                    </label>
                  </div>
                </section>
              )}

              {has('LEAVE') && (
                <section className="space-y-5 border-t border-slate-200 pt-5">
                  <div className="flex items-center gap-2">
                    <CalendarCheck className="h-4 w-4 text-[#7A0000]" aria-hidden="true" />
                    <h2 className="text-sm font-semibold text-slate-950">Leave management</h2>
                  </div>

                  <div>
                    <SelectableOptionList
                      name="paidLeave"
                      label="Paid leave types"
                      description="Select applicable paid leave benefits or add custom paid leave types."
                      placeholder="Add custom paid leave (e.g., Study Leave)"
                      suggestions={commonPaidLeaveTypes}
                      values={paidLeave}
                      limit={100}
                      onChange={setPaidLeave}
                      variant="checklist"
                      blockedValues={unpaidLeave}
                    />
                    {state.fields?.paidLeave?.[0] && (
                      <p role="alert" className="mt-1.5 text-xs font-medium text-red-700">{state.fields.paidLeave[0]}</p>
                    )}
                  </div>

                  <div>
                    <SelectableOptionList
                      name="unpaidLeave"
                      label="Unpaid leave types"
                      description="Select unpaid leave categories or add custom unpaid leave types."
                      placeholder="Add custom unpaid leave (e.g., Sabbatical Leave)"
                      suggestions={commonUnpaidLeaveTypes}
                      values={unpaidLeave}
                      limit={100}
                      onChange={setUnpaidLeave}
                      variant="checklist"
                      blockedValues={paidLeave}
                    />
                    {state.fields?.unpaidLeave?.[0] && (
                      <p role="alert" className="mt-1.5 text-xs font-medium text-red-700">{state.fields.unpaidLeave[0]}</p>
                    )}
                  </div>

                  <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-[#FAF8F6] px-3.5 py-2.5 text-xs text-slate-600">
                    <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#7A0000]" aria-hidden="true" />
                    <span>Statutory leave benefits and eligibility remain governed by applicable labor laws and organizational policies.</span>
                  </div>
                </section>
              )}

              {has('RECRUITMENT') && (
                <section className="space-y-3 border-t border-slate-200 pt-5">
                  <div className="flex items-center gap-2">
                    <Briefcase className="h-4 w-4 text-[#7A0000]" aria-hidden="true" />
                    <h2 className="text-sm font-semibold text-slate-950">Recruitment settings</h2>
                  </div>
                  <p className="text-xs text-slate-500">
                    Configure your public careers portal and default applicant document requirements.
                  </p>
                  <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-900">
                    <input name="careersEnabled" type="checkbox" defaultChecked={draft.policies?.careersEnabled ?? false} className="h-4 w-4 accent-[#7A0000]" />
                    Enable the public career portal
                  </label>
                  <fieldset className="space-y-2">
                    <legend className="text-xs font-medium text-slate-600">Required recruitment documents</legend>
                    <div className="flex flex-wrap gap-4">
                      {Object.entries(recruitmentDocuments).map(([type, label]) => (
                        <label key={type} className="inline-flex items-center gap-2 text-sm text-slate-800">
                          <input
                            type="checkbox"
                            name="requiredRecruitmentDocuments"
                            value={type}
                            defaultChecked={draft.policies?.requiredRecruitmentDocuments?.some(saved => saved === type) ?? type === 'RESUME_APPLICATION_LETTER'}
                            className="h-4 w-4 accent-[#7A0000]"
                          />
                          {label}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                </section>
              )}
            </div>
          )}

          {/* Step 6: Review and Submit */}
          {step === 6 && (
            <div className="space-y-4">
              <ApplicationSummary data={draft as Configuration} organization={name} email={email} workspace={workspace} />
              <div className="flex items-start gap-2.5 rounded-xl border border-[#F3D8D8] bg-[#FDF8F8] p-4 text-xs text-slate-700">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#7A0000]" aria-hidden="true" />
                <div className="space-y-1">
                  <p className="font-semibold text-slate-900">Application terms and review notice</p>
                  <p>
                    After submission, your application will be reviewed by a Platform Administrator. You will receive an email once your workspace is approved. Keep employee and applicant records out of this form.
                  </p>
                </div>
              </div>
              <label className="inline-flex items-start gap-2.5 text-sm text-slate-800">
                <input type="checkbox" name="consent" required className="mt-0.5 h-4 w-4 accent-[#7A0000]" />
                <span>I am authorized to apply on behalf of this organization and acknowledge the application terms and privacy notice.</span>
              </label>
            </div>
          )}

          {state.error && (
            <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">
              {state.error}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-5">
            {step > 1 ? (
              <Link
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                href={'/register/onboarding?step=' + (step - 1)}
              >
                Back
              </Link>
            ) : (
              <Link className="text-sm font-medium text-slate-600 hover:underline" href="/register/verify">
                Email verification
              </Link>
            )}
            <button
              type="submit"
              disabled={pending}
              className="rounded-lg bg-[#7A0000] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#5e0000] disabled:opacity-60"
            >
              {pending ? 'Saving…' : step === 6 ? 'Submit for Approval' : 'Continue'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
