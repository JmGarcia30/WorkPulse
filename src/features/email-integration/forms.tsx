'use client';

import { useActionState, useState } from 'react';
import { CheckCircle2, ChevronDown, Loader2, Mail, ShieldCheck } from 'lucide-react';
import {
  clearReplyToEmailAction,
  connectEmailAction,
  disconnectEmailAction,
  requestReplyToVerificationAction,
  sagaRecruitmentSenderAction,
  sendManagedTestEmailAction,
  testEmailAction,
  updateSenderDisplayNameAction,
  verifyReplyToCodeAction,
} from './actions';

export type ManagedEmailSettingsProps = {
  organizationName: string;
  senderDisplayName: string;
  platformFromAddress: string | null;
  smtpConfigured: boolean;
  primaryColor: string;
  accentColor: string;
  primaryForeground: string;
  logoUrl?: string;
  replyToEmail: string | null;
  replyToVerifiedAt: string | null;
  pendingReplyToEmail: string | null;
  oauthConfigured: boolean;
  oauthConnected: boolean;
  oauthEmail: string | null;
  oauthStatusLabel: string;
  isSaga: boolean;
  sagaGmailActive: boolean;
  sagaCanActivateGmail: boolean;
};

export function ManagedEmailSettingsPanel(props: ManagedEmailSettingsProps) {
  const [displayNameInput, setDisplayNameInput] = useState(props.senderDisplayName);
  const [nameState, nameAction, savingName] = useActionState(updateSenderDisplayNameAction, {});
  const [replyReqState, replyReqAction, requestingReply] = useActionState(requestReplyToVerificationAction, {});
  const [replyVerifyState, replyVerifyAction, verifyingReply] = useActionState(verifyReplyToCodeAction, {});
  const [clearReplyState, clearReplyAction, clearingReply] = useActionState(clearReplyToEmailAction, {});
  const [testState, testAction, testingManaged] = useActionState(sendManagedTestEmailAction, {});

  const effectiveDisplayName = displayNameInput.trim() || props.organizationName;
  const activeMethod = props.isSaga
    ? props.sagaGmailActive
      ? 'Optional Gmail OAuth (SAGA active)'
      : 'SAGA legacy sender'
    : props.oauthConnected
      ? 'Optional organization Gmail connection'
      : 'WorkPulse-managed email';

  return (
    <div className="space-y-6 text-[#282934]">
      {/* Primary WorkPulse-Managed Email Overview */}
      <section className="wp-card space-y-5 p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="wp-section-title text-[#282934]">WorkPulse-managed email</h2>
              <span
                className={
                  'wp-badge ' +
                  (props.smtpConfigured || props.oauthConnected
                    ? 'bg-emerald-100 text-emerald-900'
                    : 'bg-amber-100 text-amber-900')
                }
              >
                {props.oauthConnected
                  ? 'Gmail OAuth active'
                  : props.smtpConfigured
                    ? 'Ready by default'
                    : 'SMTP setup required'}
              </span>
            </div>
            <p className="text-sm text-[#626b66]">
              Organization invitations, employee activations, and HR workflow emails are delivered automatically through WorkPulse with your organization’s branding.
            </p>
          </div>
        </div>

        <dl className="grid gap-4 rounded-xl border border-slate-200 bg-[#FAF8F6] p-4 sm:grid-cols-2 lg:grid-cols-4 text-sm">
          <div>
            <dt className="text-xs font-medium text-[#626b66]">Delivery method</dt>
            <dd className="mt-1 font-semibold text-[#282934]">{activeMethod}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-[#626b66]">Sender display name</dt>
            <dd className="mt-1 font-semibold text-[#282934]">{effectiveDisplayName} via WorkPulse</dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-[#626b66]">WorkPulse sending address</dt>
            <dd className="mt-1 font-semibold text-[#282934] break-all">
              {props.platformFromAddress ?? 'Configured on server'}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-[#626b66]">Verified reply-to address</dt>
            <dd className="mt-1 font-semibold text-[#282934] break-all">
              {props.replyToEmail ? (
                <span className="inline-flex items-center gap-1.5 text-emerald-800">
                  <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {props.replyToEmail}
                </span>
              ) : (
                <span className="font-normal text-[#626b66]">Not configured</span>
              )}
            </dd>
          </div>
        </dl>

        {/* Sender Display Name */}
        <form action={nameAction} className="space-y-3 border-t border-slate-200 pt-5">
          <div>
            <h3 className="text-sm font-semibold text-[#282934]">Sender display name</h3>
            <p className="text-xs text-[#626b66]">
              Shown to recipients alongside “via WorkPulse”. Defaults to your organization’s display name.
            </p>
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <label className="min-w-[240px] flex-1 space-y-1 text-sm">
              <span className="wp-label">Display name</span>
              <input
                type="text"
                name="senderDisplayName"
                maxLength={100}
                value={displayNameInput}
                onChange={e => setDisplayNameInput(e.target.value)}
                placeholder={props.organizationName}
                className="wp-input"
              />
            </label>
            <button type="submit" disabled={savingName} className="wp-button-primary">
              {savingName ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Saving...
                </>
              ) : (
                'Save display name'
              )}
            </button>
          </div>
          {nameState.error && <p role="alert" className="wp-alert-danger">{nameState.error}</p>}
          {nameState.success && <p role="status" className="text-sm font-medium text-emerald-800">{nameState.success}</p>}
        </form>

        {/* Verified Reply-To Address */}
        <div className="space-y-4 border-t border-slate-200 pt-5">
          <div>
            <h3 className="text-sm font-semibold text-[#282934]">Organization reply-to email</h3>
            <p className="text-xs text-[#626b66]">
              Replies from employees and applicants go to this address once ownership is verified with a 6-digit code.
            </p>
          </div>

          {props.replyToEmail && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm">
              <div className="flex items-center gap-2 text-emerald-900">
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  Verified reply-to: <strong>{props.replyToEmail}</strong>
                </span>
              </div>
              <form action={clearReplyAction}>
                <button type="submit" disabled={clearingReply} className="wp-button-secondary text-xs">
                  {clearingReply ? 'Removing...' : 'Remove reply-to'}
                </button>
              </form>
            </div>
          )}

          <form action={replyReqAction} className="flex flex-wrap items-end gap-3">
            <label className="min-w-[240px] flex-1 space-y-1 text-sm">
              <span className="wp-label">Reply-to email address</span>
              <input
                type="email"
                name="replyToEmail"
                required
                maxLength={254}
                defaultValue={props.pendingReplyToEmail ?? props.replyToEmail ?? ''}
                placeholder="hr@yourcompany.com"
                className="wp-input"
              />
            </label>
            <button type="submit" disabled={requestingReply || !props.smtpConfigured} className="wp-button-secondary">
              {requestingReply ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Sending code...
                </>
              ) : (
                'Send verification code'
              )}
            </button>
          </form>

          {props.pendingReplyToEmail && (
            <form action={replyVerifyAction} className="flex flex-wrap items-end gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4">
              <div className="w-full text-xs text-amber-900">
                Pending verification for <strong>{props.pendingReplyToEmail}</strong>. Enter the 6-digit code sent to that inbox.
              </div>
              <label className="w-48 space-y-1 text-sm">
                <span className="wp-label">6-digit code</span>
                <input
                  type="text"
                  name="code"
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  required
                  placeholder="123456"
                  className="wp-input bg-white"
                />
              </label>
              <button type="submit" disabled={verifyingReply} className="wp-button-primary">
                {verifyingReply ? 'Verifying...' : 'Verify reply-to'}
              </button>
            </form>
          )}

          {(replyReqState.error || replyVerifyState.error || clearReplyState.error) && (
            <p role="alert" className="wp-alert-danger">
              {replyReqState.error || replyVerifyState.error || clearReplyState.error}
            </p>
          )}
          {(replyReqState.success || replyVerifyState.success || clearReplyState.success) && (
            <p role="status" className="text-sm font-medium text-emerald-800">
              {replyReqState.success || replyVerifyState.success || clearReplyState.success}
            </p>
          )}
        </div>

        {/* Send Test Email */}
        <form action={testAction} className="space-y-3 border-t border-slate-200 pt-5">
          <div>
            <h3 className="text-sm font-semibold text-[#282934]">Send test email</h3>
            <p className="text-xs text-[#626b66]">
              Send a branded test message using your current organization identity and active delivery method.
            </p>
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <label className="min-w-[240px] flex-1 space-y-1 text-sm">
              <span className="wp-label">Test recipient email</span>
              <input
                type="email"
                name="recipient"
                required
                maxLength={254}
                placeholder="you@company.com"
                className="wp-input"
              />
            </label>
            <button
              type="submit"
              disabled={testingManaged || (!props.smtpConfigured && !props.oauthConnected)}
              className="wp-button-primary"
            >
              {testingManaged ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Sending test...
                </>
              ) : (
                <>
                  <Mail className="h-4 w-4" aria-hidden="true" />
                  Send test email
                </>
              )}
            </button>
          </div>
          {testState.error && <p role="alert" className="wp-alert-danger">{testState.error}</p>}
          {testState.success && <p role="status" className="text-sm font-medium text-emerald-800">{testState.success}</p>}
        </form>
      </section>

      {/* Live Branded Email Preview */}
      <section className="wp-card space-y-3 p-6">
        <div>
          <h2 className="wp-section-title text-[#282934]">Organization email preview</h2>
          <p className="text-xs text-[#626b66]">
            Preview of how outgoing activation and HR notifications appear with your organization’s branding.
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
          <div className="grid gap-1 text-xs text-[#626b66] border-b border-slate-200 pb-3">
            <div>
              <span className="font-semibold text-[#282934]">From:</span>{' '}
              {effectiveDisplayName} via WorkPulse{' '}
              {props.platformFromAddress ? `<${props.platformFromAddress}>` : ''}
            </div>
            <div>
              <span className="font-semibold text-[#282934]">Reply-To:</span>{' '}
              {props.replyToEmail ?? 'Not configured'}
            </div>
            <div>
              <span className="font-semibold text-[#282934]">Subject:</span>{' '}
              Activate your WorkPulse account — {props.organizationName}
            </div>
          </div>

          <div className="mx-auto max-w-lg overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xs">
            <div className="h-1" style={{ backgroundColor: props.accentColor }} />
            <div className="border-b border-slate-200 px-6 py-4 flex items-center gap-3">
              {props.logoUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={props.logoUrl}
                  alt={`${props.organizationName} logo`}
                  className="h-10 w-10 rounded-md object-contain bg-white border border-slate-100"
                />
              )}
              <h3 className="text-base font-semibold text-[#282934]">
                {props.organizationName} – Human Resources Department
              </h3>
            </div>
            <div className="space-y-3 px-6 py-5 text-sm text-[#243244]">
              <p>Hello Employee,</p>
              <p>
                Your {props.organizationName} workspace account on WorkPulse is ready. Use the button below to activate your account.
              </p>
              <span
                className="inline-block rounded-md px-4 py-2 text-xs font-semibold"
                style={{
                  backgroundColor: props.primaryColor,
                  color: props.primaryForeground,
                }}
              >
                Activate WorkPulse account
              </span>
            </div>
            <div className="border-t border-slate-200 bg-[#FAF8F6] px-6 py-3 text-[11px] text-[#64748b]">
              Sent by {effectiveDisplayName} via WorkPulse
              {props.replyToEmail ? ` · Replies go to ${props.replyToEmail}.` : ''}
            </div>
          </div>
        </div>
      </section>

      {/* Secondary Collapsible Optional Google OAuth Section */}
      <details className="wp-card group p-6" open={props.oauthConnected || props.isSaga}>
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3">
          <div>
            <h2 className="wp-section-title text-[#282934]">Optional organization Gmail connection</h2>
            <p className="text-xs text-[#626b66]">
              Optional: connect a dedicated Google Workspace or Gmail mailbox via OAuth ({props.oauthStatusLabel}). Not required for WorkPulse-managed delivery.
            </p>
          </div>
          <ChevronDown className="h-5 w-5 shrink-0 text-[#626b66] transition-transform group-open:rotate-180" aria-hidden="true" />
        </summary>

        <div className="mt-5 space-y-5 border-t border-slate-200 pt-5">
          {props.oauthEmail && (
            <p className="text-sm text-[#282934]">
              Connected Gmail account: <strong>{props.oauthEmail}</strong>
            </p>
          )}
          <EmailIntegrationControls configured={props.oauthConfigured} connected={props.oauthConnected} />
          {props.isSaga && (
            <SagaRecruitmentSenderControls
              active={props.sagaGmailActive}
              canActivate={props.sagaCanActivateGmail}
            />
          )}
        </div>
      </details>
    </div>
  );
}

