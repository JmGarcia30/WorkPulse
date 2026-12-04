'use server';

import { revalidatePath } from 'next/cache';
import { requireOrganizationService } from '@/lib/auth/service-access';
import { requireBackOfficeContext } from '@/lib/auth/guards';
import { canManagePayroll } from '@/lib/permissions/rbac';
import { PayrollError } from './domain';
import { createEmployeeCompensation, createPayrollPeriod, generatePayroll, deletePayrollPeriod } from './service';
import { createPayrollPolicy } from './policy';
import { finalizePayrollPeriod, movePayrollPeriodToReview } from './review';
import { savePayrollStatutoryInput, savePayrollTaxOpening } from './statutory-inputs';
import { statutoryPayloadFromForm, openingBalancesFromForm } from './setup-form';
import { reusePayrollSetup } from './reuse';
import { saveStandardPayrollProfile } from './standard-profile';
import { changePayrollEarning } from './earnings';
import { notifyPayrollEmployees } from './notifications';
import { saveEmployeePayrollConfiguration } from './employee-configuration';

export async function changePayrollEarningAction(_state: PayrollActionState, form: FormData): Promise<PayrollActionState> {
  const user = await requireBackOfficeContext();
  await requireOrganizationService(user.organizationId, 'PAYROLL');
  if (!canManagePayroll(user)) return { error: 'Unauthorized to manage earnings.' };
  const field = (name: string) => String(form.get(name) ?? '').trim();
  const operation = field('operation');
  if (!['SAVE', 'REMOVE', 'RECALCULATE'].includes(operation)) return { error: 'Unsupported earning action.' };
  try {
    await changePayrollEarning({ organizationId: user.organizationId, actorUserId: user.userId, employeeId: field('employeeId'), payrollPeriodId: field('payrollPeriodId'), expectedVersion: field('expectedVersion'), reason: field('reason'), confirmRecalculation: form.get('confirmRecalculation') === 'CONFIRMED', operation: operation as 'SAVE' | 'REMOVE' | 'RECALCULATE', earningId: field('earningId'), earning: { id: field('earningId'), category: field('category'), kind: field('kind'), amount: field('amount'), description: field('description'), supportingReference: field('supportingReference'), qualificationReference: field('qualificationReference') }, agencyReview: { monthlySssRemuneration: field('monthlySssRemuneration'), monthlyPagIbigFundSalary: field('monthlyPagIbigFundSalary'), agencyBasisReference: field('agencyBasisReference') } });
    revalidatePath('/dashboard/payroll');
    revalidatePath('/dashboard/payroll/settings');
    return { success: 'Inputs saved. Generate payroll and review the updated calculation before finalizing.' };
  } catch (error) { return failure(error); }
}

export async function notifyPayrollEmployeesAction(_state: PayrollActionState, form: FormData): Promise<PayrollActionState> {
  const user = await requireBackOfficeContext();
  await requireOrganizationService(user.organizationId, 'PAYROLL');
  if (!canManagePayroll(user)) return { error: 'Unauthorized to notify employees.' };
  try {
    const result = await notifyPayrollEmployees({ organizationId: user.organizationId, actorUserId: user.userId, payrollPeriodId: String(form.get('payrollPeriodId') ?? ''), confirmation: String(form.get('confirmation') ?? ''), recipientToken: String(form.get('recipientToken') ?? ''), employeeId: String(form.get('employeeId') ?? '').trim() || undefined });
    revalidatePath('/dashboard/payroll');
    revalidatePath('/dashboard/payroll/settings');
    revalidatePath('/employee/payroll');
    return { success: `${result.created} in-app notifications created. ${result.alreadyCreated} already announced.` };
  } catch (error) { return failure(error); }
}

export type PayrollActionState = { error?: string; success?: string; setupErrors?: Array<{ employeeNumber: string; employeeName: string; message: string }> };
const failure = (error: unknown): PayrollActionState => ({ error: error instanceof PayrollError ? error.message : 'The payroll action could not be completed. Please try again.' });

