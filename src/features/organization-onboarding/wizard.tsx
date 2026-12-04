'use client';

import { hasWorkspaceService, serviceLabels, workspaceServices } from '@/lib/tenant/services';
import Link from 'next/link';
import { ItemList } from './item-list';
import { startTransition, useActionState, useEffect, useState } from 'react';
import { saveWorkspaceStep } from './actions';
import { ApplicationSummary } from './summary';
import { dailyPayBases, defaults, industries, payFrequencies, recruitmentDocuments, stepTitles, suggestions, timeZones, weekdays, workforceSizes, type Configuration } from './schema';
import { readableForeground } from '@/features/organization-branding/schema';

const inputClass = 'w-full rounded-lg border border-slate-300 bg-white p-2.5 text-sm text-slate-950';

export function WorkspaceWizard({ step, draft, name, email, workspace, savedLogo }: {
  step: number; draft: Partial<Configuration>; name: string; email: string; workspace: string; savedLogo?: string;
}) {
  const [state, action, pending] = useActionState(saveWorkspaceStep, {});
  const initialIndustry = draft.profile?.industry ?? '';
  const [industry, setIndustry] = useState(industries.includes(initialIndustry) ? initialIndustry : initialIndustry ? 'Other' : '');
  const [primary, setPrimary] = useState(draft.branding?.primaryColor ?? defaults.primaryColor);
  const [accent, setAccent] = useState(draft.branding?.accentColor ?? defaults.accentColor);
  const [logo, setLogo] = useState<File | null>(null);
  const [preview, setPreview] = useState('');
  const [removeLogo, setRemoveLogo] = useState(false);
  const [departments, setDepartments] = useState(draft.workforce?.departments.join('\n') ?? '');
  const [positions, setPositions] = useState(draft.workforce?.positions.join('\n') ?? '');
  const [frequency, setFrequency] = useState(draft.policies?.payFrequency ?? 'SEMI_MONTHLY');
  const [employmentTypes, setEmploymentTypes] = useState(draft.workforce?.employmentTypes ?? []);
  const suggestion = draft.profile && suggestions[draft.profile.industry];

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  function field(key: string, label: string, element: React.ReactNode) {
    return <label className="grid content-start gap-1.5 text-sm font-medium">{label}{element}
      {state.fields?.[key]?.[0] && <span className="text-sm text-red-800" role="alert">{state.fields[key][0]}</span>}
    </label>;
  }
  const has = (service: keyof typeof serviceLabels) => hasWorkspaceService(draft.services, service);
  const logoSrc = preview || (!removeLogo ? savedLogo : undefined);

  return <>
    <ol aria-label="Onboarding progress" className="mb-6 grid grid-cols-6 gap-2">
      {stepTitles.map((title, index) => <li key={title} aria-current={step === index + 1 ? 'step' : undefined}
        className={'border-t-4 pt-2 text-xs font-medium ' + (index + 1 <= step ? 'border-[#7a0000] text-[#7a0000]' : 'border-slate-200 text-slate-500')}>
        <span className="sm:hidden">{index + 1}</span><span className="hidden sm:inline">{title}</span>
      </li>)}
    </ol>
    <h1 className="text-2xl font-semibold sm:text-3xl">{stepTitles[step - 1]}</h1>
    <p className="mb-6 mt-2 text-sm text-slate-600">Step {step} of 6 · {name}</p>
    <form action={action} onSubmit={event => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      startTransition(() => action(form));
    }} className="space-y-6">
      <input type="hidden" name="step" value={step} />
      {step === 1 && <div className="grid gap-4 sm:grid-cols-2">
        {field('name', 'Organization name', <input className={inputClass} value={name} readOnly />)}
        {field('size', 'Organization size', <select className={inputClass} name="size" defaultValue={draft.profile?.size ?? ''} required>
          <option value="" disabled>Select size</option>{workforceSizes.map(size => <option key={size}>{size}</option>)}
        </select>)}
        {field('industry', 'Industry or organization type', <select className={inputClass} name="industry" value={industry} onChange={event => setIndustry(event.target.value)} required>
          <option value="" disabled>Select industry</option>{industries.map(item => <option key={item}>{item}</option>)}
        </select>)}
        {industry === 'Other' && field('industry', 'Your industry', <input className={inputClass} name="customIndustry" maxLength={80} defaultValue={initialIndustry === 'Other' ? '' : initialIndustry} required />)}
        {field('timeZone', 'Time zone', <select className={inputClass} name="timeZone" defaultValue={draft.profile?.timeZone ?? 'Asia/Manila'}>
          {timeZones.map(zone => <option key={zone}>{zone}</option>)}
        </select>)}
        <div className="sm:col-span-2">{field('address', 'Business address', <textarea className={inputClass} rows={2} name="address" defaultValue={draft.profile?.address} maxLength={500} required />)}</div>
        {field('contactEmail', 'Organization contact email', <input className={inputClass} name="contactEmail" type="email" defaultValue={draft.profile?.contactEmail ?? email} required />)}
        {field('phone', 'Contact number', <input className={inputClass} name="phone" type="tel" defaultValue={draft.profile?.phone} required />)}
      </div>}
      {step === 2 && <fieldset className="grid gap-3">
        <legend className="mb-2 text-sm">Choose the services your organization needs.</legend>
        <label className="text-sm"><input type="checkbox" checked disabled /> Human Resource Management (included)</label>
        {workspaceServices.filter(service => service !== 'HR').map(service => <label key={service} className="text-sm">
          <input type="checkbox" name="services" value={service} defaultChecked={draft.services?.includes(service)} /> {serviceLabels[service]}
        </label>)}
        <p className="text-sm">Payroll and Leave include Attendance for work schedules.</p>
        {state.fields?.services?.[0] && <p role="alert">{state.fields.services[0]}</p>}
      </fieldset>}
      {step === 3 && <div className="grid gap-5 sm:grid-cols-2">
        <div className="grid content-start gap-4">
          {field('logo', 'Organization logo (optional)', <input className={inputClass} type="file" name="logo" accept="image/png,image/jpeg,image/webp" onChange={event => {
            const file = event.target.files?.[0];
            setLogo(file ?? null);
            setPreview(file ? URL.createObjectURL(file) : '');
          }} />)}
          {savedLogo && !logo && <label className="text-sm"><input type="checkbox" name="removeLogo" checked={removeLogo} onChange={event => setRemoveLogo(event.target.checked)} /> Remove saved logo</label>}
          <p className="text-xs text-slate-600">PNG, JPEG or WebP, up to 512 KB. Custom logos and colors require Pro.</p>
          {field('primaryColor', 'Primary color', <input className="h-10 w-full" type="color" name="primaryColor" value={primary} onChange={event => setPrimary(event.target.value)} />)}
          {field('accentColor', 'Accent color', <input className="h-10 w-full" type="color" name="accentColor" value={accent} onChange={event => setAccent(event.target.value)} />)}
          <button type="button" className="justify-self-start text-sm underline" onClick={() => { setPrimary(defaults.primaryColor); setAccent(defaults.accentColor); }}>Restore standard colors</button>
        </div>
        <div className="self-start overflow-hidden rounded-xl border border-slate-200">
          <div className="flex items-center gap-3 p-4" style={{ background: primary, color: readableForeground(primary) }}>
            {/* eslint-disable-next-line @next/next/no-img-element -- Local preview uses a blob or a verified draft image. */}
            {logoSrc ? <img src={logoSrc} alt="" className="h-10 w-10 rounded bg-white object-contain" /> : <span aria-hidden="true" className="grid h-10 w-10 place-items-center rounded border border-current">{name.slice(0, 1)}</span>}
            <span className="font-semibold">{name}</span>
          </div>
          <div className="grid gap-2 p-4">
            <span className="w-fit rounded-md px-2 py-1 text-xs" style={{ background: accent, color: readableForeground(accent) }}>HR workspace preview</span>
            <span className="text-xs text-slate-600">Workspace address</span><span className="break-all text-sm">{workspace}</span>
          </div>
        </div>
      </div>}
      {step === 4 && <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2 flex flex-wrap items-center gap-3">
          <p className="text-sm text-slate-600">Enter one item per line. You can edit these defaults later.</p>
          {suggestion && <button type="button" className="text-sm font-medium underline" onClick={() => {
            setDepartments(current => current || suggestion.departments);
            setPositions(current => current || suggestion.positions);
          }}>Use industry suggestions</button>}
        </div>
        <div><ItemList name="departments" label="Departments" values={departments ? departments.split('\n') : []} limit={120} onChange={items => setDepartments(items.join('\n'))} />{state.fields?.departments?.[0] && <p role="alert">{state.fields.departments[0]}</p>}</div>
        <div><ItemList name="positions" label="Job positions" values={positions ? positions.split('\n') : []} limit={160} onChange={items => setPositions(items.join('\n'))} />{state.fields?.positions?.[0] && <p role="alert">{state.fields.positions[0]}</p>}</div>
        <div><ItemList name="employmentTypes" label="Employment types" values={employmentTypes} limit={100} onChange={setEmploymentTypes} />{state.fields?.employmentTypes?.[0] && <p role="alert">{state.fields.employmentTypes[0]}</p>}</div>
        {has('ATTENDANCE') && <><fieldset className="sm:col-span-2 flex flex-wrap gap-3"><legend className="mb-2 text-sm font-medium">Working days</legend>
          {weekdays.map((day, index) => <label className="text-sm" key={day}><input type="checkbox" name="days" value={index + 1} defaultChecked={draft.workforce?.days.includes(index + 1) ?? index < 5} /> {day}</label>)}
          {state.fields?.days?.[0] && <p role="alert" className="w-full text-sm text-red-800">{state.fields.days[0]}</p>}
        </fieldset>
        {field('start', 'Start time', <input type="time" name="start" className={inputClass} defaultValue={draft.workforce?.start ?? '08:00'} required />)}
        {field('end', 'End time', <input type="time" name="end" className={inputClass} defaultValue={draft.workforce?.end ?? '17:00'} required />)}
        {field('breakStart', 'Start of one-hour unpaid meal break', <input type="time" name="breakStart" className={inputClass} defaultValue={draft.workforce?.breakStart ?? '12:00'} />)}</>}
      </div>}
      {step === 5 && <div className="grid gap-4 sm:grid-cols-2">
        {!['ATTENDANCE', 'PAYROLL', 'LEAVE', 'RECRUITMENT'].some(service => draft.services?.includes(service as keyof typeof serviceLabels)) && <p className="text-sm">Your selected services need no additional settings.</p>}
        <p className="sm:col-span-2 text-sm text-slate-600">Staff clock in and out on working days. Detailed payroll and statutory setup, RFID enrollment, and Gmail connection are available in the HR dashboard.</p>
        {has('ATTENDANCE') && field('graceMinutes', 'Late arrival grace period (minutes)', <input type="number" className={inputClass} name="graceMinutes" min={0} max={60} defaultValue={draft.policies?.graceMinutes ?? 0} required />)}
        {has('PAYROLL') && <>{field('payFrequency', 'Default payroll frequency', <select className={inputClass} name="payFrequency" value={frequency} onChange={event => setFrequency(event.target.value as typeof frequency)}>
          {Object.entries(payFrequencies).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>)}
        {field('dailyPayBasis', 'Daily payroll basis', <select className={inputClass} name="dailyPayBasis" defaultValue={draft.policies?.dailyPayBasis ?? 'SCHEDULED_PAYABLE_DAYS'}>
          {Object.entries(dailyPayBases).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>)}
        {field('payLagDays', frequency === 'SEMI_MONTHLY' ? 'Calendar days from first cutoff to payday' : 'Calendar days from cutoff to payday', <input className={inputClass} type="number" name="payLagDays" min={0} max={31} defaultValue={draft.policies?.payLagDays ?? 0} required />)}
        {frequency === 'SEMI_MONTHLY' && field('secondPayLagDays', 'Calendar days from month-end to second payday', <input className={inputClass} type="number" name="secondPayLagDays" min={0} max={31} defaultValue={draft.policies?.secondPayLagDays ?? draft.policies?.payLagDays ?? 0} required />)}
        {frequency === 'SEMI_MONTHLY' && field('cutoffDay', 'First cutoff day for semi-monthly payroll', <input className={inputClass} type="number" name="cutoffDay" min={1} max={27} defaultValue={draft.policies?.cutoffDay ?? 15} required />)}
        {(frequency === 'WEEKLY' || frequency === 'BIWEEKLY') && <p className="text-sm">The calendar can be saved for this frequency. Verified statutory generation currently supports monthly and semi-monthly runs.</p>}
        {(frequency === 'WEEKLY' || frequency === 'BIWEEKLY') && field('payrollAnchor', 'First coverage start for weekly or biweekly payroll', <input className={inputClass} type="date" name="payrollAnchor" defaultValue={draft.policies?.payrollAnchor} required />)}
        {field('lateRate', 'Late deduction per minute (PHP)', <input className={inputClass} type="number" step=".01" min={0} name="lateRate" defaultValue={draft.policies?.lateRate ?? 0} />)}
        {field('undertimeRate', 'Undertime deduction per minute (PHP)', <input className={inputClass} type="number" step=".01" min={0} name="undertimeRate" defaultValue={draft.policies?.undertimeRate ?? 0} />)}
        {field('overtimeRate', 'Approved standard overtime rate per hour (PHP)', <input className={inputClass} type="number" step=".01" min={0} name="overtimeRate" defaultValue={draft.policies?.overtimeRate ?? 0} />)}
        <label className="text-sm"><input type="checkbox" name="deductAbsences" defaultChecked={draft.policies?.deductAbsences} /> Deduct a day of basic pay for each absence</label>
        </>}
        {has('LEAVE') && <>{field('paidLeave', 'Paid leave types (one per line)', <textarea className={inputClass} name="paidLeave" rows={3} defaultValue={draft.policies?.paidLeave.join('\n')} />)}
        {field('unpaidLeave', 'Unpaid leave types (one per line)', <textarea className={inputClass} name="unpaidLeave" rows={3} defaultValue={draft.policies?.unpaidLeave.join('\n')} />)}</>}
        <p className="sm:col-span-2 text-xs text-slate-600">Leave types count scheduled work days. Set statutory eligibility, grants, and verification rules in Leave settings before use.</p>
         {has('RECRUITMENT') && <label className="sm:col-span-2 text-sm"><input name="careersEnabled" type="checkbox" defaultChecked={draft.policies?.careersEnabled ?? false} /> Enable the public career portal</label>}
        {has('RECRUITMENT') && <fieldset className="space-y-2 sm:col-span-2"><legend>Required recruitment documents</legend>
          {Object.entries(recruitmentDocuments).map(([type, label]) => <label key={type} className="block text-sm">
            <input type="checkbox" name="requiredRecruitmentDocuments" value={type} defaultChecked={draft.policies?.requiredRecruitmentDocuments?.some(saved => saved === type) ?? type === 'RESUME_APPLICATION_LETTER'} /> {label}
          </label>)}
        </fieldset>}

      </div>}
      {step === 6 && <div className="grid gap-4">
        <ApplicationSummary data={draft as Configuration} organization={name} email={email} workspace={workspace} />
        <details className="rounded-xl border p-4 text-sm" open>
          <summary className="cursor-pointer font-semibold">Application terms and privacy notice</summary>
          <p className="mt-2">Submit only if you are authorized to represent this organization. The selected plan is a request. Platform approval sets the term and does not charge you or create automatic renewal.</p>
          <p className="mt-2">WorkPulse uses the submitted contact details and workspace configuration to review your application, provision your tenant, and send account and decision emails. Platform administrators can review the application. Keep employee and applicant records out of this form.</p>
        </details>
        <label className="text-sm"><input type="checkbox" name="consent" required /> I am authorized to apply and acknowledge the application terms and privacy notice.</label>
      </div>}
      {state.error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{state.error}</p>}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
        {step > 1 ? <Link className="text-sm font-medium underline" href={'/register/onboarding?step=' + (step - 1)}>Back</Link>
          : <Link className="text-sm font-medium underline" href="/register/verify">Email verification</Link>}
        <button type="submit" disabled={pending} className="rounded-lg bg-[#7a0000] px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60">
          {pending ? 'Saving…' : step === 6 ? 'Submit application' : 'Continue'}
        </button>
      </div>
    </form>
  </>;
}
