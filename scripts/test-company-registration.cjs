/* eslint-disable @typescript-eslint/no-require-imports -- Recovery integration tests, enclosed in a rolled-back transaction. */
const assert = require('node:assert/strict');
const { createHash, randomBytes } = require('node:crypto');
const { compare } = require('bcryptjs');

module.exports = async function test(db, context) {
  const service = require('../src/features/company-registration/service.ts');
  const actions = require('../src/features/company-registration/actions.ts');
  const drafts = require('../src/features/organization-onboarding/drafts.ts');
  const review = require('../src/features/organization-onboarding/review.ts');
  const { companyRegistrationForm, companySlugBase } = require('../src/features/company-registration/schema.ts');
  const { hashActivationToken } = require('../src/features/employee-self-service/activation.ts');
  const { workspaceSlug } = require('../src/features/platform-admin/onboarding-schema.ts');
  const { proxy } = require('../src/proxy.ts');
  const { NextRequest } = require('next/server');
  const tenantActions = require('../src/lib/auth/actions.ts');
  const sessions = require('../src/lib/auth/session.ts');
  const emailer = require('../src/lib/email/index.ts');
  const prefix = 'public-test-' + randomBytes(6).toString('hex');
  const password = 'Aa7' + randomBytes(4).toString('hex');
  const proof = randomBytes(32).toString('base64url');
  const stranger = randomBytes(32).toString('base64url');
  const messages = [], checks = [];
  const sender = async input => { messages.push(input); return { success: true, mode: 'smtp', id: 'synthetic' }; };
  const register = (client, fields, browser, transport = sender) => service.registerCompany(client, fields, browser, transport, async () => false);
  const token = message => message.code;
  const verify = (client, code, browser, password = '') => service.verifyCompanyRegistration(client, code, browser, password, messages.find(message => message.code === code)?.to ?? first.email);
  const input = suffix => ({ companyName: prefix + ' ' + suffix, administratorName: 'Synthetic Company HR', email: prefix + '-' + suffix + '@fixture.invalid', password });
  const check = (value, label) => { assert.ok(value, label); checks.push(label); console.log('PASS:', label); };
  const rejects = async (work, code, label) => { await assert.rejects(work, error => error.code === code); check(true, label); };
  const request = (host, pathname) => new NextRequest('http://' + host + pathname, { headers: { host } });
  check(!companyRegistrationForm.safeParse({ ...input('invalid'), confirmation: 'different' }).success, 'Password confirmation is required and must match');
  check(!companyRegistrationForm.safeParse({ ...input('invalid'), companyName: '   ', administratorName: 'AAAA', confirmation: password }).success, 'Whitespace-only and meaningless names are rejected');
  check(workspaceSlug.safeParse(companySlugBase('École & Sons')).success, 'Accented company name yields a valid workspace address');
  for (const name of ['SAGA', 'www', 'a', '世界']) check(!companySlugBase(name), 'Invalid or reserved workspace address is rejected');
  check(companyRegistrationForm.safeParse({ ...input('valid'), password: 'Aa7Aa7Aa7', confirmation: 'Aa7Aa7Aa7' }).success, 'Repeated patterns pass format validation and are still screened for compromise');
  await rejects(() => register(db, { ...input('invalid'), password: 'short' }, proof, sender), 'INVALID_INPUT', 'Short passwords cannot register');
  for (const weak of ['aaaaaaaaaaaaaa', 'aaaaaaaaaaaaaaa', 'password12345678', 'abcdefghijklmnop', 'abcabcabcabcabc']) {
    await rejects(() => register(db, { ...input('invalid'), password: weak }, proof, sender), 'INVALID_INPUT', 'Passwords missing required character types cannot register');
  }
  await rejects(() => service.registerCompany(db, input('breached'), proof, sender, async () => true), 'INVALID_PASSWORD', 'A known compromised password cannot register');
  const digest = createHash('sha1').update(password).digest('hex').toUpperCase();
  const fetchOriginal = global.fetch;
  try {
    global.fetch = async (url, options) => {
      assert.equal(url, `https://api.pwnedpasswords.com/range/${digest.slice(0, 5)}`);
      assert.equal(options.headers['Add-Padding'], 'true');
      return new Response(`${digest.slice(5)}:42\r\n${'0'.repeat(35)}:0`);
    };
    check(await service.isCompromisedPassword(password), 'Password screening sends only a padded hash prefix and matches the returned suffix');
    global.fetch = async () => new Response('Unavailable', { status: 503 });
    await rejects(() => service.isCompromisedPassword(password), 'PASSWORD_CHECK_UNAVAILABLE', 'Screening outages do not silently accept unchecked passwords');
  } finally { global.fetch = fetchOriginal; }
  await rejects(() => register(db, { ...input('invalid'), email: 'invalid' }, proof, sender), 'INVALID_INPUT', 'Invalid email cannot register');
  await rejects(() => register(db, { ...input('invalid'), password: 'Aa7' + '😀'.repeat(20) }, proof, sender), 'INVALID_INPUT', 'Passwords exceeding bcrypt byte limit are rejected');
  const originalRoot = process.env.PLATFORM_ROOT_DOMAIN;
  process.env.PLATFORM_ROOT_DOMAIN = 'sample.vercel.app';
  await rejects(() => register(db, input('unroutable'), proof, sender), 'SETUP_REQUIRED', 'Unsupported tenant hosting cannot accept registration');
  process.env.PLATFORM_ROOT_DOMAIN = originalRoot;
  const existingSaga = await db.organization.findUnique({ where: { slug: 'saga' } });

  const first = input('first');
  const submitted = await register(db, first, proof, sender);
  const pending = await db.companyRegistration.findUniqueOrThrow({ where: { email: first.email } });
  check(!await db.user.findUnique({ where: { email: first.email } }) && !pending.organizationId, 'Unverified registration creates neither tenant nor login user');
  check(await compare(password, pending.passwordHash) && pending.passwordHash !== password, 'Pending password is hashed with existing bcrypt policy');
  check(pending.tokenHash === null && pending.otpHash === require('../src/features/company-registration/otp.ts').otpVerifier(first.email, pending.otpNonce, token(messages[0])) && pending.browserHash === hashActivationToken(proof), 'Only keyed OTP verifier and browser proof hash are stored');
  check(pending.deliveryStatus === 'SENT' && /^\d{6}$/.test(messages[0].code) && new URL(messages[0].verificationUrl).pathname === '/register/verify' && pending.expiresAt.getTime() - pending.lastIssuedAt.getTime() <= 600000, 'SMTP receives a six-digit code with ten-minute expiry and a public verification URL');
  check(Object.keys(submitted).sort().join(',') === 'email,retryAt,success' && !JSON.stringify(submitted).includes(token(messages[0])), 'Public registration response contains no secret or password');
  const duplicate = await register(db, { ...first, password: 'Bb8' + randomBytes(4).toString('hex'), companyName: 'Hostile replacement' }, stranger, sender);
  check(duplicate.notice && !duplicate.success, 'A duplicate submission does not claim a new delivery');
  const unchanged = await db.companyRegistration.findUniqueOrThrow({ where: { email: first.email } });
  check(unchanged.passwordHash === pending.passwordHash && unchanged.companyName === first.companyName && messages.length === 1, 'Duplicate submission cannot overwrite pending company details or password');
  await rejects(() => verify(db, token(messages[0]), stranger), 'INVALID_VERIFICATION', 'Email link alone cannot activate an attacker-prepared password');
  await rejects(() => verify(db, randomBytes(32).toString('base64url'), proof), 'INVALID_VERIFICATION', 'Unknown tokens cannot activate a workspace');
  check((await service.resendCompanyVerification(db, first.email, proof, sender)).retryAt > Date.now(), 'Verification resend enforces its cooldown');
  await rejects(() => service.resendCompanyVerification(db, first.email, stranger, sender), 'INVALID_VERIFICATION', 'Another browser must know the registration password to resend');
  check(messages.length === 1, 'Another browser cannot resend or invalidate a pending registration');
  await db.companyRegistration.update({ where: { id: pending.id }, data: { lastIssuedAt: new Date(0) } });
  await service.resendCompanyVerification(db, first.email, proof, sender);
  await rejects(() => verify(db, token(messages[0]), proof), 'INVALID_VERIFICATION', 'Resending immediately invalidates the old token');
  const verified = await verify(db, token(messages[1]), '', password);
  const draft = await drafts.verifiedApplication(db, verified.session);
  check(draft?.status === 'DRAFT' && !await db.user.findUnique({ where: { email: first.email } }), 'Verification opens a draft without provisioning a login account');
  check(!(await drafts.verifiedApplication(db, stranger)), 'A different browser token cannot open the verified draft');
  await rejects(() => verify(db, token(messages[1]), proof), 'USED_CODE', 'Consumed verification cannot reuse the code');
  const profile = { industry: 'Education', size: '11–50', address: '100 Test Avenue', contactEmail: first.email, phone: '+63 12345678', timeZone: 'Asia/Manila' };
  const branding = { primaryColor: '#224488', accentColor: '#20856E' };
  const workforce = { departments: ['Academics'], positions: ['Teacher'], employmentTypes: ['Full-time'],
    days: [1, 2, 3, 4, 5], start: '08:00', end: '17:00', breakStart: '12:00' };
  const policies = { graceMinutes: 10, payFrequency: 'SEMI_MONTHLY', dailyPayBasis: 'SCHEDULED_PAYABLE_DAYS',
    payrollCalendar: { frequency: 'SEMI_MONTHLY', cutoff: 15, firstPayday: 25, secondPayday: 10 }, compensationBasis: 'HOURLY',
    paidLeave: ['Annual leave'], unpaidLeave: ['Personal leave'], careersEnabled: false, planTier: 'PRO' };
  for (const tier of ['BASIC', 'PRO']) await db.subscriptionPlan.upsert({ where: { tier },
    create: { tier, name: tier, description: 'Fixture plan', active: true }, update: { active: true } });
  const reviewer = await db.platformAdministrator.create({ data: {
    email: prefix + '@fixture.invalid', name: 'Fixture reviewer', passwordHash: 'fixture-unused',
  } });
  const decisions = [];
  const decisionSender = async message => { decisions.push(message); return { success: true }; };
  async function saveAll(session, config) {
    const { profile: identity, services = ['HR', 'ATTENDANCE', 'PAYROLL', 'LEAVE'], ...settings } = config;
    for (const [section, values] of Object.entries({ profile: identity, services, ...settings })) await drafts.saveApplicationSection(db, session, section, values);
  }
  await assert.rejects(drafts.saveApplicationSection(db, verified.session, 'policies', policies), /previous steps/);
  await saveAll(verified.session, { profile, branding, workforce, policies });
  await assert.rejects(drafts.submitWorkspaceApplication(db, verified.session, false), /terms/);
  await drafts.submitWorkspaceApplication(db, verified.session, true);
  check((await drafts.verifiedApplication(db, verified.session)).status === 'PENDING' &&
    !await db.organization.findUnique({ where: { slug: draft.slug } }), 'Submitted application is pending and the tenant does not exist');
  await assert.rejects(drafts.saveApplicationSection(db, verified.session, 'profile', profile), /no longer be edited/);
  await assert.rejects(review.reviewWorkspaceApplication(db, 'unauthorized', draft.registrationId,
    { decision: 'APPROVED', durationMonths: 12 }, decisionSender), /administrator access/);
  check(!await review.reviewWorkspaceApplication(db, reviewer.id, draft.registrationId,
    { decision: 'APPROVED', durationMonths: 12 }, async () => ({ success: false })), 'Failed approval notification returns a retryable failure');
  const active = await db.companyRegistration.findUniqueOrThrow({ where: { id: pending.id }, include: { organization: true } });
  const org = active.organization;
  const held = await db.user.findUniqueOrThrow({ where: { email: first.email } });
  check(!held.passwordHash && (await drafts.verifiedApplication(db, verified.session)).status === 'APPROVED', 'Approval status survives email failure and sign-in remains disabled');
  await assert.rejects(review.reviewWorkspaceApplication(db, reviewer.id, draft.registrationId,
    { decision: 'APPROVED', durationMonths: 12 }, decisionSender), /no longer pending/);
  await db.workspaceApplication.update({ where: { registrationId: draft.registrationId }, data: { notificationAttemptAt: new Date(0) } });
  check(await review.deliverWorkspaceDecision(db, reviewer.id, draft.registrationId, decisionSender), 'Approval email can be retried without reprovisioning');
  check(decisions[0].text.includes('http://' + org.slug + '.localhost:3000/login'), 'Approval email carries the correct tenant login link');
  const user = await db.user.findUniqueOrThrow({ where: { email: first.email } });
  check(user.role === 'HR_ADMIN' && user.organizationId === org.id && await compare(password, user.passwordHash), 'Delivery activates only the intended HR administrator');
  check((await db.companyRegistration.findUniqueOrThrow({ where: { id: pending.id } })).passwordHash === null, 'Pending credentials are removed after activation');
  const empty = await Promise.all(['employee', 'job', 'payrollPeriod', 'payrollEntry'].map(table => db[table].count({ where: { organizationId: org.id } })));
  check(empty.every(count => count === 0), 'Approval does not create sample workforce, applicants or payroll');
  const schedule = await db.workScheduleGroup.findFirstOrThrow({ where: { organizationId: org.id }, include: { versions: { include: { days: true } } } });
  check(schedule.versions[0].lateGraceSeconds === 600 && schedule.versions[0].days.filter(day => day.isWorkday).length === 5, 'Attendance uses the submitted work schedule and grace period');
  check((await db.organizationBranding.findUniqueOrThrow({ where: { organizationId: org.id } })).primaryColor === branding.primaryColor &&
    (await db.leaveType.count({ where: { organizationId: org.id } })) === 2 &&
    !await db.organizationSubscription.findUnique({ where: { organizationId: org.id } }) && org.enabledServices.includes('PAYROLL') && org.defaultCompensationBasis === 'HOURLY',
  'Branding and leave are provisioned with manually approved services and no subscription');
  const second = input('real-estate');
  await register(db, second, proof);
  const secondSession = (await verify(db, messages.at(-1).code, proof)).session;
  const secondDraft = await drafts.verifiedApplication(db, secondSession);
  await saveAll(secondSession, { services: ['HR', 'RECRUITMENT'], profile: { ...profile, industry: 'Real estate', contactEmail: second.email },
    branding: { primaryColor: '#17324D', accentColor: '#167D77' },
    workforce: { ...workforce, departments: ['Sales'], positions: ['Field Agent'], days: [2, 3, 4, 5, 6] },
    policies: { ...policies, planTier: 'BASIC', graceMinutes: 5, payFrequency: 'MONTHLY', careersEnabled: true } });
  await drafts.submitWorkspaceApplication(db, secondSession, true);
  await review.reviewWorkspaceApplication(db, reviewer.id, secondDraft.registrationId, { decision: 'APPROVED', durationMonths: 6 }, decisionSender);
  const realtor = await db.organization.findUniqueOrThrow({ where: { slug: secondDraft.slug } });
  check(realtor.departments[0] === 'Sales' && org.departments[0] === 'Academics' && realtor.careersEnabled &&
    realtor.defaultPayFrequency === null && org.defaultPayFrequency === 'SEMI_MONTHLY' && !realtor.enabledServices.includes('PAYROLL'), 'Two approved organizations retain different workforce, payroll and careers settings');
  check(!await db.workScheduleGroup.count({ where: { organizationId: realtor.id } }) && !await db.leaveType.count({ where: { organizationId: realtor.id } }), 'Unselected modules do not create schedules or leave settings');
  check((await proxy(request(realtor.slug + '.localhost:3000', '/dashboard/payroll'))).status === 404, 'Direct routes reject a disabled payroll service');
  const rejected = input('rejected');
  await register(db, rejected, proof);
  const rejectionSession = (await verify(db, messages.at(-1).code, proof)).session;
  const rejectionDraft = await drafts.verifiedApplication(db, rejectionSession);
  await saveAll(rejectionSession, { profile, branding, workforce, policies });
  await drafts.submitWorkspaceApplication(db, rejectionSession, true);
  await review.reviewWorkspaceApplication(db, reviewer.id, rejectionDraft.registrationId, { decision: 'REJECTED', reason: 'Organization details could not be verified.' }, decisionSender);
  check((await drafts.verifiedApplication(db, rejectionSession)).status === 'REJECTED' &&
    !await db.user.findUnique({ where: { email: rejected.email } }) && decisions.at(-1).text.includes('could not be verified'),
  'Rejection records the reason, sends the decision and provisions no login');
  const login = new FormData(); login.set('email', first.email); login.set('password', password);
  const useHost = async host => { context.headers = new Headers({ host }); const routed = await proxy(request(host, '/login')); const signed = routed.headers.get('x-middleware-request-x-workpulse-routing-context'); if (signed) context.headers.set('x-workpulse-routing-context', signed); };
  await useHost(org.slug + '.localhost:3000');
  await assert.rejects(() => tenantActions.loginAction(login), error => error.message === 'REDIRECT:/dashboard');
  check((await sessions.getSession())?.organizationId === org.id, 'Verified administrator signs in through existing tenant authentication');
  await useHost('saga.localhost:3000');
  check(await sessions.getSession() === null && (await tenantActions.loginAction(login)).error, 'Valid new-company credentials and session cannot access SAGA');
  check((await proxy(request(org.slug + '.localhost:3000', '/register'))).status === 404, 'Registration page is inaccessible on tenant hosts');
  check((await proxy(request('app.localhost:3000', '/register/verify'))).status === 404, 'Verification page is inaccessible on discovery host');
  context.headers = new Headers({ host: org.slug + '.localhost:3000' });
  await assert.rejects(() => actions.verifyCompanyRegistrationAction({}, new FormData()), error => error.message === 'NOT_FOUND');
  check(true, 'Verification Server Action independently rejects tenant-host invocation');
  context.headers = new Headers({ host: 'localhost:3000' }); context.jar.clear();

  const collision = { ...input('collision'), companyName: first.companyName };
  await rejects(() => register(db, collision, proof), 'SLUG_IN_USE', 'Duplicate workspace addresses are rejected');
  const expired = input('expired');
  await register(db, expired, proof, sender); const expiredToken = token(messages.at(-1));
  await db.companyRegistration.update({ where: { email: expired.email }, data: { expiresAt: new Date(0) } });
  await rejects(() => verify(db, expiredToken, proof), 'EXPIRED_CODE', 'Expired verification cannot create a tenant');
  await register(db, { ...expired, companyName: 'Unauthorized replacement' }, stranger, sender);
  const expiredRegistration = await db.companyRegistration.findUniqueOrThrow({ where: { email: expired.email } });
  check(expiredRegistration.browserHash === hashActivationToken(proof) && expiredRegistration.companyName === expired.companyName, 'An expired code cannot be used to replace a registration');

  const failed = input('mail-failed');
  await rejects(() => register(db, failed, proof, async () => ({ success: false })), 'DELIVERY_FAILED', 'SMTP failure returns actionable feedback');
  check((await db.companyRegistration.findUniqueOrThrow({ where: { email: failed.email } })).deliveryStatus === 'FAILED' && !await db.user.findUnique({ where: { email: failed.email } }), 'Failed delivery leaves only a pending registration, never an active user');
  const previewBefore = emailer.getEmailLogs().length;
  await emailer.sendCompanyRegistrationVerificationEmail({ to: failed.email, organizationName: failed.companyName, code: '000000', verificationUrl: 'http://localhost:3000/register/verify', expiresAt: new Date() });
  check(emailer.getEmailLogs().length === previewBefore, 'Verification messages never leak to development email previews');

  const atomic = input('atomic'); await register(db, atomic, proof, sender); const atomicToken = token(messages.at(-1));
  await db.$executeRawUnsafe('SAVEPOINT registration_atomicity');
  const broken = new Proxy(db, { get(target, key) { if (key === 'workspaceApplication') return new Proxy(target.workspaceApplication, { get(delegate, method) { return method === 'create' ? async () => { throw Error('SYNTHETIC_INITIALIZATION_FAILURE'); } : Reflect.get(delegate, method); } }); if (key === '$transaction') return callback => callback(broken); return Reflect.get(target, key); } });
  await assert.rejects(() => verify(broken, atomicToken, proof));
  await db.$executeRawUnsafe('ROLLBACK TO SAVEPOINT registration_atomicity');
  check(!await db.user.findUnique({ where: { email: atomic.email } }) && !(await db.companyRegistration.findUniqueOrThrow({ where: { email: atomic.email } })).verifiedAt, 'Draft initialization failure rolls back verification');
  await verify(db, atomicToken, proof);
  check(true, 'Verification can retry successfully after an atomic draft initialization failure');


  const exhausted = input('exhausted'); await register(db, exhausted, proof, sender);
  const correct = messages.at(-1).code;
  const wrong = correct === '000000' ? '111111' : '000000';
  for (let attempt = 1; attempt <= 5; attempt++) {
    await rejects(() => service.verifyCompanyRegistration(db, wrong, proof, '', exhausted.email), attempt === 5 ? 'ATTEMPTS_EXHAUSTED' : 'INVALID_VERIFICATION', 'Incorrect attempt ' + attempt + ' is counted');
    check((await db.companyRegistration.findUniqueOrThrow({ where: { email: exhausted.email } })).otpAttempts === attempt, 'Incorrect attempt persists after rejection ' + attempt);
  }
  await rejects(() => verify(db, correct, proof), 'ATTEMPTS_EXHAUSTED', 'Correct code is rejected after five incorrect attempts');
  await db.companyRegistration.update({ where: { email: exhausted.email }, data: { lastIssuedAt: new Date(0) } });
  await service.resendCompanyVerification(db, exhausted.email, '', sender, password);
  check((await db.companyRegistration.findUniqueOrThrow({ where: { email: exhausted.email } })).otpAttempts === 0, 'Cross-browser resend rotates the nonce and resets attempts');
  await verify(db, messages.at(-1).code, '', password);
  check(true, 'Cross-device code verification succeeds without any original browser cookie');

  const legacy = input('legacy'); await register(db, legacy, proof, sender);
  const oldLink = randomBytes(32).toString('base64url');
  await db.companyRegistration.update({ where: { email: legacy.email }, data: { tokenHash: hashActivationToken(oldLink), otpHash: null, otpNonce: null } });
  await service.verifyCompanyRegistration(db, oldLink, '', password);
  check(true, 'Existing pending link registration still completes safely across browsers with its password');
  const convert = input('convert'); await register(db, convert, proof, sender);
  const replacedLink = randomBytes(32).toString('base64url');
  await db.companyRegistration.update({ where: { email: convert.email }, data: { tokenHash: hashActivationToken(replacedLink), otpHash: null, otpNonce: null, lastIssuedAt: new Date(0) } });
  await service.resendCompanyVerification(db, convert.email, proof, sender);
  await rejects(() => service.verifyCompanyRegistration(db, replacedLink, proof), 'INVALID_VERIFICATION', 'Legacy link is invalidated when resending as OTP');
  await verify(db, messages.at(-1).code, proof);
  check(true, 'Legacy pending record converts to OTP through the same onboarding service');

  const resumed = input('resume');
  await register(db, resumed, proof);
  const prior = (await verify(db, messages.at(-1).code, proof)).session;
  const priorDraft = await drafts.verifiedApplication(db, prior);
  await drafts.saveApplicationSection(db, prior, 'profile', profile);
  await db.workspaceApplication.update({ where: { registrationId: priorDraft.registrationId }, data: { sessionExpiresAt: new Date(0) } });
  check(!(await drafts.verifiedApplication(db, prior)), 'Expired onboarding session cannot read the application');
  await db.companyRegistration.update({ where: { id: priorDraft.registrationId }, data: { lastIssuedAt: new Date(0) } });
  await service.resendCompanyVerification(db, resumed.email, '', sender, password);
  const fresh = (await verify(db, messages.at(-1).code, '', password)).session;
  check(fresh !== prior && (await drafts.verifiedApplication(db, fresh)).configuration.profile.industry === profile.industry,
    'Fresh email verification rotates the session and preserves the saved draft');

  await db.workspaceApplication.update({ where: { registrationId: priorDraft.registrationId }, data: { status: 'PENDING' } });
  await db.companyRegistration.update({ where: { id: priorDraft.registrationId }, data: { lastIssuedAt: new Date(0) } });
  await service.resendCompanyVerification(db, resumed.email, '', sender, password);
  const statusSession = (await verify(db, messages.at(-1).code, '', password)).session;
  check((await drafts.verifiedApplication(db, statusSession)).status === 'PENDING',
    'Applicants can verify again to check pending application status');
  await assert.rejects(() => drafts.saveApplicationSection(db, statusSession, 'profile', profile), /can no longer be edited/);

  const limited = input('limited');
  for (let i = 0; i < 5; i++) await register(db, limited, proof, sender);
  await rejects(() => register(db, limited, proof, sender), 'RATE_LIMITED', 'Persistent registration budget limits duplicate and email-flood attempts');
  if (existingSaga) {
    assert.deepEqual(await db.organization.findUnique({ where: { slug: 'saga' } }), existingSaga);
    check(true, 'Existing SAGA organization record is unchanged by onboarding and review');
  }
  return { passed: true, assertions: checks.length, checks };
};