export async function saveStandardPayrollProfileAction(_state: PayrollActionState, form: FormData): Promise<PayrollActionState> {
  const user = await requireBackOfficeContext();
  await requireOrganizationService(user.organizationId, 'PAYROLL');
  if (!canManagePayroll(user)) return { error: 'Unauthorized to verify payroll setup.' };
  try {
    await saveStandardPayrollProfile({ organizationId: user.organizationId, actorUserId: user.userId, employeeId: String(form.get('employeeId') ?? ''), payrollPeriodId: String(form.get('payrollPeriodId') ?? ''), evidenceReference: String(form.get('evidenceReference') ?? ''), confirmations: form.getAll('confirmed').map(String), deductionTreatment: String(form.get('deductionTreatment') ?? ''), compensationId: String(form.get('compensationId') ?? ''), expectedBaseRate: String(form.get('expectedBaseRate') ?? '') });
    revalidatePath('/dashboard/payroll');
    revalidatePath('/dashboard/payroll/settings');
    return { success: 'Standard employee payroll profile saved. Verified opening history is still required before payroll.' };
  } catch (error) { return failure(error); }
}

export async function reusePayrollSetupAction(_state: PayrollActionState, form: FormData): Promise<PayrollActionState> {
  const user = await requireBackOfficeContext();
  await requireOrganizationService(user.organizationId, 'PAYROLL');
  if (!canManagePayroll(user)) return { error: 'Unauthorized to verify payroll setup.' };
  try {
    await reusePayrollSetup({ organizationId: user.organizationId, actorUserId: user.userId, employeeId: String(form.get('employeeId') ?? ''), payrollPeriodId: String(form.get('payrollPeriodId') ?? ''), sourceId: String(form.get('sourceId') ?? ''), confirmed: form.get('confirmed') === 'CONFIRMED' });
    revalidatePath('/dashboard/payroll');
    revalidatePath('/dashboard/payroll/settings');
    return { success: 'Verified setup reused for this period. Payroll will check current statutory rules and history during generation.' };
  } catch (error) { return failure(error); }
}

export async function saveStatutorySetupAction(_state: PayrollActionState, form: FormData): Promise<PayrollActionState> {
  const user = await requireBackOfficeContext();
  await requireOrganizationService(user.organizationId, 'PAYROLL');
  if (!canManagePayroll(user)) return { error: 'Unauthorized to verify statutory payroll setup.' };
  try {
    await savePayrollStatutoryInput({ organizationId: user.organizationId, actorUserId: user.userId, employeeId: String(form.get('employeeId') ?? ''), payrollPeriodId: String(form.get('payrollPeriodId') ?? ''), evidenceReference: String(form.get('evidenceReference') ?? ''), payload: statutoryPayloadFromForm(form, user.userId) });
    revalidatePath('/dashboard/payroll');
    revalidatePath('/dashboard/payroll/settings');
    return { success: 'Reviewed period inputs saved. Generate payroll to run all calculation checks.' };
  } catch (error) { return failure(error); }
}

export async function saveTaxOpeningAction(_state: PayrollActionState, form: FormData): Promise<PayrollActionState> {
  const user = await requireBackOfficeContext();
  await requireOrganizationService(user.organizationId, 'PAYROLL');
  if (!canManagePayroll(user)) return { error: 'Unauthorized to verify payroll history.' };
  try {
    await savePayrollTaxOpening({ organizationId: user.organizationId, actorUserId: user.userId, employeeId: String(form.get('employeeId') ?? ''), openingPayDate: String(form.get('openingPayDate') ?? ''), evidenceReference: String(form.get('evidenceReference') ?? ''), balances: openingBalancesFromForm(form) });
    revalidatePath('/dashboard/payroll');
    revalidatePath('/dashboard/payroll/settings');
    return { success: 'Verified opening history saved. Later payments will use persisted payroll history.' };
  } catch (error) { return failure(error); }
}

