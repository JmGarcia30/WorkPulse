'use client';

import { useActionState } from 'react';
import { saveWorkforceDefaults } from './actions';
import { payFrequencies } from './schema';

export function WorkforceSettings({ workforce }: { workforce: {
  industry: string | null; workforceSize: string | null; departments: string[];
  jobPositions: string[]; employmentTypes: string[]; defaultPayFrequency: string | null;
} }) {
  const [state, action, pending] = useActionState(saveWorkforceDefaults, {});
  return <section className="wp-card space-y-4 p-5">
    <header><h2 className="text-lg font-semibold">Workforce defaults</h2>
      <p className="text-sm text-[var(--wp-text-muted)]">{[workforce.industry, workforce.workforceSize && workforce.workforceSize + ' employees'].filter(Boolean).join(' · ')}</p>
      <p className="mt-2 text-sm">Enter one value per line. These options are suggested when HR adds an employee.</p>
    </header>
    <form action={action} className="grid gap-4 sm:grid-cols-2">
      {[
        { label: 'Departments', key: 'departments', values: workforce.departments },
        { label: 'Job positions', key: 'positions', values: workforce.jobPositions },
        { label: 'Employment types', key: 'employmentTypes', values: workforce.employmentTypes },
      ].map(field => <label key={field.key} className="wp-label">{field.label}
        <textarea className="wp-input mt-1" name={field.key} rows={3} defaultValue={field.values.join('\n')} required />
      </label>)}
      <label className="wp-label">Default pay frequency<select className="wp-input mt-1" name="payFrequency" defaultValue={workforce.defaultPayFrequency ?? 'MONTHLY'}>
        {Object.entries(payFrequencies).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></label>
      <div className="sm:col-span-2">
        <button className="wp-button-primary" disabled={pending}>Save workforce defaults</button>
        {state.error && <p role="alert" className="mt-2 text-sm text-red-800">{state.error}</p>}
        {state.message && <p role="status" className="mt-2 text-sm">{state.message}</p>}
      </div>
    </form>
  </section>;
}
