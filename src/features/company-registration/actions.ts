'use server';

import { randomBytes } from 'node:crypto';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/db/prisma';
import { requireRegistrationHost } from './host';
import { isActivationTokenFormatValid } from '@/features/employee-self-service/activation';
import { RegistrationError, registerCompany, resendCompanyVerification, verifyCompanyRegistration } from './service';
import { OrganizationOnboardingError } from '@/features/platform-admin/onboarding';
import { companyRegistrationForm, type RegistrationState } from './schema';
import { deliverableEmail } from '@/lib/email/delivery-policy';
import { sessionCookie, sessionSeconds } from '@/features/organization-onboarding/drafts';

const cookieName = process.env.NODE_ENV === 'production' ? '__Host-workpulse_registration' : 'workpulse_registration';
function failure(error: unknown): RegistrationState {
  return { error: error instanceof RegistrationError || error instanceof OrganizationOnboardingError ? error.message : 'We could not complete your request. Please try again shortly.' };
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

export async function registerCompanyAction(_state: RegistrationState, form: FormData): Promise<RegistrationState> {
  await requireRegistrationHost();
  const input = companyRegistrationForm.safeParse(Object.fromEntries(form));
  if (!input.success) return { fields: input.error.flatten().fieldErrors };
  const { email } = input.data;
  if (!deliverableEmail.safeParse(email).success) return { fields: { email: ['Enter a real work email address.'] } };
  try {
    const result = await registerCompany(prisma, input.data, await browserProof(true));
    if (!result.success) return result;
  } catch (error) {
    if (error instanceof RegistrationError && error.code === 'SLUG_IN_USE') return { fields: { companyName: [error.message] } };
    if (error instanceof RegistrationError && error.code === 'INVALID_PASSWORD') return { fields: { password: [error.message] } };
    return { ...failure(error), ...(error instanceof RegistrationError && error.code === 'DELIVERY_FAILED' ? { email } : {}) };
  }
  redirect('/register/verify#email=' + encodeURIComponent(email));
}

export async function resendCompanyVerificationAction(_state: RegistrationState, form: FormData): Promise<RegistrationState> {
  await requireRegistrationHost();
  try { return await resendCompanyVerification(prisma, String(form.get('email') ?? ''), await browserProof(false), undefined, String(form.get('registrationPassword') ?? '')); }
  catch (error) { return failure(error); }
}

export async function verifyCompanyRegistrationAction(_state: RegistrationState, form: FormData): Promise<RegistrationState> {
  await requireRegistrationHost();
  let session: string;
  try { ({ session } = await verifyCompanyRegistration(prisma, String(form.get('token') || form.get('code') || ''), await browserProof(false), String(form.get('registrationPassword') ?? ''), form.get('token') ? '' : String(form.get('email') ?? ''))); }
  catch (error) { return failure(error); }
  (await cookies()).set(sessionCookie, session, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: sessionSeconds });
  redirect('/register/onboarding');
}
