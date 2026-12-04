'use client';

import { fixedPaydayForCoverage, type FixedPayrollCalendar } from '@/features/payroll/calendar-rules';
import { useActionState, useRef, useState, type FormEvent } from 'react';
import type { PayrollStatutorySetupRow } from '@/features/payroll/setup-queries';
import { ConfirmationDialog } from '@/components/ui/ConfirmationDialog';
import { createCompensationAction, createPayrollPeriodAction, createPayrollPolicyAction, finalizePayrollAction, generatePayrollAction, movePayrollToReviewAction, type PayrollActionState } from '@/features/payroll/actions';

const initialState: PayrollActionState = {};

export function usePayrollFormConfirmation() {
  const formRef = useRef<HTMLFormElement | null>(null);
  const confirmedRef = useRef(false);
  const [isOpen, setIsOpen] = useState(false);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    if (confirmedRef.current) {
      confirmedRef.current = false;
      return;
    }
    event.preventDefault();
    setIsOpen(true);
  };

  const confirm = () => {
    const form = formRef.current;
    if (!form) return;

    // requestSubmit() dispatches the submit event synchronously when native
    // validation passes. Always clear the bypass flag afterward: if browser
    // validation blocks submission, no submit event runs to clear it.
    confirmedRef.current = true;
    try {
      form.requestSubmit();
    } finally {
      confirmedRef.current = false;
      setIsOpen(false);
    }
  };

  return {
    formRef,
    isOpen,
    handleSubmit,
    confirm,
    close: () => setIsOpen(false),
  };
}

export function StatusMessage({ state }: { state: PayrollActionState }) {
  if (!state.error && !state.success) return null;
  return <p role={state.error ? 'alert' : 'status'} className={`rounded-xl px-3 py-2 text-xs ${state.error ? 'bg-red-50 text-red-800' : 'bg-emerald-50 text-emerald-800'}`}>{state.error ?? state.success}</p>;
}