export async function saveEmployeePayrollConfigurationAction(_state: PayrollActionState, form: FormData): Promise<PayrollActionState> {
  const user = await requireBackOfficeContext();
  await requireOrganizationService(user.organizationId, 'PAYROLL');
  if (!canManagePayroll(user)) return { error: 'Unauthorized to configure employee payroll.' };
  const field = (name: string) => String(form.get(name) ?? '').trim();
  try {
    const result = await saveEmployeePayrollConfiguration({
      organizationId: user.organizationId,
      actorUserId: user.userId,
      employeeId: field('employeeId'),
      payrollPeriodId: field('payrollPeriodId'),
      monthlyBaseSalary: field('monthlyBaseSalary'),
      compensationType: field('compensationType') || undefined,
      overtimePayPerHour: field('overtimePayPerHour'),
      undertimeDeductionPerHour: field('undertimeDeductionPerHour'),
      lateDeductionPerMinute: field('lateDeductionPerMinute'),
      absenceDeductionPerDay: field('absenceDeductionPerDay'),
      notifyOnPayslipReady: form.get('notifyOnPayslipReady') === 'on',
    });
    revalidatePath('/dashboard/payroll');
    revalidatePath('/dashboard/payroll/settings');
    return { success: result.saved
      ? 'Payroll configuration saved. Your employee salary and attendance rates will be reused in eligible future cutoffs.'
      : 'Payroll configuration is already saved. No changes were needed.' };
  } catch (error) { return failure(error); }
}

export async function createCompensationAction(_state: PayrollActionState, formData: FormData): Promise<PayrollActionState> {
  const user = await requireBackOfficeContext();
  await requireOrganizationService(user.organizationId, 'PAYROLL');
  if (!canManagePayroll(user)) return { error: 'Unauthorized to manage payroll.' };
  try {
    await createEmployeeCompensation({ organizationId: user.organizationId, actorUserId: user.userId, employeeId: String(formData.get('employeeId') ?? ''), compensationType: String(formData.get('compensationType') ?? ''), baseRate: String(formData.get('baseRate') ?? ''), payFrequency: String(formData.get('payFrequency') ?? ''), currency: String(formData.get('currency') ?? ''), effectiveFrom: String(formData.get('effectiveFrom') ?? '') });
    revalidatePath('/dashboard/payroll');
    revalidatePath('/dashboard/payroll/settings');
    return { success: 'Compensation record created.' };
  } catch (error) { return failure(error); }
}

export async function createPayrollPeriodAction(_state: PayrollActionState, formData: FormData): Promise<PayrollActionState> {
  const user = await requireBackOfficeContext();
  await requireOrganizationService(user.organizationId, 'PAYROLL');
  if (!canManagePayroll(user)) return { error: 'Unauthorized to manage payroll.' };
  try {
    await createPayrollPeriod({ organizationId: user.organizationId, actorUserId: user.userId, name: String(formData.get('name') ?? ''), periodStart: String(formData.get('periodStart') ?? ''), periodEnd: String(formData.get('periodEnd') ?? ''), payDate: String(formData.get('payDate') ?? '') });
    revalidatePath('/dashboard/payroll');
    revalidatePath('/dashboard/payroll/settings');
    return { success: 'Payroll period created.' };
  } catch (error) { return failure(error); }
}

export async function generatePayrollAction(_state: PayrollActionState, formData: FormData): Promise<PayrollActionState> {
  const user = await requireBackOfficeContext();
  await requireOrganizationService(user.organizationId, 'PAYROLL');
  if (!canManagePayroll(user)) return { error: 'Unauthorized to manage payroll.' };
  try {
    const result = await generatePayroll({
      organizationId: user.organizationId,
      actorUserId: user.userId,
      payrollPeriodId: String(formData.get('payrollPeriodId') ?? ''),
      employeeId: String(formData.get('employeeId') ?? '').trim() || undefined,
    });
    revalidatePath('/dashboard/payroll');
    revalidatePath('/dashboard/payroll/settings');
    const unchanged = result.existingCount ? ` ${result.existingCount} existing immutable ${result.existingCount === 1 ? 'entry was' : 'entries were'} unchanged.` : '';
    return {
      success: `${result.createdCount} payroll ${result.createdCount === 1 ? 'entry' : 'entries'} generated.${unchanged}`,
      setupErrors: result.setupErrors,
    };
  } catch (error) { return failure(error); }
}

