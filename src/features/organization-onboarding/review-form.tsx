'use client';

import { useActionState } from 'react';
import { reviewWorkspaceAction } from './actions';

export function ApplicationReviewForm({ registrationId, status, delivered, modular }: {
  registrationId: string; status: 'PENDING' | 'APPROVED' | 'REJECTED'; delivered: boolean; modular: boolean;
}) {
  const [state, action, pending] = useActionState(reviewWorkspaceAction, {});
  return <div className="grid gap-4">
    {status === 'PENDING' ? <div className="grid gap-4 md:grid-cols-2">
      <form action={action} className="space-y-3 rounded-xl border p-4">
        <input type="hidden" name="registrationId" value={registrationId} />
        <input type="hidden" name="decision" value="APPROVED" />
        {modular ? <p className="text-sm">Approve the requested services shown above.</p> : <><label className="grid gap-1 text-sm">Subscription term in months
          <input className="rounded border p-2" type="number" name="durationMonths" min={1} max={120} required defaultValue={12} />
        </label>
        <p className="text-xs text-slate-600">Approval activates a manual term without charging or auto-renewing the subscription.</p></>}
        <button className="rounded bg-[#7a0000] px-4 py-2 text-sm font-semibold text-white" disabled={pending}>Approve application</button>
      </form>
      <form action={action} className="space-y-3 rounded-xl border p-4">
        <input type="hidden" name="registrationId" value={registrationId} />
        <input type="hidden" name="decision" value="REJECTED" />
        <label className="grid gap-1 text-sm">Reason for rejection
          <textarea className="rounded border p-2" name="reason" required minLength={5} maxLength={1000} rows={2} />
        </label>
        <button className="rounded border border-[#7a0000] px-4 py-2 text-sm font-semibold text-[#7a0000]" disabled={pending}>Reject application</button>
      </form>
    </div> : !delivered && <form action={action}>
      <input type="hidden" name="registrationId" value={registrationId} />
      <input type="hidden" name="decision" value="RESEND" />
      <button className="rounded bg-[#7a0000] px-4 py-2 text-sm font-semibold text-white" disabled={pending}>Resend notification</button>
    </form>}
    {state.error && <p role="alert" className="text-sm text-red-800">{state.error}</p>}
    {state.message && <p role="status" className="text-sm text-emerald-800">{state.message}</p>}
  </div>;
}