export function EmailIntegrationControls({ configured, connected }: { configured: boolean; connected: boolean }) {
  const [connect, connectAction, connecting] = useActionState(connectEmailAction, {});
  const [test, testAction, testing] = useActionState(testEmailAction, {});
  const [disconnect, disconnectAction, disconnecting] = useActionState(disconnectEmailAction, {});
  const busy = connecting || testing || disconnecting;
  return (
    <div className="space-y-6">
      <form action={connectAction} className="space-y-3">
        <button className="wp-button-secondary" disabled={!configured || busy}>
          {connecting ? 'Connecting…' : connected ? 'Reconnect Google account' : 'Connect Google account'}
        </button>
        {!configured && (
          <p className="text-xs text-[#626b66]">
            Google OAuth is not configured on this server. Your organization’s emails automatically use WorkPulse-managed delivery instead.
          </p>
        )}
        {connect.error && <p role="alert" className="wp-alert-danger">{connect.error}</p>}
      </form>
      {connected && (
        <>
          <form action={testAction} className="space-y-3">
            <label className="wp-label block">
              Test Gmail OAuth recipient
              <input
                className="wp-input mt-2"
                type="email"
                name="recipient"
                required
                maxLength={254}
                autoComplete="email"
                autoCapitalize="none"
                placeholder="you@example.com"
                aria-describedby="test-recipient-help"
              />
            </label>
            <p id="test-recipient-help" className="text-sm text-[var(--wp-text-muted)]">
              Enter an inbox you can check to verify your connected Google account.
            </p>
            <button className="wp-button-secondary" disabled={!configured || busy}>
              {testing ? 'Sending…' : 'Send Gmail OAuth test'}
            </button>
            {test.error && <p role="alert" className="wp-alert-danger">{test.error}</p>}
            {test.success && <p role="status" className="text-sm font-medium text-emerald-800">{test.success}</p>}
          </form>
          <form action={disconnectAction} className="space-y-3">
            <label className="flex gap-2 text-sm text-[#282934]">
              <input type="checkbox" name="confirmed" value="yes" required />
              I confirm that outgoing emails will revert to WorkPulse-managed delivery.
            </label>
            <button className="wp-button-secondary" disabled={busy}>
              {disconnecting ? 'Disconnecting…' : 'Disconnect Google account'}
            </button>
          </form>
        </>
      )}
      {disconnect.error && <p role="alert" className="wp-alert-danger">{disconnect.error}</p>}
      {disconnect.success && <p role="status" className="text-sm font-medium text-emerald-800">{disconnect.success}</p>}
    </div>
  );
}

export function SagaRecruitmentSenderControls({ active, canActivate }: { active: boolean; canActivate: boolean }) {
  const [state, action, pending] = useActionState(sagaRecruitmentSenderAction, {});
  return (
    <form action={action} className="space-y-3 border-t border-slate-200 pt-5">
      <input type="hidden" name="sender" value={active ? 'LEGACY' : 'GMAIL'} />
      <label className="flex gap-2 text-sm text-[#282934]">
        <input type="checkbox" name="confirmed" value="yes" required />
        {active
          ? 'I confirm reverting SAGA recruitment to its existing sender.'
          : 'I confirm using the successfully tested Gmail account for SAGA recruitment.'}
      </label>
      <button className="wp-button-secondary" disabled={pending || (!active && !canActivate)}>
        {pending ? 'Updating sender…' : active ? 'Use existing SAGA sender' : 'Activate Gmail for recruitment'}
      </button>
      {state.error && <p role="alert" className="wp-alert-danger">{state.error}</p>}
      {state.success && <p role="status" className="text-sm font-medium text-emerald-800">{state.success}</p>}
    </form>
  );
}