export function CompensationForm({ employees, profiles = [], defaultBasis = 'MONTHLY', frequency }: { defaultBasis?: 'MONTHLY' | 'DAILY' | 'HOURLY'; frequency?: string; profiles?: PayrollStatutorySetupRow[]; employees: Array<{ id: string; employeeNumber: string; firstName: string; lastName: string }> }) {
  const [state, action, pending] = useActionState(createCompensationAction, initialState);
  const [employeeId, setEmployeeId] = useState('');
  const [payType, setPayType] = useState<string>(defaultBasis);
  const profile = profiles.find(row => row.id === employeeId);
  const verified = profile?.input ?? profile?.reusable?.payload;
  return <form action={action} className="mt-5 grid gap-3 rounded-2xl bg-slate-50 p-4 md:grid-cols-2 xl:grid-cols-3">
    <div className="md:col-span-2 xl:col-span-3"><StatusMessage state={state} /></div>
    <label className="grid gap-1 text-xs font-semibold">Employee<select name="employeeId" value={employeeId} onChange={event => setEmployeeId(event.target.value)} required className="rounded-xl border bg-white px-3 py-2.5 font-normal"><option value="">Select an employee</option>{employees.map(employee => <option key={employee.id} value={employee.id}>{employee.employeeNumber} — {employee.firstName} {employee.lastName}</option>)}</select></label>
    <label className="grid gap-1 text-xs font-semibold">Compensation type<select name="compensationType" value={payType} onChange={event => setPayType(event.target.value)} className="rounded-xl border bg-white px-3 py-2.5 font-normal"><option value="MONTHLY">Monthly</option><option value="DAILY">Daily</option><option value="HOURLY">Hourly</option></select></label>
    <label className="grid gap-1 text-xs font-semibold">{payType === 'MONTHLY' ? 'Full monthly salary (PHP, before deductions)' : payType === 'HOURLY' ? 'Hourly rate (PHP)' : 'Daily rate (PHP)'}<input name="baseRate" type="number" min="0.01" step="0.01" required className="rounded-xl border bg-white px-3 py-2.5 font-normal" /></label>
    <label className="grid gap-1 text-xs font-semibold">Pay frequency{frequency ? <><input type="hidden" name="payFrequency" value={frequency} /><span>{frequency === 'SEMI_MONTHLY' ? 'Twice a month' : frequency.toLowerCase()}</span></> : <select name="payFrequency" className="rounded-xl border bg-white px-3 py-2.5 font-normal"><option value="MONTHLY">Monthly</option><option value="SEMI_MONTHLY">Semi-monthly</option><option value="BIWEEKLY">Biweekly</option><option value="WEEKLY">Weekly</option><option value="ANNUAL">Annual</option></select>}</label>
    <input type="hidden" name="currency" value="PHP" />
    <label className="grid gap-1 text-xs font-semibold">Effective date<input name="effectiveFrom" type="date" required className="rounded-xl border bg-white px-3 py-2.5 font-normal" /></label>
    <div className="space-y-2 rounded-xl border bg-white p-3 text-xs md:col-span-2 xl:col-span-3">
      <p className="font-bold">Government coverage &amp; employee tax classification</p>
      {verified ? <p>SSS: {verified.coverage.SSS.status.toLowerCase()}; PhilHealth: {verified.coverage.PHILHEALTH.status.toLowerCase()}; Pag-IBIG: {verified.coverage.PAGIBIG.status.toLowerCase()}. Verified resident, private rank-and-file, single employer, not minimum-wage exempt. A salary change requires a new agency basis review.</p> : <p>Coverage and tax classification have not been verified for this employee in the selected period. Review SSS, PhilHealth, Pag-IBIG and BIR in Advanced Payroll Setup before running payroll. No exemption or zero history is assumed.</p>}
      <p>The full monthly salary is reused across periods; semi-monthly pay is calculated by WorkPulse. Daily and hourly pay use attendance. Review the monthly statutory bases separately.</p>
      <a href="#advanced-payroll" className="font-semibold underline">Review coverage, classification and evidence</a>
    </div>
    <button disabled={pending || employees.length === 0} className="self-end rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white disabled:opacity-50">{pending ? 'Saving…' : 'Save compensation profile'}</button>
  </form>;
}

export function PayrollPeriodForm({ calendar }: { calendar?: FixedPayrollCalendar }) {
  const [state, action, pending] = useActionState(createPayrollPeriodAction, initialState);
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const payment = calendar && start && end ? fixedPaydayForCoverage(calendar, new Date(start), new Date(end)).toISOString().slice(0, 10) : null;
  return <form action={action} className="mt-5 grid gap-3 rounded-2xl bg-slate-50 p-4 md:grid-cols-2 xl:grid-cols-4">
    <div className="md:col-span-2 xl:col-span-4"><StatusMessage state={state} /></div>
    <label className="grid gap-1 text-xs font-semibold">Period name<input name="name" required maxLength={120} placeholder="September 2026" className="rounded-xl border bg-white px-3 py-2.5 font-normal" /></label>
    <label className="grid gap-1 text-xs font-semibold">Coverage start<input name="periodStart" type="date" required value={start} onChange={event => setStart(event.target.value)} className="rounded-xl border bg-white px-3 py-2.5 font-normal" /></label>
    <label className="grid gap-1 text-xs font-semibold">Coverage end (cutoff)<input name="periodEnd" type="date" required value={end} onChange={event => setEnd(event.target.value)} className="rounded-xl border bg-white px-3 py-2.5 font-normal" /></label>
    {calendar ? <p className="grid gap-1 self-center text-xs font-semibold">Payment date<br /><output>{payment ?? 'Choose coverage dates'}</output></p> : <label className="grid gap-1 text-xs font-semibold">Payment date<input name="payDate" type="date" required className="rounded-xl border bg-white px-3 py-2.5 font-normal" /></label>}
    <button disabled={pending} className="rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white md:col-span-2 xl:col-span-4">{pending ? 'Saving…' : 'Create Payroll Period'}</button>
  </form>;
}

