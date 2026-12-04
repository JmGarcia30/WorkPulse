import 'server-only';
import { isCompromisedPassword as screenPassword } from '@/lib/auth/password-screening';
import { fitsPasswordLimit } from '@/lib/auth/password-policy';
import { hash, compare } from 'bcryptjs';
import { Prisma, PrismaClient } from '@prisma/client';
import { hashActivationToken, isActivationTokenFormatValid } from '@/features/employee-self-service/activation';
import { workspaceActivationOrigin } from '@/features/platform-admin/onboarding';
import { canResumeApplication, openApplication } from '@/features/organization-onboarding/drafts';
import { consumeAuthenticationAttempt } from '@/features/platform-admin/service';
import { platformEmail } from '@/features/platform-admin/credentials';
import { parsePlatformHost, publicOrigin } from '@/lib/tenant/host';
import { sendCompanyRegistrationVerificationEmail } from '@/lib/email';
import { companyRegistration, companySlugBase, type RegistrationInput, type RegistrationState } from './schema';
import { issueRegistrationOtp, matchesRegistrationOtp } from './otp';

export class RegistrationError extends Error {
  constructor(public readonly code: string, message: string, public readonly retryAt?: number) { super(message); }
}
function fail(code: string, message: string): never { throw new RegistrationError(code, message); }
type Sender = typeof sendCompanyRegistrationVerificationEmail;
const options = { maxWait: 10000, timeout: 20000 };
const resendCooldownMs = 60_000;
const pendingMessage = 'Check your email for your six-digit code.';

export async function isCompromisedPassword(password: string) {
  try { return await screenPassword(password); }
  catch { return fail('PASSWORD_CHECK_UNAVAILABLE', 'Password screening is temporarily unavailable. Please try again shortly.'); }
}

function verificationOrigin() {
  workspaceActivationOrigin('registration-check');
  let url: URL;
  try { url = new URL(publicOrigin()); } catch { return fail('SETUP_REQUIRED', 'Company registration is not configured. Please try again later.'); }
  if (parsePlatformHost(url.host).kind !== 'public' || url.pathname !== '/' || url.search || url.hash || url.username || url.password || (url.protocol !== 'https:' && !(url.hostname === 'localhost' && url.protocol === 'http:'))) {
    fail('SETUP_REQUIRED', 'Company registration is not configured. Please try again later.');
  }
  return url.origin;
}

async function budget(db: PrismaClient, purpose: 'submit' | 'verify', identity: string) {
  // Commit budgets independently: failed validation/verification cannot roll them back.
  const allowed = await db.$transaction(async tx => {
    const prefix = 'company-registration:' + purpose + ':';
    if (!await consumeAuthenticationAttempt(tx, prefix + identity, purpose === 'submit' ? 5 : 20)) return false;
    if (!await consumeAuthenticationAttempt(tx, prefix + 'global', purpose === 'submit' ? 30 : 500)) return false;
    return purpose === 'verify' || await consumeAuthenticationAttempt(tx, prefix + 'daily', 150, 24 * 60 * 60_000);
  }, options);
  if (!allowed) fail('RATE_LIMITED', 'Too many attempts. Please try again later.');
}

async function emailProof(db: PrismaClient, record: { id: string; email: string; companyName: string; lastIssuedAt: Date }, invitation: ReturnType<typeof issueRegistrationOtp>, sender: Sender) {
  let success = false;
  try {
    success = (await sender({ to: record.email, organizationName: record.companyName, expiresAt: invitation.expiresAt,
      code: invitation.code, verificationUrl: verificationOrigin() + '/register/verify' })).success;
  } catch { /* Never retain provider errors or secret-bearing message content. */ }
  await db.companyRegistration.updateMany({ where: { id: record.id, otpHash: invitation.hash, organizationId: null }, data: { deliveryStatus: success ? 'SENT' : 'FAILED' } });
  if (!success) throw new RegistrationError('DELIVERY_FAILED', 'We could not send your email. Request another code when the timer ends.', record.lastIssuedAt.getTime() + resendCooldownMs);
}

