'use client';

import { startTransition, useActionState, useRef, useState } from 'react';
import { saveRetentionPolicyAction } from './actions';
import { categories, durationUnits, labels, retentionDuration, type Category, type Periods } from './domain';

const starts: Record<Category, string> = {
  rejectedWithdrawn: 'Starts when the application is rejected or withdrawn.',
  closedApplications: 'Starts when the job closes or the application is archived.',
  activeEmployees: 'Starts at the latest status change, or record creation. Review only.',
  separatedEmployees: 'Starts on the effective date of a completed separation.',
  hiredApplications: 'Starts after completed separation. Keep records while employment continues or separation is unresolved.',
};

export function PolicyEditor({ periods, version, noticeVersion, noticeBody, draftKey }: {
  periods: Periods; version: number; noticeVersion: string; noticeBody: string; draftKey: string;
}) {
  const form = useRef<HTMLFormElement>(null);
  const [review, setReview] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [state, publish, pending] = useActionState(saveRetentionPolicyAction, {});
  const fields = [...categories.flatMap(category => [category, category + 'Unit']), 'noticeVersion', 'noticeBody'];
  function draft(load: boolean) {
    if (!form.current) return;
    try {
      if (load) {
        const saved = window.localStorage.getItem(draftKey);
        if (!saved) { setFeedback('No draft saved in this browser for this revision.'); return; }
        const values: Record<string, string> = JSON.parse(saved);
        for (const name of fields) {
          const field = form.current.elements.namedItem(name);
          if ((field instanceof HTMLInputElement || field instanceof HTMLSelectElement || field instanceof HTMLTextAreaElement)
            && typeof values[name] === 'string') field.value = values[name];
        }
      } else {
        const values = new FormData(form.current);
        window.localStorage.setItem(draftKey, JSON.stringify(Object.fromEntries(fields.map(name => [name, values.get(name)]))));
      }
      setReview(false);
      setFeedback(load ? 'Draft loaded for editing.' : 'Draft saved in this browser. The published policy is unchanged.');
    } catch { setFeedback('Draft storage is unavailable in this browser.'); }
  }
  return <form ref={form} className="space-y-6" onSubmit={event => {
    event.preventDefault();
    if (!review || pending) return;
    const values = new FormData(event.currentTarget);
    startTransition(() => publish(values));
  }}>
    <input type="hidden" name="expectedVersion" value={version} />
    <fieldset disabled={pending} className="space-y-6">
      <section className="wp-card space-y-4 p-5" aria-labelledby="retention-periods">
        <h2 id="retention-periods" className="text-lg font-bold">Retention review periods</h2>
        <p className="text-sm">Dates use calendar days, months, or years in UTC. Shorter months use their last day. Missing dates need manual review.</p>
        <div className="grid gap-5 md:grid-cols-2">{categories.map(category => {
          const { amount, unit } = retentionDuration(periods[category]);
          return <div key={category} className="space-y-1">
            <label htmlFor={category} className="text-sm font-semibold">{labels[category]}</label>
            <p id={category + '-help'} className="text-xs">{starts[category]}</p>
            <div className="grid grid-cols-[1fr_1fr] gap-2">
              <input id={category} name={category} aria-describedby={category + '-help'} className="wp-input w-full" type="number" min={1} max={36525} required defaultValue={amount} />
              <select aria-label={labels[category] + ' unit'} name={category + 'Unit'} className="wp-input w-full" defaultValue={unit}>
                {durationUnits.map(option => <option key={option} value={option}>{option[0].toUpperCase() + option.slice(1)}</option>)}
              </select>
            </div>
          </div>;
        })}</div>
      </section>
      <section className="wp-card space-y-4 p-5" aria-labelledby="retention-notice">
        <h2 id="retention-notice" className="text-lg font-bold">Public privacy notice</h2>
        <label className="block space-y-1 text-sm"><span>Privacy notice version</span><input className="wp-input w-full" name="noticeVersion" maxLength={80} required defaultValue={noticeVersion} /></label>
        <label className="block space-y-1 text-sm"><span>Complete organization Data Privacy Notice</span><textarea className="wp-input w-full" name="noticeBody" rows={10} minLength={100} maxLength={20000} required defaultValue={noticeBody} /></label>
        <p className="text-xs">Use a new version when the text changes. Confirm the privacy contact, purposes, grounds, recipients, transfers, rights and preservation rules before publication.</p>
      </section>
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className="wp-button-secondary" onClick={() => draft(true)}>Load Draft</button>
        <button type="button" className="wp-button-secondary" onClick={() => draft(false)}>Save Draft</button>
        <button type="button" className="wp-button-primary" aria-expanded={review} onClick={() => setReview(!review)}>Review &amp; Publish</button>
      </div>
      {review && <section className="wp-card space-y-4 p-5" aria-labelledby="retention-approval">
        <h2 id="retention-approval" className="text-lg font-bold">Policy approval</h2>
        <p className="text-sm">Review the periods and notice above against the organization’s approved policy before publishing.</p>
        <label className="block space-y-1 text-sm"><span>Organization approval reference and reason</span><textarea className="wp-input w-full" name="approvalReference" rows={2} minLength={10} maxLength={2000} required /></label>
        <label className="block text-sm"><input name="approved" type="checkbox" value="approved" required /> I confirm organization approval of these settings and this notice for publication.</label>
        <button type="submit" className="wp-button-primary">{pending ? 'Publishing…' : 'Approve and publish policy'}</button>
      </section>}
    </fieldset>
    {feedback && <p role="status" className="text-sm">{feedback}</p>}
    {state.error && <p role="alert" className="text-sm text-red-700">{state.error}</p>}
    {state.success && <p role="status" className="text-sm text-green-700">{state.success}</p>}
  </form>;
}
