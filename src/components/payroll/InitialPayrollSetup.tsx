'use client';

import { useActionState } from 'react';
import { saveInitialPayrollSetup, type PayrollSetupState } from '@/features/organization-onboarding/service-actions';
import { PayrollCalendarFields } from './PayrollCalendarFields';

export function InitialPayrollSetup() {
  const [state, action, pending] = useActionState(saveInitialPayrollSetup, {} as PayrollSetupState);
  return <form action={action} className="grid gap-4">
    <h2 className="text-lg font-semibold">Set up newly approved Payroll</h2>
    <PayrollCalendarFields />
    {state.error && <p role="alert" className="text-sm text-red-700">{state.error}</p>}
    <button className="wp-button-primary w-fit" disabled={pending}>Save payroll setup</button>
  </form>;
}