export async function registerCompany(db: PrismaClient, raw: RegistrationInput, browserProof: string, sender: Sender = sendCompanyRegistrationVerificationEmail, checkPassword = isCompromisedPassword): Promise<RegistrationState> {
  const parsed = companyRegistration.safeParse(raw);
  if (!parsed.success) fail('INVALID_INPUT', parsed.error.issues[0]?.message ?? 'Review your registration details.');
  if (!isActivationTokenFormatValid(browserProof)) fail('INVALID_INPUT', 'Please reload the registration page and try again.');
  verificationOrigin();
  const input = parsed.data;
  await budget(db, 'submit', input.email);
  if (await checkPassword(input.password)) fail('INVALID_PASSWORD', 'This password has appeared in a data breach. Choose a different password.');
  const passwordHash = await hash(input.password, 12);
  const invitation = issueRegistrationOtp(input.email);
  const browserHash = hashActivationToken(browserProof);
  const record = await db.$transaction(async tx => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${'tenant-login-email:' + input.email}, 0))::text`;
    if (await tx.user.findFirst({ where: { email: { equals: input.email, mode: 'insensitive' } }, select: { id: true } })) return null;
    const previous = await tx.companyRegistration.findUnique({ where: { email: input.email } });
    // An expired code can be reissued without replacing registration details.
    if (previous) return null;
    await availableSlug(tx, input.companyName);
    const data = { companyName: input.companyName, administratorName: input.administratorName, passwordHash, browserHash,
      tokenHash: null, otpHash: invitation.hash, otpNonce: invitation.nonce, otpAttempts: 0,
      expiresAt: invitation.expiresAt, lastIssuedAt: new Date(), deliveryStatus: 'PENDING' as const };
    return tx.companyRegistration.create({ data: { email: input.email, ...data } });
  }, options);
  if (!record) return { notice: 'If you already started registration, enter your code or request a new one.', email: input.email };
  await emailProof(db, record, invitation, sender);
  return { success: pendingMessage, email: input.email, retryAt: record.lastIssuedAt.getTime() + resendCooldownMs };
}

export async function resendCompanyVerification(db: PrismaClient, email: string, browserProof: string, sender: Sender = sendCompanyRegistrationVerificationEmail, registrationPassword = '') {
  const parsed = platformEmail.safeParse(email);
  if (!parsed.success || !fitsPasswordLimit(registrationPassword)) fail('INVALID_INPUT', 'Enter the email and password used when registering.');
  verificationOrigin();
  await budget(db, 'submit', parsed.data);
  let invitation = issueRegistrationOtp(parsed.data);
  const record = await db.$transaction(async tx => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${'tenant-login-email:' + parsed.data}, 0))::text`;
    const previous = await tx.companyRegistration.findUnique({ where: { email: parsed.data }, include: { workspaceApplication: { select: { status: true } } } });
    if (!previous?.passwordHash || (previous.verifiedAt && !canResumeApplication(previous.workspaceApplication?.status))) return null;
    const sameBrowser = isActivationTokenFormatValid(browserProof) && previous.browserHash === hashActivationToken(browserProof);
    if (!sameBrowser && !(registrationPassword.length > 0 && await compare(registrationPassword, previous.passwordHash))) {
      fail('INVALID_VERIFICATION', 'Use the registration password to resend from another browser.');
    }
    if (Date.now() - previous.lastIssuedAt.getTime() < resendCooldownMs) return { cooldown: previous.lastIssuedAt.getTime() + resendCooldownMs };
    // Even a random numeric collision must not make the previous code valid.
    while (previous.otpHash && previous.otpNonce && matchesRegistrationOtp(previous.email, previous.otpNonce, invitation.code, previous.otpHash)) invitation = issueRegistrationOtp(parsed.data);
    return tx.companyRegistration.update({ where: { id: previous.id }, data: { tokenHash: null, otpHash: invitation.hash, otpNonce: invitation.nonce, otpAttempts: 0, expiresAt: invitation.expiresAt, lastIssuedAt: new Date(), deliveryStatus: 'PENDING' } });
  }, options);
  if (record && 'cooldown' in record) return { error: 'Wait for the timer to end before requesting another code.', retryAt: record.cooldown, email: parsed.data };
  if (!record) return { notice: 'Check your registration email address. If you submitted an application, look for the decision in your inbox. If you still need help, contact WorkPulse support.' };
  await emailProof(db, record, invitation, sender);
  return { success: pendingMessage, email: parsed.data, retryAt: record.lastIssuedAt.getTime() + resendCooldownMs };
}

