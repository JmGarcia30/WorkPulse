import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { requireBackOfficeContext } from '@/lib/auth/guards';
import { WorkspacePanel } from '@/components/ui/Workspace';
import { TenantLink } from '@/components/ui/TenantLink';
import { categories, labels, proposedPeriods, periodsSchema, canManageRetention } from '@/features/retention/domain';
import { proposedNotice } from '@/features/retention/notice';
import { retentionDashboard, PAGE_SIZE } from '@/features/retention/read-model';
import { RetentionActionForm } from '@/features/retention/ActionForm';
import { saveRetentionPolicyAction, recordRetentionReviewAction } from '@/features/retention/actions';

const inputClass = 'wp-input w-full';
export default async function RetentionPage({ searchParams }: { searchParams: Promise<{ after?: string; employeeAfter?: string; auditAfter?: string; view?: string }> }) {
  await connection();
  const actor = await requireBackOfficeContext();
  if (!canManageRetention(actor.role)) notFound();
  const query = await searchParams;
  const clean = (value: unknown) => typeof value === 'string' && value.length <= 200 ? value : '';
  const after = clean(query.after), employeeAfter = clean(query.employeeAfter), auditAfter = clean(query.auditAfter);
  const data = await retentionDashboard(actor, after, employeeAfter, auditAfter);
  const { policy, organization } = data;
  const periods = policy ? periodsSchema.parse(policy.periods) : proposedPeriods;
  const visible = data.rows.filter(row => query.view === 'due' ? row.status.startsWith('Review required') : query.view === 'approaching' ? row.status.startsWith('Approaching') : true);
  const link = (changes: Record<string, string>) => '/dashboard/settings/retention?' + new URLSearchParams({ after, employeeAfter, auditAfter, view: clean(query.view), ...changes }).toString();
  return <div className="space-y-6 max-w-5xl">
    <header className="space-y-2"><p className="wp-eyebrow">HR / Organization settings</p><h1 className="wp-page-title">Data Retention</h1><p className="text-sm text-[var(--wp-text-muted)]">Configure review periods and preserve records while disposal remains subject to a separate approved workflow.</p></header>
    <TenantLink href="/dashboard/organization" className="text-sm underline">Organization Settings</TenantLink>
    <div className="wp-card p-5 space-y-2 text-sm"><strong>Review only - no automatic deletion or anonymization</strong><p>Active employees are always preserved. Employment, payroll, statutory records, legal holds, shared applicant identities and associated uploads require assessment before any future disposal. A review note never clears this queue.</p><p>Proposed settings and draft wording are starting points for organization and legal review. They are not a statement of legal compliance.</p></div>
    <WorkspacePanel title="Organization policy and public privacy notice" description={policy ? 'Approved policy revision ' + policy.version + ' | ' + policy.approvedAt.toISOString() : 'No approved policy. Proposed settings below are inactive; approve a notice before accepting new applications.'}>
      <RetentionActionForm key={policy?.version ?? 0} action={saveRetentionPolicyAction} label="Approve and publish policy">
        <input type="hidden" name="expectedVersion" value={policy?.version ?? 0} />
        <div className="grid gap-4 sm:grid-cols-2">{categories.map(category => <label key={category} className="block text-sm space-y-1"><span>{labels[category]} - calendar months</span><input className={inputClass} name={category} type="number" min={1} max={1200} required defaultValue={periods[category]} /></label>)}</div>
        <p className="text-xs text-[var(--wp-text-muted)]">Anchors: rejected/withdrawn status event; job closure/archive event for other closed applications; employee creation/latest status event for active review; completed separation effective date for separated employees and employment-linked recruitment. Missing dates require manual review. Employment-linked recruitment has no expiry while employment continues or separation is unresolved. Calendar months are calculated in UTC, clamped to month end.</p>
        <label className="block text-sm space-y-1"><span>Privacy notice version (change when notice text changes)</span><input className={inputClass} name="noticeVersion" maxLength={80} required defaultValue={policy?.noticeVersion ?? '1.0'} /></label>
        <label className="block text-sm space-y-1"><span>Complete organization Data Privacy Notice</span><textarea className={inputClass} name="noticeBody" rows={12} minLength={100} maxLength={20000} required defaultValue={policy?.noticeBody ?? proposedNotice(organization.name, organization.contactEmail)} /></label>
        <p className="text-xs text-[var(--wp-text-muted)]">Confirm the privacy contact, purposes, processing grounds, recipients, transfers, rights procedure and record-specific preservation rules. Add any necessary optional processing consent as a separate workflow before using it.</p>
        <label className="block text-sm space-y-1"><span>Organization approval / review reference and reason</span><textarea className={inputClass} name="approvalReference" rows={2} minLength={10} maxLength={2000} required /></label>
        <label className="block text-sm"><input name="approved" type="checkbox" value="approved" required /> I confirm organization approval of these settings and this notice for publication.</label>
      </RetentionActionForm>
    </WorkspacePanel>
    <WorkspacePanel title="Retention review queue" description={'Showing up to ' + PAGE_SIZE + ' applications and ' + PAGE_SIZE + ' employees per page. Filters and counts apply to this page. Continue through all pages to review the organization.'}>
      <nav aria-label="Review filters" className="flex flex-wrap gap-4 text-sm mb-4"><TenantLink className="underline" href={link({ view: '' })}>All ({data.rows.length})</TenantLink><TenantLink className="underline" href={link({ view: 'due' })}>Requiring review ({data.rows.filter(row => row.status.startsWith('Review required')).length})</TenantLink><TenantLink className="underline" href={link({ view: 'approaching' })}>Approaching ({data.rows.filter(row => row.status.startsWith('Approaching')).length})</TenantLink></nav>
      <div className="space-y-3">{visible.length === 0 && <p className="text-sm">No matching records on this page.</p>}{visible.map(row => {
        const ownEvents = data.events.filter(event => event.targetType === row.type && event.targetId === row.id);
        const protection = ownEvents.find(event => event.action === 'PROTECTION_UPDATED');
        const snapshot = protection?.snapshot as { legalHold?: boolean; mandatoryPreservation?: boolean } | undefined;
        const linkedProtections = row.linkedIds.flatMap(id => {
          const event = data.events.find(event => event.targetId === id && event.targetType !== row.type && event.action === 'PROTECTION_UPDATED');
          const state = event?.snapshot as { legalHold?: boolean; mandatoryPreservation?: boolean } | undefined;
          return state?.legalHold || state?.mandatoryPreservation ? [id] : [];
        });
        return <details key={row.type + row.id} className="rounded-lg border border-[var(--wp-border)] p-4 text-sm">
          <summary className="cursor-pointer font-medium">{row.name} | {labels[row.category]} | {row.status}{snapshot?.legalHold ? ' | Legal hold' : ''}{snapshot?.mandatoryPreservation ? ' | Mandatory preservation' : ''}{linkedProtections.length ? ' | Linked record protected' : ''}</summary>
          <div className="mt-4 space-y-4">
            <p>Review date: {row.dueAt?.toISOString().slice(0, 10) ?? 'Not calculated'} | Lifecycle date: {row.anchor?.toISOString().slice(0, 10) ?? 'Requires verification'}</p>
            <p>Record: {row.id} | {row.acknowledgment}{row.type === 'APPLICATION' ? ' | Document/checklist references: ' + row.documents + ' (may reference the same upload)' : ''}</p>
            {row.safeguards.map(text => <p key={text} className="text-[var(--wp-text-muted)]">{text}</p>)}
            {row.linkedIds.length > 0 && <p>Linked records: {row.linkedIds.join(', ')}</p>}
            {protection && <p>Latest preservation decision: {protection.reason} | {protection.createdAt.toISOString()}</p>}
            {linkedProtections.length > 0 && <p>Linked record hold / mandatory preservation applies: {linkedProtections.join(', ')}. Changing this record&apos;s flags does not release a linked hold.</p>}
            <RetentionActionForm key={ownEvents[0]?.id ?? row.id} action={recordRetentionReviewAction} label="Record review decision">
              <input type="hidden" name="targetType" value={row.type} /><input type="hidden" name="targetId" value={row.id} /><input type="hidden" name="expectedEventId" value={ownEvents[0]?.id ?? ''} />
              <label className="block space-y-1"><span>Review action</span><select name="operation" className={inputClass}><option value="REVIEW_RECORDED">Record review - retain in queue</option><option value="PROTECTION_UPDATED">Update legal hold / mandatory preservation</option></select></label>
              <label className="block"><input name="legalHold" type="checkbox" defaultChecked={snapshot?.legalHold === true} /> Legal hold</label><label className="block"><input name="mandatoryPreservation" type="checkbox" defaultChecked={snapshot?.mandatoryPreservation === true} /> Mandatory preservation</label>
              <p className="text-xs">Flags change only with the preservation action. Releasing flags requires a reason and is audited. Built-in employment and statutory safeguards continue to apply.</p>
              <label className="block space-y-1"><span>Review outcome or preservation basis / release authority</span><textarea className={inputClass} name="reason" minLength={10} maxLength={2000} required rows={2} /></label>
            </RetentionActionForm>
          </div>
        </details>;
      })}</div>
      <nav aria-label="Record pages" className="mt-4 flex gap-4 text-sm"><TenantLink href={link({ after: '', employeeAfter: '' })} className="underline">First records</TenantLink>{data.nextApplication && <TenantLink href={link({ after: data.nextApplication })} className="underline">Next applications</TenantLink>}{data.nextEmployee && <TenantLink href={link({ employeeAfter: data.nextEmployee })} className="underline">Next employees</TenantLink>}</nav>
    </WorkspacePanel>
    <WorkspacePanel title="Policy and review audit history" description="Policy approvals include before and after snapshots. Reviews and preservation changes are appended with actor, time, reason and policy revision.">
      <div className="space-y-3 text-sm">{data.audits.length === 0 && <p>No retention changes recorded.</p>}{data.audits.map(event => <details key={event.id} className="rounded-lg border border-[var(--wp-border)] p-3"><summary>{event.createdAt.toISOString()} | {event.action} | {event.actor.name} | policy {event.policyVersion ?? 'unconfigured'}</summary><p className="mt-2 whitespace-pre-wrap">{event.reason}</p><p>{event.targetType}: {event.targetId}</p><pre className="mt-2 overflow-auto whitespace-pre-wrap text-xs">{JSON.stringify(event.snapshot, null, 2)}</pre></details>)}</div>
      <nav aria-label="Audit pages" className="mt-4 flex gap-4 text-sm"><TenantLink href={link({ auditAfter: '' })} className="underline">Latest history</TenantLink>{data.nextAudit && <TenantLink href={link({ auditAfter: data.nextAudit })} className="underline">Older history</TenantLink>}</nav>
    </WorkspacePanel>
  </div>;
}