export async function createPayrollPolicyAction(_state: PayrollActionState, formData: FormData): Promise<PayrollActionState> {
  const user = await requireBackOfficeContext();
  await requireOrganizationService(user.organizationId, 'PAYROLL');
  if (!canManagePayroll(user)) return { error: 'Unauthorized to manage payroll policy.' };
  try {
    const leaveTreatments = [...formData.entries()]
      .filter(([key]) => key.startsWith('leaveTreatment:'))
      .map(([key, value]) => ({ leaveTypeId: key.slice('leaveTreatment:'.length), treatment: String(value) }));
    const policy = await createPayrollPolicy({
      organizationId: user.organizationId, actorUserId: user.userId,
      effectiveFrom: String(formData.get('effectiveFrom') ?? ''), effectiveTo: String(formData.get('effectiveTo') ?? '') || null,
      dailyPayBasis: String(formData.get('dailyPayBasis') ?? ''),
      lateDeductionRule: String(formData.get('lateDeductionRule') ?? ''), lateDeductionParameter: String(formData.get('lateDeductionParameter') ?? ''),
      absenceDeductionRule: String(formData.get('absenceDeductionRule') ?? ''), absenceDeductionParameter: String(formData.get('absenceDeductionParameter') ?? ''),
      undertimeDeductionRule: String(formData.get('undertimeDeductionRule') ?? ''), undertimeDeductionParameter: String(formData.get('undertimeDeductionParameter') ?? ''),
      roundingRule: String(formData.get('roundingRule') ?? ''), leaveTreatments,
    });
    revalidatePath('/dashboard/payroll');
    revalidatePath('/dashboard/payroll/settings');
    return { success: `Payroll policy version ${policy.version} created.` };
  } catch (error) { return failure(error); }
}

export async function movePayrollToReviewAction(_state: PayrollActionState, formData: FormData): Promise<PayrollActionState> {
  const user = await requireBackOfficeContext();
  await requireOrganizationService(user.organizationId, 'PAYROLL');
  if (!canManagePayroll(user)) return { error: 'Unauthorized to review payroll.' };
  try {
    await movePayrollPeriodToReview({ organizationId: user.organizationId, actorUserId: user.userId, payrollPeriodId: String(formData.get('payrollPeriodId') ?? '') });
    revalidatePath('/dashboard/payroll');
    revalidatePath('/dashboard/payroll/settings');
    return { success: 'Payroll period moved to review.' };
  } catch (error) { return failure(error); }
}

export async function finalizePayrollAction(_state: PayrollActionState, formData: FormData): Promise<PayrollActionState> {
  const user = await requireBackOfficeContext();
  await requireOrganizationService(user.organizationId, 'PAYROLL');
  if (!canManagePayroll(user)) return { error: 'Unauthorized to finalize payroll.' };
  try {
    await finalizePayrollPeriod({
      organizationId: user.organizationId, actorUserId: user.userId,
      payrollPeriodId: String(formData.get('payrollPeriodId') ?? ''), confirmation: String(formData.get('confirmation') ?? ''),
    });
    revalidatePath('/dashboard/payroll');
    revalidatePath('/dashboard/payroll/settings');
    revalidatePath('/employee/payroll');
    return { success: 'Payroll finalized and locked.' };
  } catch (error) { return failure(error); }
}

export async function deletePayrollPeriodAction(_state: PayrollActionState, formData: FormData): Promise<PayrollActionState> {
  const user = await requireBackOfficeContext();
  await requireOrganizationService(user.organizationId, 'PAYROLL');
  if (!canManagePayroll(user)) return { error: 'Unauthorized to delete payroll periods.' };
  try {
    const payrollPeriodId = String(formData.get('payrollPeriodId') ?? '');
    await deletePayrollPeriod({
      organizationId: user.organizationId,
      actorUserId: user.userId,
      payrollPeriodId,
    });
    revalidatePath('/dashboard/payroll');
    revalidatePath('/dashboard/payroll/settings');
    return { success: 'Payroll period deleted successfully.' };
  } catch (error) { return failure(error); }
}

export async function deletePayrollPeriodDirectAction(payrollPeriodId: string): Promise<{ success?: string; error?: string }> {
  const user = await requireBackOfficeContext();
  await requireOrganizationService(user.organizationId, 'PAYROLL');
  if (!canManagePayroll(user)) return { error: 'Unauthorized to delete payroll periods.' };
  try {
    await deletePayrollPeriod({
      organizationId: user.organizationId,
      actorUserId: user.userId,
      payrollPeriodId,
    });
    revalidatePath('/dashboard/payroll');
    revalidatePath('/dashboard/payroll/settings');
    return { success: 'Payroll period deleted successfully.' };
  } catch (error) {
    return { error: error instanceof PayrollError ? error.message : error instanceof Error ? error.message : 'The payroll period could not be deleted.' };
  }
}

