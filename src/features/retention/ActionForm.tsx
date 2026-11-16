'use client';
import { useActionState, type ReactNode } from 'react';
import type { RetentionActionState } from './actions';
export function RetentionActionForm({ action, label, children }: { action: (previous: RetentionActionState, form: FormData) => Promise<RetentionActionState>; label: string; children: ReactNode }) {
  const [state, submit, pending] = useActionState(action, {});
  return <form action={submit} className="space-y-4">
    <fieldset disabled={pending} className="space-y-4">{children}<button type="submit" className="wp-button-primary" disabled={pending}>{pending ? 'Saving...' : label}</button></fieldset>
    {state.error && <p role="alert" className="text-sm text-red-700">{state.error}</p>}
    {state.success && <p role="status" className="text-sm text-green-700">{state.success}</p>}
  </form>;
}
