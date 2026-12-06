'use client';

import { useRouter } from 'next/navigation';
import { useActionState, useState } from 'react';
import { CheckCircle2, Clock, MailCheck, MailWarning, XCircle } from 'lucide-react';
import { reviewWorkspaceAction } from './actions';

type ReviewProps = {
  registrationId: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  delivered: boolean;
  notificationStatus?: string | null;
  modular: boolean;
};

const statusMeta = {
  PENDING: { label: 'Pending Review', badgeClass: 'bg-amber-50 text-amber-800 border-amber-200', Icon: Clock },
  APPROVED: { label: 'Approved', badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200', Icon: CheckCircle2 },
  REJECTED: { label: 'Rejected', badgeClass: 'bg-red-50 text-red-800 border-red-200', Icon: XCircle },
} as const;

export function ApplicationReviewForm({ registrationId, status, delivered, notificationStatus, modular }: ReviewProps) {
  const router = useRouter();
  const [modal, setModal] = useState<'APPROVE' | 'REJECT' | null>(null);
  const [durationMonths, setDurationMonths] = useState(12);
  const [reason, setReason] = useState('');
  const [activeDecision, setActiveDecision] = useState<'APPROVED' | 'REJECTED' | 'RESEND' | null>(null);
  const [state, action, pending] = useActionState(async (prev: { error?: string; message?: string }, form: FormData) => {
    const result = await reviewWorkspaceAction(prev, form);
    setActiveDecision(null);
    if (result.message) {
      setModal(null);
      router.refresh();
    }
    return result;
  }, {});

  const currentStatus = statusMeta[status];
  const StatusIcon = currentStatus.Icon;

  return (
    <section aria-labelledby="application-decision-heading" className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <h2 id="application-decision-heading" className="text-base font-semibold text-slate-900">
            Application decision
          </h2>
          <p className="mt-0.5 text-xs text-slate-600">
            Review the submitted workspace configuration before approving or rejecting this application.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${currentStatus.badgeClass}`}>
            <StatusIcon className="h-3.5 w-3.5" aria-hidden="true" />
            {currentStatus.label}
          </span>
          {status !== 'PENDING' && (
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${
                delivered
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-amber-200 bg-amber-50 text-amber-800'
              }`}
            >
              {delivered ? <MailCheck className="h-3.5 w-3.5" aria-hidden="true" /> : <MailWarning className="h-3.5 w-3.5" aria-hidden="true" />}
              {delivered ? 'Notification Sent' : notificationStatus === 'FAILED' ? 'Delivery Failed' : 'Notification Pending'}
            </span>
          )}
        </div>
      </div>

      {status === 'PENDING' ? (
        <div className="space-y-4">
          {!modular && (
            <label className="grid max-w-xs gap-1 text-sm font-medium text-slate-800">
              Subscription term (months)
              <input
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                type="number"
                min={1}
                max={120}
                value={durationMonths}
                disabled={pending}
                onChange={event => setDurationMonths(Math.min(120, Math.max(1, Number(event.target.value) || 12)))}
              />
            </label>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={pending}
              onClick={() => setModal('APPROVE')}
              className="rounded-lg bg-[#7A0000] px-4 py-2 text-sm font-semibold text-white hover:bg-[#5e0000] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {pending && activeDecision === 'APPROVED' ? 'Approving...' : 'Approve Application'}
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => setModal('REJECT')}
              className="rounded-lg border border-[#7A0000] bg-white px-4 py-2 text-sm font-semibold text-[#7A0000] hover:bg-[#FDF2F2] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {pending && activeDecision === 'REJECTED' ? 'Rejecting...' : 'Reject Application'}
            </button>
          </div>
        </div>
      ) : (
        !delivered && (
          <form action={action} onSubmit={() => setActiveDecision('RESEND')}>
            <input type="hidden" name="registrationId" value={registrationId} />
            <input type="hidden" name="decision" value="RESEND" />
            <button
              type="submit"
              disabled={pending}
              className="rounded-lg bg-[#7A0000] px-4 py-2 text-sm font-semibold text-white hover:bg-[#5e0000] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {pending && activeDecision === 'RESEND' ? 'Sending...' : 'Resend notification'}
            </button>
          </form>
        )
      )}

      {state.error && (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800">
          {state.error}
        </p>
      )}
      {state.message && (
        <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800">
          {state.message}
        </p>
      )}

      {/* Confirmation Modal */}
      {modal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="decision-modal-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            {modal === 'APPROVE' ? (
              <form action={action} onSubmit={() => setActiveDecision('APPROVED')} className="space-y-4">
                <input type="hidden" name="registrationId" value={registrationId} />
                <input type="hidden" name="decision" value="APPROVED" />
                {!modular && <input type="hidden" name="durationMonths" value={durationMonths} />}
                <h3 id="decision-modal-title" className="text-lg font-semibold text-slate-950">
                  Approve organization application?
                </h3>
                <p className="text-sm leading-relaxed text-slate-600">
                  This provisions the organization workspace with the selected services and sends the approval notification to the Organization Administrator.
                </p>
                <div className="flex justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => setModal(null)}
                    className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={pending}
                    className="rounded-lg bg-[#7A0000] px-4 py-2 text-sm font-semibold text-white hover:bg-[#5e0000] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {pending ? 'Approving...' : 'Approve Application'}
                  </button>
                </div>
              </form>
            ) : (
              <form action={action} onSubmit={() => setActiveDecision('REJECTED')} className="space-y-4">
                <input type="hidden" name="registrationId" value={registrationId} />
                <input type="hidden" name="decision" value="REJECTED" />
                <h3 id="decision-modal-title" className="text-lg font-semibold text-slate-950">
                  Reject organization application?
                </h3>
                <p className="text-sm text-slate-600">
                  Provide a clear rejection reason (5 to 1,000 characters). This will be included in the applicant notification.
                </p>
                <label className="grid gap-1.5 text-sm font-medium text-slate-800">
                  Rejection reason
                  <textarea
                    name="reason"
                    required
                    minLength={5}
                    maxLength={1000}
                    rows={3}
                    value={reason}
                    disabled={pending}
                    onChange={event => setReason(event.target.value)}
                    placeholder="Explain why the application cannot be approved..."
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-950 focus:border-[#7A0000] focus:outline-none"
                  />
                </label>
                <div className="flex justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => setModal(null)}
                    className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={pending || reason.trim().length < 5}
                    className="rounded-lg bg-[#7A0000] px-4 py-2 text-sm font-semibold text-white hover:bg-[#5e0000] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {pending ? 'Rejecting...' : 'Reject Application'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