export function PayrollGenerationForm({ periods, selectedPeriodId, employeeId, disabled = false }: { periods: Array<{ id: string; name: string }>; selectedPeriodId?: string; employeeId?: string; disabled?: boolean }) {
  const [state, action, pending] = useActionState(generatePayrollAction, initialState);
  const { formRef, handleSubmit, isOpen, close, confirm } = usePayrollFormConfirmation();
  const [periodId, setPeriodId] = useState(selectedPeriodId ?? '');
  const selectedPeriod = periods.find(period => period.id === periodId);

  return <>
    <form ref={formRef} action={action} aria-busy={pending} onSubmit={handleSubmit} className="mt-5 grid gap-3 rounded-2xl bg-slate-50 p-4 md:grid-cols-[minmax(0,1fr)_auto]">
      <input type="hidden" name="employeeId" value={employeeId ?? ''} />
      <div className="md:col-span-2">{pending ? <p role="status" className="text-xs text-slate-600">Payroll generation is in progress. Keep this page open until the result appears.</p> : <StatusMessage state={state} />}</div>
      {!pending && state.setupErrors?.length ? <div role="alert" className="md:col-span-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
        <p className="font-bold">Setup required for {state.setupErrors.length} {state.setupErrors.length === 1 ? 'employee' : 'employees'}</p>
        <ul className="mt-2 list-disc space-y-1 pl-5">{state.setupErrors.map(item => <li key={item.employeeNumber + '-' + item.message}><span className="font-semibold">{item.employeeNumber} · {item.employeeName}:</span> {item.message}</li>)}</ul>
      </div> : null}
      <label className="grid gap-1 text-xs font-semibold" hidden={periods.length === 1 && !!selectedPeriodId}>Payroll period<select name="payrollPeriodId" disabled={pending} required defaultValue={selectedPeriodId} onChange={event => setPeriodId(event.target.value)} className="rounded-xl border bg-white px-3 py-2.5 font-normal"><option value="">Select a period</option>{periods.map(period => <option key={period.id} value={period.id}>{period.name}</option>)}</select></label>
      <button disabled={pending || periods.length === 0 || disabled} className="self-end rounded-xl bg-emerald-700 px-5 py-2.5 text-xs font-bold text-white disabled:opacity-50">{pending ? 'Generating…' : employeeId ? 'Calculate Selected Employee' : 'Generate Payroll'}</button>
    </form>
    <ConfirmationDialog
      isOpen={isOpen}
      onClose={close}
      onConfirm={confirm}
      busy={pending}
      title={employeeId ? 'Calculate employee payroll?' : 'Generate payroll?'}
      description="WorkPulse will calculate the selected cutoff using saved compensation, recorded attendance, approved leave, and verified statutory setup."
      details={[
        { label: 'Payroll period', value: selectedPeriod?.name ?? 'Selected payroll period' },
        { label: 'Scope', value: employeeId ? 'Selected employee' : 'All eligible active employees' },
      ]}
      warning="Existing payroll entries are not overwritten. Employees with incomplete setup will be listed for review."
      confirmLabel={employeeId ? 'Calculate Employee' : 'Generate Payroll'}
      confirmVariant="primary"
    />
  </>;
}

