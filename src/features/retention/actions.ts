'use server';
import { revalidatePath } from 'next/cache';
import { requireBackOfficeContext } from '@/lib/auth/guards';
import { categories } from './domain';
import { recordReview, savePolicy } from './service';
export type RetentionActionState = { error?: string; success?: string };
function failure(error: unknown): RetentionActionState {
  const code = error instanceof Error ? error.message : '';
  const messages: Record<string, string> = {
    FORBIDDEN: 'Only HR and organization administrators can manage retention.',
    STALE_POLICY: 'The policy changed. Reload this page before saving.',
    STALE_REVIEW: 'This record was reviewed or protected by someone else. Reload before saving.',
    NEW_NOTICE_VERSION_REQUIRED: 'Use a new notice version when changing the notice text.',
    NOTICE_VERSION_ALREADY_USED: 'That notice version has already been published. Choose a new version.',
    RECORD_NOT_FOUND: 'Record not found in your organization.',
  };
  return { error: messages[code] || 'Unable to save. Check all fields and your access, then retry.' };
}
export async function saveRetentionPolicyAction(_previous: RetentionActionState, form: FormData): Promise<RetentionActionState> {
  try {
    const actor = await requireBackOfficeContext();
    await savePolicy(actor, {
      expectedVersion: Number(form.get('expectedVersion')),
      noticeVersion: String(form.get('noticeVersion') || ''), noticeBody: String(form.get('noticeBody') || ''),
      periods: Object.fromEntries(categories.map(key => {
        const amount = Number(form.get(key));
        const unit = form.get(key + 'Unit');
        return [key, unit === null ? amount : { amount, unit }];
      })),
      approvalReference: String(form.get('approvalReference') || ''), approved: form.get('approved') === 'approved',
    });
    revalidatePath('/dashboard/settings/retention');
    revalidatePath('/careers', 'layout');
    return { success: 'Policy and notice published. Approval recorded in audit history.' };
  } catch (error) { return failure(error); }
}
export async function recordRetentionReviewAction(_previous: RetentionActionState, form: FormData): Promise<RetentionActionState> {
  try {
    const actor = await requireBackOfficeContext();
    await recordReview(actor, {
      targetType: String(form.get('targetType')), targetId: String(form.get('targetId') || ''),
      action: String(form.get('operation')), reason: String(form.get('reason') || ''),
      legalHold: form.get('legalHold') === 'on', mandatoryPreservation: form.get('mandatoryPreservation') === 'on',
      expectedEventId: String(form.get('expectedEventId') || ''),
    });
    revalidatePath('/dashboard/settings/retention');
    return { success: 'Review history updated. Records remain preserved and in the review queue.' };
  } catch (error) { return failure(error); }
}
