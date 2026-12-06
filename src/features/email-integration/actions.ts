'use server';
import { randomBytes } from 'node:crypto';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/db/prisma';
import { requireEmailAdministrator } from './authorization';
import { beginConnection, bridgeConnection, authorizeConnection, disconnectConnection, testConnection, setSagaRecruitmentSender } from './service';
import {
  clearReplyToEmail,
  requestReplyToVerification,
  sendManagedTestEmail,
  updateSenderDisplayName,
  verifyReplyToCode,
} from './managed-settings';
import { EmailIntegrationError } from './google';
import { emailMessage } from './messages';
import { requestAuthority, publicOrigin } from '@/lib/tenant/host';
import { requestWorkspacePath } from '@/lib/tenant/server';

export type EmailFormState = { error?: string; success?: string };
const settings = '/dashboard/settings/email-integration';
function failure(error: unknown) { return { error: emailMessage(error instanceof EmailIntegrationError ? error.code : 'FAILED') }; }
export async function connectEmailAction(): Promise<EmailFormState> {
  let url: string;
  try {
    const actor = await requireEmailAdministrator(), proof = randomBytes(32).toString('base64url');
    const workspacePath = await requestWorkspacePath(settings);
    const workspacePrefix = workspacePath.startsWith('/saga/') ? '/saga' : (workspacePath.match(/^\/w\/[a-z0-9-]+(?=\/)/)?.[0] || '');
    const origin = new URL(publicOrigin()).protocol + '//' + requestAuthority(await headers()) + workspacePrefix;
    ({ url } = await beginConnection(prisma, actor, proof, origin));
    // SAGA uses a path workspace on the same public origin. Advance its
    // state in the initiating POST to avoid replaying the one-time /start URL.
    if (workspacePrefix) {
      const state = new URL(url).searchParams.get('state');
      if (!state) throw new EmailIntegrationError('INVALID_OAUTH_STATE');
      const publicProof = randomBytes(32).toString('base64url');
      await bridgeConnection(prisma, state, publicProof);
      url = await authorizeConnection(prisma, actor, state, proof);
      (await cookies()).set(process.env.NODE_ENV === 'production' ? '__Host-workpulse_email_public' : 'workpulse_email_public', publicProof, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: 600 });
    }
    (await cookies()).set(process.env.NODE_ENV === 'production' ? '__Host-workpulse_email_tenant' : 'workpulse_email_tenant', proof, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: 600 });
  } catch (error) { return failure(error); }
  redirect(url);
}
export async function testEmailAction(_state: EmailFormState, form: FormData): Promise<EmailFormState> {
  try {
    const result = await testConnection(prisma, await requireEmailAdministrator(), form.get('recipient'));
    revalidatePath(settings);
    return result.success ? { success: `Test email submitted to Gmail for ${result.recipient}. Check that inbox to confirm delivery.` } : { error: emailMessage(result.code) };
  } catch (error) { return failure(error); }
}
export async function disconnectEmailAction(_state: EmailFormState, form: FormData): Promise<EmailFormState> {
  try {
    const actor = await requireEmailAdministrator();
    if (form.get('confirmed') !== 'yes') return { error: 'Confirm that you want to disconnect this account.' };
    const result = await disconnectConnection(prisma, actor);
    revalidatePath(settings);
    return { success: result.revoked ? 'Gmail disconnected. Stored authorization was removed.' : 'Gmail disconnected locally and stored authorization removed. Google revocation could not be confirmed; remove WorkPulse access in your Google account’s security settings.' };
  } catch (error) { return failure(error); }
}

export async function sagaRecruitmentSenderAction(_state: EmailFormState, form: FormData): Promise<EmailFormState> {
  try {
    const actor = await requireEmailAdministrator();
    if (form.get('confirmed') !== 'yes') return { error: 'Confirm the recruitment sender change.' };
    const sender = form.get('sender');
    if (sender !== 'GMAIL' && sender !== 'LEGACY') return { error: 'Choose a valid recruitment sender.' };
    await setSagaRecruitmentSender(prisma, actor, sender === 'GMAIL');
    revalidatePath(settings);
    return { success: sender === 'GMAIL' ? 'SAGA recruitment now uses its tested Gmail connection. Platform emails are unchanged.' : 'SAGA recruitment now uses its existing legacy sender. The Gmail connection remains available.' };
  } catch (error) { return failure(error); }
}

export async function updateSenderDisplayNameAction(_state: EmailFormState, form: FormData): Promise<EmailFormState> {
  try {
    const actor = await requireEmailAdministrator();
    const res = await updateSenderDisplayName(prisma, actor, form.get('senderDisplayName'));
    if (!res.ok) return { error: res.error };
    revalidatePath(settings);
    return { success: 'Sender display name updated.' };
  } catch (error) { return failure(error); }
}

export async function requestReplyToVerificationAction(_state: EmailFormState, form: FormData): Promise<EmailFormState> {
  try {
    const actor = await requireEmailAdministrator();
    const res = await requestReplyToVerification(prisma, actor, form.get('replyToEmail'));
    revalidatePath(settings);
    if (!res.ok) return { error: res.error };
    return { success: `Verification code sent to ${res.pendingEmail}. Enter the 6-digit code below to activate this reply-to address.` };
  } catch (error) { return failure(error); }
}

export async function verifyReplyToCodeAction(_state: EmailFormState, form: FormData): Promise<EmailFormState> {
  try {
    const actor = await requireEmailAdministrator();
    const res = await verifyReplyToCode(prisma, actor, form.get('code'));
    revalidatePath(settings);
    if (!res.ok) return { error: res.error };
    return { success: `Reply-to address ${res.replyToEmail} is now verified and active.` };
  } catch (error) { return failure(error); }
}

export async function clearReplyToEmailAction(): Promise<EmailFormState> {
  try {
    const actor = await requireEmailAdministrator();
    await clearReplyToEmail(prisma, actor);
    revalidatePath(settings);
    return { success: 'Organization reply-to address removed.' };
  } catch (error) { return failure(error); }
}

export async function sendManagedTestEmailAction(_state: EmailFormState, form: FormData): Promise<EmailFormState> {
  try {
    const actor = await requireEmailAdministrator();
    const res = await sendManagedTestEmail(prisma, actor, form.get('recipient'));
    revalidatePath(settings);
    if (!res.success) return { error: res.warning || emailMessage(res.code) };
    return { success: `Test email sent to ${res.recipient}. Check that inbox to confirm delivery and branding.` };
  } catch (error) { return failure(error); }
}