export function PayrollReviewControls({ periodId, periodLabel, status, canFinalize, hasEntries = false }: { periodId: string; periodLabel: string; status: string; canFinalize: boolean; hasEntries?: boolean }) {
  const [reviewState, reviewAction, reviewPending] = useActionState(movePayrollToReviewAction, initialState);
  const [finalizeState, finalizeAction, finalizePending] = useActionState(finalizePayrollAction, initialState);
  const { formRef: reviewFormRef, handleSubmit: reviewHandleSubmit, isOpen: reviewIsOpen, close: reviewClose, confirm: reviewConfirm } = usePayrollFormConfirmation();
  const { formRef: finalizeFormRef, handleSubmit: finalizeHandleSubmit, isOpen: finalizeIsOpen, close: finalizeClose, confirm: finalizeConfirm } = usePayrollFormConfirmation();
  if (status === 'FINALIZED') return null;

  return <>
    <div className="mt-4 grid gap-3 lg:grid-cols-2">
      {status === 'DRAFT' ? (
        <form ref={reviewFormRef} action={reviewAction} aria-busy={reviewPending} onSubmit={reviewHandleSubmit} className="rounded-2xl border bg-slate-50 p-4">
          <StatusMessage state={reviewState} />
          <input type="hidden" name="payrollPeriodId" value={periodId} />
          <p className="mb-3 text-xs text-slate-600">Generate employee entries, then review deductions. Finalization publishes payslips to each employee in ESS / My Payroll.</p>
          <button disabled={reviewPending || !hasEntries} className="rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white disabled:opacity-50">{reviewPending ? 'Moving…' : 'Move to Review'}</button>
        </form>
      ) : null}
      {status === 'REVIEW' ? (
        <form ref={finalizeFormRef} action={finalizeAction} aria-busy={finalizePending} onSubmit={finalizeHandleSubmit} className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
          <StatusMessage state={finalizeState} />
          <input type="hidden" name="payrollPeriodId" value={periodId} />
          <p className="text-sm font-bold">Finalize {periodLabel} payroll?</p>
          <p className="mt-1 text-xs text-amber-900">Entries will be locked. Future policy or compensation changes will not alter this official payroll record.</p>
          <label className="mt-3 flex items-start gap-2 text-xs font-semibold"><input type="checkbox" name="confirmation" value="FINALIZE" required className="mt-0.5" /> I understand and explicitly confirm finalization.</label>
          <button disabled={finalizePending || !canFinalize} className="mt-3 rounded-xl bg-amber-900 px-4 py-2.5 text-xs font-bold text-white disabled:opacity-40">{finalizePending ? 'Finalizing…' : 'Finalize Payroll'}</button>
          {!canFinalize ? <p className="mt-2 text-xs font-semibold text-red-700">Resolve every setup and calculation issue before finalization.</p> : null}
        </form>
      ) : null}
    </div>

    <ConfirmationDialog
      isOpen={reviewIsOpen}
      onClose={reviewClose}
      onConfirm={reviewConfirm}
      busy={reviewPending}
      title="Move payroll to review?"
      description="The generated entries will move into HR review so you can verify every employee's earnings and deductions before finalization."
      details={[{ label: 'Payroll period', value: periodLabel }]}
      warning="Payslips are not published to ESS until payroll is finalized."
      confirmLabel="Move to Review"
      confirmVariant="primary"
    />
    <ConfirmationDialog
      isOpen={finalizeIsOpen}
      onClose={finalizeClose}
      onConfirm={finalizeConfirm}
      busy={finalizePending}
      title="Finalize payroll?"
      description="Finalization locks the official payroll entries and makes the employee payslips available in ESS / My Payroll."
      details={[{ label: 'Payroll period', value: periodLabel }]}
      warning="This action is permanent. Check each employee's gross pay, deductions, and net pay before continuing."
      confirmLabel="Finalize Payroll"
      confirmVariant="warning"
    />
  </>;
}