async function availableSlug(tx: Prisma.TransactionClient, name: string) {
  const slug = companySlugBase(name);
  if (!slug) fail('INVALID_INPUT', 'Start registration with a company name that can form a valid workspace address.');
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${'workspace-slug:' + slug}, 0))::text`;
  if (await tx.organization.findFirst({ where: { slug: { equals: slug, mode: 'insensitive' } }, select: { id: true } }) ||
      await tx.organizationSlugAlias.findUnique({ where: { slug }, select: { slug: true } })) {
    fail('SLUG_IN_USE', 'That workspace address is already in use. Choose a different company name.');
  }
  return slug;
}

export async function verifyCompanyRegistration(db: PrismaClient, token: string, browserProof: string, registrationPassword = '', email = '') {
  if (email) return verifyOtp(db, email, token, browserProof, registrationPassword);
  if (!isActivationTokenFormatValid(token)) fail('INVALID_VERIFICATION', 'Paste the complete verification link or code from your email.');
  if (!fitsPasswordLimit(registrationPassword)) fail('INVALID_VERIFICATION', 'Invalid verification credentials.');
  verificationOrigin();
  await budget(db, 'verify', hashActivationToken(browserProof));
  return db.$transaction(async tx => {
    const initial = await tx.companyRegistration.findUnique({ where: { tokenHash: hashActivationToken(token) }, select: { email: true } });
    if (!initial) fail('INVALID_VERIFICATION', 'This verification link is invalid, expired, or already used.');
    // Same email lock/order as manual onboarding and registration/resend.
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${'tenant-login-email:' + initial.email}, 0))::text`;
    const record = await tx.companyRegistration.findUnique({ where: { tokenHash: hashActivationToken(token) } });
    if (!record || record.verifiedAt || record.expiresAt <= new Date() || !record.passwordHash) {
      fail('INVALID_VERIFICATION', 'This link is invalid or expired. Use the latest verification email.');
    }
    const sameBrowser = isActivationTokenFormatValid(browserProof) && record.browserHash === hashActivationToken(browserProof);
    if (!sameBrowser && !(registrationPassword.length > 0 && await compare(registrationPassword, record.passwordHash))) {
      fail('INVALID_VERIFICATION', 'Verification requires the original browser or the password used when registering.');
    }
    return completeRegistration(tx, record);
  }, options);
}

async function completeRegistration(tx: Prisma.TransactionClient, record: { id: string; companyName: string; administratorName: string; email: string; passwordHash: string | null; verifiedAt: Date | null }) {
  if (!record.passwordHash) fail('USED_CODE', 'This registration has already been verified.');
  const session = await openApplication(tx, record.id, record.verifiedAt ? undefined : await availableSlug(tx, record.companyName));
  await tx.companyRegistration.update({ where: { id: record.id }, data: { verifiedAt: record.verifiedAt ?? new Date(), tokenHash: null, otpHash: null, otpNonce: null } });
  return { session };
}

async function verifyOtp(db: PrismaClient, email: string, code: string, browserProof: string, password: string) {
  const parsed = platformEmail.safeParse(email);
  if (!parsed.success) fail('INVALID_INPUT', 'Enter the email used when registering.');
  verificationOrigin();
  await budget(db, 'verify', parsed.data);
  // Return failures from the transaction, then throw AFTER committing the counter.
  const outcome = await db.$transaction(async tx => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${'tenant-login-email:' + parsed.data}, 0))::text`;
    const record = await tx.companyRegistration.findUnique({ where: { email: parsed.data }, include: { workspaceApplication: { select: { status: true } } } });
    const error = (code: string, message: string) => ({ error: { code, message } });
    if (!record) return error('INVALID_VERIFICATION', 'Invalid email or code. Use the latest code from your email.');
    if (record.verifiedAt && (!canResumeApplication(record.workspaceApplication?.status) || !record.otpHash)) return error('USED_CODE', 'This code has already been used. Resume onboarding or request a new code.');
    if (!record.otpHash || !record.otpNonce) return error('LEGACY_LINK', 'Use your pending verification link, or resend to receive a six-digit code.');
    if (record.expiresAt <= new Date()) return error('EXPIRED_CODE', 'Your code has expired. Request a new code.');
    if (record.deliveryStatus !== 'SENT') return error('DELIVERY_UNCONFIRMED', 'Delivery of this code could not be confirmed. Request a new code.');
    if (record.otpAttempts >= 5) return error('ATTEMPTS_EXHAUSTED', 'Too many incorrect attempts. Request a new code.');
    const sameBrowser = isActivationTokenFormatValid(browserProof) && record.browserHash === hashActivationToken(browserProof);
    const validCode = /^\d{6}$/.test(code) && matchesRegistrationOtp(record.email, record.otpNonce, code, record.otpHash);
    const validPassword = sameBrowser || (password.length > 0 && fitsPasswordLimit(password) && !!record.passwordHash && await compare(password, record.passwordHash));
    if (!validCode || !validPassword) {
      const attempts = record.otpAttempts + 1;
      await tx.companyRegistration.update({ where: { id: record.id }, data: { otpAttempts: attempts } });
      return error(attempts >= 5 ? 'ATTEMPTS_EXHAUSTED' : 'INVALID_VERIFICATION', attempts >= 5 ? 'Too many incorrect attempts. Request a new code.' : 'Invalid code or registration password. Use the latest code. Another browser also requires your registration password.');
    }
    return completeRegistration(tx, record);
  }, options);
  if ('error' in outcome) fail(outcome.error.code, outcome.error.message);
  return outcome;
}
