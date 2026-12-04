'use server';

import { randomBytes } from 'node:crypto';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/db/prisma';
import { requireRegistrationHost } from './host';
import { isActivationTokenFormatValid } from '@/features/employee-self-service/activation';
import { RegistrationError, registerCompany, resendCompanyVerification, verifyCompanyRegistration } from './service';
import { OrganizationOnboardingError } from '@/features/platform-admin/onboarding';
import { companyRegistrationForm, type RegistrationState } from './schema';
import { deliverableEmail } from '@/lib/email/delivery-policy';
import { ApplicationError, sessionCookie, sessionSeconds } from '@/features/organization-onboarding/drafts';
import { publicOrigin } from '@/lib/tenant/host';
import { auditRegistration, registrationClientIp, registrationRequestGate, type RegistrationOperation } from './security';

const cookieName = process.env.NODE_ENV === 'production' ? '__Host-workpulse_registration' : 'workpulse_registration';
function failure(error: unknown): RegistrationState {
  if (error instanceof RegistrationError) return { error: error.message, retryAt: error.retryAt };
  return { error: error instanceof OrganizationOnboardingError || error instanceof ApplicationError ? error.message : 'We could not complete your request. Please try again shortly.' };
}
async function browserProof(create: boolean) {
  const jar = await cookies();
  const previous = jar.get(cookieName)?.value;
  if (previous && isActivationTokenFormatValid(previous) && !create) return previous;
  if (!create) return '';
  const proof = previous && isActivationTokenFormatValid(previous) ? previous : randomBytes(32).toString('base64url');
  jar.set(cookieName, proof, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: 24 * 60 * 60 });
  return proof;
}

async function guard(form: FormData, operation: RegistrationOperation) {
  await requireRegistrationHost();
  const hostname = new URL(publicOrigin()).hostname;
  const ip = registrationClientIp(await headers(), hostname);
  const rawEmail = form.get('email');
  const email = typeof rawEmail === 'string' && rawEmail.length <= 254 ? rawEmail : undefined;
  if (!ip) return { error: 'Registration is temporarily unavailable.' };
  try {
    const category = await registrationRequestGate(prisma, { operation, ip, hostname, email, token: form.get('turnstileToken') });
    if (category === 'RATE_LIMITED') return { error: 'Too many attempts. Please try again later.' };
    if (category === 'CAPTCHA_UNAVAILABLE') return { error: 'The security check is temporarily unavailable. Try again shortly.' };
    if (category) return { error: 'Complete a fresh security check and try again.' };
    return { ip, email };
  } catch { return { error: 'Registration is temporarily unavailable.' }; }
}

async function audit(ip: string, email: string | undefined, operation: RegistrationOperation,
  category: Parameters<typeof auditRegistration>[1]['category']) {
  await auditRegistration(prisma, { ip, email, category, operation }).catch(() => {});
}

export async function registerCompanyAction(_state: RegistrationState, form: FormData): Promise<RegistrationState> {
  const request = await guard(form, 'signup');
  if (!request.ip) return { error: request.error };
  const input = companyRegistrationForm.safeParse(Object.fromEntries(form));
  if (!input.success) {
    await audit(request.ip, request.email, 'signup', 'INVALID_INPUT');
    return { fields: input.error.flatten().fieldErrors };
  }
  const { email } = input.data;
  if (!deliverableEmail.safeParse(email).success) return { fields: { email: ['Enter a real work email address.'] } };
  let retryAt: number | undefined;
  try {
    const result = await registerCompany(prisma, input.data, await browserProof(true));
    if (!result.success) {
      await audit(request.ip, email, 'signup', 'DUPLICATE_APPLICATION');
      return result;
    }
    retryAt = result.retryAt;
  } catch (error) {
    if (error instanceof RegistrationError && (error.code === 'RATE_LIMITED' || error.code === 'SLUG_IN_USE')) {
      await audit(request.ip, email, 'signup', error.code === 'RATE_LIMITED' ? 'RATE_LIMITED' : 'DUPLICATE_APPLICATION');
    }
    if (error instanceof RegistrationError && error.code === 'SLUG_IN_USE') return { fields: { companyName: [error.message] } };
    if (error instanceof RegistrationError && error.code === 'INVALID_PASSWORD') return { fields: { password: [error.message] } };
    return { ...failure(error), ...(error instanceof RegistrationError && error.code === 'DELIVERY_FAILED' ? { email } : {}) };
  }
  await audit(request.ip, email, 'signup', 'VERIFICATION_SENT');
  redirect('/register/verify#email=' + encodeURIComponent(email) + '&retryAt=' + String(retryAt ?? 0));
}

export async function resendCompanyVerificationAction(_state: RegistrationState, form: FormData): Promise<RegistrationState> {
  const request = await guard(form, 'resend');
  if (!request.ip) return { error: request.error };
  try {
    const result = await resendCompanyVerification(prisma, request.email ?? '', await browserProof(false), undefined, String(form.get('registrationPassword') ?? ''));
    await audit(request.ip, request.email, 'resend', result.success ? 'VERIFICATION_SENT' : 'VERIFICATION_REJECTED');
    return result;
  } catch (error) {
    await audit(request.ip, request.email, 'resend', error instanceof RegistrationError && error.code === 'RATE_LIMITED' ? 'RATE_LIMITED' : 'VERIFICATION_REJECTED');
    return failure(error);
  }
}

export async function verifyCompanyRegistrationAction(_state: RegistrationState, form: FormData): Promise<RegistrationState> {
  const request = await guard(form, 'verify');
  if (!request.ip) return { error: request.error };
  let session: string;
  try { ({ session } = await verifyCompanyRegistration(prisma, String(form.get('token') || form.get('code') || ''), await browserProof(false), String(form.get('registrationPassword') ?? ''), form.get('token') ? '' : String(form.get('email') ?? ''))); }
  catch (error) {
    await audit(request.ip, request.email, 'verify', error instanceof RegistrationError && error.code === 'RATE_LIMITED' ? 'RATE_LIMITED' : 'VERIFICATION_REJECTED');
    return failure(error);
  }
  await audit(request.ip, request.email, 'verify', 'EMAIL_VERIFIED');
  (await cookies()).set(sessionCookie, session, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'strict', path: '/', maxAge: sessionSeconds });
  redirect('/register/onboarding');
}