export function PayrollPolicyForm({ leaveTypes }: { leaveTypes: Array<{ id: string; code: string; name: string; isPaid: boolean }> }) {
  const [state, action, pending] = useActionState(createPayrollPolicyAction, initialState);
  const [lateRule, setLateRule] = useState('NONE');
  const [absenceRule, setAbsenceRule] = useState('NONE');
  const [undertimeRule, setUndertimeRule] = useState('NONE');
  const selectClass = 'rounded-xl border bg-white px-3 py-2.5 font-normal';
  return <form action={action} className="mt-5 grid gap-3 rounded-2xl bg-slate-50 p-4 md:grid-cols-2 xl:grid-cols-3">
    <div className="md:col-span-2 xl:col-span-3"><StatusMessage state={state} /></div>
    <label className="grid gap-1 text-xs font-semibold">Effective from<input name="effectiveFrom" type="date" required className={selectClass} /></label>
    <label className="grid gap-1 text-xs font-semibold">Effective to (optional)<input name="effectiveTo" type="date" className={selectClass} /></label>
    <label className="grid gap-1 text-xs font-semibold">Daily pay basis<select name="dailyPayBasis" className={selectClass}><option value="SCHEDULED_PAYABLE_DAYS">Scheduled payable days</option><option value="ACTUAL_PRESENT_DAYS">Actual present days</option><option value="PRESENT_PLUS_PAID_LEAVE">Present plus paid leave</option></select></label>
    <label className="grid gap-1 text-xs font-semibold">Late deduction<select name="lateDeductionRule" value={lateRule} onChange={event => setLateRule(event.target.value)} className={selectClass}><option value="NONE">None</option><option value="PER_MINUTE">Per minute</option><option value="FIXED_PER_OCCURRENCE">Fixed per occurrence</option></select></label>
    <label className="grid gap-1 text-xs font-semibold">Late parameter<input name="lateDeductionParameter" type="number" min="0.0001" step="0.0001" required={lateRule !== 'NONE'} disabled={lateRule === 'NONE'} className={selectClass} /></label>
    <label className="grid gap-1 text-xs font-semibold">Absence deduction<select name="absenceDeductionRule" value={absenceRule} onChange={event => setAbsenceRule(event.target.value)} className={selectClass}><option value="NONE">None</option><option value="DAILY_RATE_PER_ABSENT_DAY">Daily rate per absent day</option><option value="FIXED_PER_ABSENCE">Fixed per absence</option></select></label>
    <label className="grid gap-1 text-xs font-semibold">Absence parameter<input name="absenceDeductionParameter" type="number" min="0.0001" step="0.0001" required={absenceRule === 'FIXED_PER_ABSENCE'} disabled={absenceRule !== 'FIXED_PER_ABSENCE'} className={selectClass} /></label>
    <label className="grid gap-1 text-xs font-semibold">Undertime deduction<select name="undertimeDeductionRule" value={undertimeRule} onChange={event => setUndertimeRule(event.target.value)} className={selectClass}><option value="NONE">None</option><option value="PER_MINUTE">Per minute</option><option value="FIXED_PER_OCCURRENCE">Fixed per occurrence</option></select></label>
    <label className="grid gap-1 text-xs font-semibold">Undertime parameter<input name="undertimeDeductionParameter" type="number" min="0.0001" step="0.0001" required={undertimeRule !== 'NONE'} disabled={undertimeRule === 'NONE'} className={selectClass} /></label>
    <label className="grid gap-1 text-xs font-semibold">Rounding<select name="roundingRule" className={selectClass}><option value="STANDARD_2_DECIMAL">Standard 2 decimal</option></select></label>
    {leaveTypes.length ? <fieldset className="grid gap-3 rounded-xl border bg-white p-3 md:col-span-2 xl:col-span-3"><legend className="px-1 text-xs font-bold">Leave payroll treatment</legend><div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{leaveTypes.map(type => <label key={type.id} className="grid gap-1 text-xs font-semibold">{type.name} <span className="font-normal text-slate-500">({type.code})</span><select name={`leaveTreatment:${type.id}`} defaultValue={type.code.toUpperCase() === 'STUDY' ? 'UNPAID' : type.isPaid ? 'PAID' : 'UNPAID'} className={selectClass} disabled={type.code.toUpperCase() === 'STUDY'}><option value="PAID">Paid</option><option value="UNPAID">Unpaid</option><option value="NO_PAYROLL_EFFECT">No payroll effect</option></select>{type.code.toUpperCase() === 'STUDY' ? <input type="hidden" name={`leaveTreatment:${type.id}`} value="UNPAID" /> : null}</label>)}</div></fieldset> : null}
    <button disabled={pending} className="rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white md:col-span-2 xl:col-span-3">{pending ? 'Creating version…' : 'Create Policy Version'}</button>
  </form>;
}
