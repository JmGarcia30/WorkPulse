/* eslint-disable @typescript-eslint/no-require-imports -- Disposable PostgreSQL integration checks. */
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const { hash } = require('bcryptjs');

module.exports = async function testRegistrationSecurity(db) {
  assert.ok(['127.0.0.1', 'localhost'].includes(new URL(process.env.DATABASE_URL).hostname));
  const { registrationClientIp, registrationRequestGate, cleanupRegistrationSecurity } = require('../src/features/company-registration/security.ts');
  const { authenticateStaff, persistStaffSession, staffTokenHash } = require('../src/lib/auth/staff-security.ts');
  const { requestStaffPasswordReset, resetStaffPassword } = require('../src/features/account-security/recovery.ts');
  const { changeOwnPassword } = require('../src/features/account-security/profile.ts');
  const { registerCompany, verifyCompanyRegistration, resendCompanyVerification } = require('../src/features/company-registration/service.ts');
  const { saveApplicationSection, submitWorkspaceApplication, verifiedApplication } = require('../src/features/organization-onboarding/drafts.ts');
  const { reviewWorkspaceApplication, deliverWorkspaceDecision } = require('../src/features/organization-onboarding/review.ts');
  const { accountPassword } = require('../src/lib/auth/password-policy.ts');
  const env = { secret: process.env.TURNSTILE_SECRET_KEY, header: process.env.WORKPULSE_REGISTRATION_IP_HEADER };
  process.env.TURNSTILE_SECRET_KEY = 'fixture-only';
  process.env.WORKPULSE_REGISTRATION_IP_HEADER = 'x-forwarded-for';
  const fetchBefore = global.fetch;
  const id = randomBytes(5).toString('hex');
  const email = 'security-' + id + '@fixture.invalid';
  const password = 'Aa7' + randomBytes(4).toString('hex');
  const proof = randomBytes(32).toString('base64url');
  let requests = 0;
  const operations = [];
  const gate = (token, ip = '192.0.2.1', operation = 'signup') => registrationRequestGate(db, {
    hostname: 'localhost', operation, ip, token, email,
  });

  try {
    assert.equal(registrationClientIp(new Headers({ 'x-forwarded-for': '192.0.2.1, 192.0.2.3' }), 'localhost'), null);
    assert.equal(registrationClientIp(new Headers({ 'x-forwarded-for': '::ffff:192.0.2.1' }), 'localhost'), '192.0.2.1');
    assert.equal(registrationClientIp(new Headers({ 'cf-connecting-ip': '192.0.2.1' }), 'example.com'), null);
    global.fetch = async (url, request) => {
      if (String(url).startsWith('https://api.pwnedpasswords.com/')) return new Response('A'.repeat(35) + ':0');
      assert.match(String(url), /turnstile\/v0\/siteverify$/);
      requests++;
      const token = request.body.get('response');
      assert.equal(request.body.get('secret'), 'fixture-only');
      if (token === 'unavailable') return new Response('', { status: 503 });
      if (token === 'invalid') return Response.json({ success: false, 'error-codes': ['invalid-input-response'] });
      if (token === 'provider-duplicate') return Response.json({ success: false, 'error-codes': ['timeout-or-duplicate'] });
      return Response.json({ success: true, hostname: token === 'wrong-host' ? 'other.invalid' : 'localhost',
        action: token === 'resend-action' ? 'resend' : 'signup',
        challenge_ts: new Date(Date.now() - (token === 'expired' ? 600_000 : 0)).toISOString() });
    };
    assert.equal(await gate(null), 'CAPTCHA_MISSING');
    assert.equal(requests, 0);
    assert.equal(await gate('invalid'), 'CAPTCHA_REJECTED');
    assert.equal(await gate('wrong-host'), 'CAPTCHA_REJECTED');
    assert.equal(await gate('resend-action'), 'CAPTCHA_REJECTED');
    assert.equal(await gate('expired'), 'CAPTCHA_EXPIRED_OR_REPLAYED');
    assert.equal(await gate('provider-duplicate'), 'CAPTCHA_EXPIRED_OR_REPLAYED');
    assert.equal(await gate('unavailable'), 'CAPTCHA_UNAVAILABLE');
    const replays = await Promise.all([gate('same-provider-success'), gate('same-provider-success')]);
    assert.equal(replays.filter(value => value === null).length, 1);
    assert.equal(replays.filter(value => value === 'CAPTCHA_EXPIRED_OR_REPLAYED').length, 1);
    assert.equal(await gate('resend-action', '192.0.2.5', 'resend'), null);
    for (let i = 0; i < 12; i++) assert.equal(await gate(null, '192.0.2.2'), 'CAPTCHA_MISSING');
    const beforeBlock = requests;
    assert.equal(await gate('good', '192.0.2.2'), 'RATE_LIMITED');
    assert.equal(requests, beforeBlock);
    assert.equal(await gate('good', '192.0.2.3'), null);
    for (let i = 0; i < 40; i++) assert.equal(await gate(null, '192.0.2.4', 'verify'), null);
    assert.equal(await gate(null, '192.0.2.4', 'verify'), 'RATE_LIMITED');
    const audit = await db.registrationSecurityEvent.findMany({ where: { operation: 'signup' } });
    const serialized = JSON.stringify(audit);
    for (const secret of [email, '192.0.2.1', 'same-provider-success', 'fixture-only']) assert.ok(!serialized.includes(secret));
    console.log('PASS missing, invalid, expired, reused, wrong-action/host and unavailable CAPTCHA; IP budgets and redacted audits');

    const recordInput = { email, password, companyName: 'Security Fixture ' + id, administratorName: 'Local Security Reviewer' };
    const sender = async message => { operations.push(message); return { success: true }; };
    await registerCompany(db, recordInput, proof, sender, async () => false);
    await resendCompanyVerification(db, email, proof, sender);
    assert.equal(operations.length, 1, 'Cooldown prevents a second verification email.');
    const { session } = await verifyCompanyRegistration(db, operations[0].code, proof, '', email);
    assert.equal(await verifiedApplication(db, randomBytes(32).toString('base64url')), null);
    const application = await verifiedApplication(db, session);
    const data = {
      profile: { industry: 'Education', size: '11–50', address: 'Local Test Address', contactEmail: email, phone: '+63912345678', timeZone: 'Asia/Manila' },
      services: ['HR', 'ATTENDANCE', 'PAYROLL', 'LEAVE'],
      branding: { primaryColor: '#17324D', accentColor: '#167D77' },
      workforce: { departments: ['School Operations'], positions: ['Coordinator'], employmentTypes: ['Full-time'], days: [1, 2, 3, 4, 5], start: '08:00', end: '17:00', breakStart: '12:00' },
      policies: { payrollCalendar: { frequency: 'SEMI_MONTHLY', cutoff: 15, firstPayday: 25, secondPayday: 10 }, compensationBasis: 'MONTHLY', graceMinutes: 10, payFrequency: 'SEMI_MONTHLY', dailyPayBasis: 'SCHEDULED_PAYABLE_DAYS', paidLeave: [], unpaidLeave: [], careersEnabled: false, planTier: 'BASIC' },
    };
    await saveApplicationSection(db, session, 'profile', data.profile);
    await saveApplicationSection(db, session, 'services', data.services);
    const fakePng = new File([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0])], 'logo.png', { type: 'image/png' });
    await assert.rejects(saveApplicationSection(db, session, 'branding', data.branding, fakePng), /valid PNG/);
    const oversized = new File([Buffer.alloc(512 * 1024 + 1)], 'logo.png', { type: 'image/png' });
    await assert.rejects(saveApplicationSection(db, session, 'branding', data.branding, oversized), /512 KB/);
    for (const [section, values] of Object.entries(data)) await saveApplicationSection(db, session, section, values);
    await db.subscriptionPlan.upsert({ where: { tier: 'BASIC' }, create: { tier: 'BASIC', name: 'Basic', description: 'Fixture', active: true }, update: { active: true } });
    const submitted = await Promise.allSettled([submitWorkspaceApplication(db, session, true), submitWorkspaceApplication(db, session, true)]);
    assert.equal(submitted.filter(result => result.status === 'fulfilled').length, 1);
    const duplicateEmail = 'duplicate-' + id + '@fixture.invalid';
    await registerCompany(db, { ...recordInput, email: duplicateEmail }, proof, sender, async () => false);
    const duplicate = (await verifyCompanyRegistration(db, operations.at(-1).code, proof, '', duplicateEmail)).session;
    for (const [section, values] of Object.entries(data)) await saveApplicationSection(db, duplicate, section, values);
    await assert.rejects(submitWorkspaceApplication(db, duplicate, true), /already in use or under review/);
    const encodedLogo = await require('sharp')({ create: { width: 640, height: 320, channels: 3, background: '#17324D' } }).jpeg().toBuffer();
    await saveApplicationSection(db, duplicate, 'branding', data.branding, new File([encodedLogo], 'logo.jpg', { type: 'image/jpeg' }));
    const sanitizedLogo = await verifiedApplication(db, duplicate);
    const metadata = await require('sharp')(Buffer.from(sanitizedLogo.logo)).metadata();
    assert.equal(metadata.format, 'png');
    assert.equal(metadata.width, 320);
    await assert.rejects(saveApplicationSection(db, session, 'profile', data.profile), /no longer be edited/);
    assert.equal(await db.organization.count({ where: { slug: application.slug } }), 0);
    assert.equal(await db.user.count({ where: { email } }), 0);
    await assert.rejects(reviewWorkspaceApplication(db, 'unauthorized', application.registrationId,
      { decision: 'APPROVED', durationMonths: 1 }, sender), /administrator access/);
    await assert.rejects(deliverWorkspaceDecision(db, 'unauthorized', application.registrationId, sender), /administrator access/);
    const reviewer = await db.platformAdministrator.create({ data: { name: 'Security reviewer', email: 'review-' + id + '@fixture.invalid', passwordHash: 'unused' } });
    const approve = () => reviewWorkspaceApplication(db, reviewer.id, application.registrationId, { decision: 'APPROVED', durationMonths: 1 }, async () => ({ success: false }));
    const competed = await Promise.allSettled([approve(), approve()]);
    assert.equal(competed.filter(result => result.status === 'fulfilled').length, 1);
    assert.equal(await db.organization.count({ where: { slug: application.slug } }), 1);
    const user = await db.user.findUniqueOrThrow({ where: { email } });
    assert.equal(user.passwordHash, null);
    // The explicit activation gate still applies if another path populated a password.
    await db.user.update({ where: { id: user.id }, data: { passwordHash: await hash(password, 12) } });
    assert.equal(await authenticateStaff(db, user.organizationId, email, password), null);
    await assert.rejects(persistStaffSession(db, { ...user, userId: user.id }, 'fixture-session', new Date(Date.now() + 10_000)), /access changed/);
    await requestStaffPasswordReset(db, user.organizationId, email);
    assert.equal(await db.staffPasswordReset.count({ where: { userId: user.id } }), 0);
    const preApprovalToken = randomBytes(32).toString('hex');
    await db.staffPasswordReset.create({ data: { tokenHash: staffTokenHash(preApprovalToken), userId: user.id,
      organizationId: user.organizationId, expiresAt: new Date(Date.now() + 30_000) } });
    await assert.rejects(resetStaffPassword(db, user.organizationId, { token: preApprovalToken, password, confirmation: password }), { code: 'INVALID_RESET' });
    assert.equal(accountPassword.safeParse('a'.repeat(15)).success, false);
    await assert.rejects(resetStaffPassword(db, user.organizationId, { token: preApprovalToken, password: 'a'.repeat(15), confirmation: 'a'.repeat(15) }), { code: 'INVALID_PASSWORD' });
    await assert.rejects(changeOwnPassword(db, { organizationId: user.organizationId, userId: user.id, token: '' }, {
      currentPassword: password, password: 'a'.repeat(15), confirmation: 'a'.repeat(15),
    }), { code: 'INVALID_PASSWORD' });
    await db.user.update({ where: { id: user.id }, data: { passwordHash: null } });
    await db.workspaceApplication.update({ where: { registrationId: application.registrationId }, data: { notificationAttemptAt: new Date(0) } });
    assert.equal(await deliverWorkspaceDecision(db, reviewer.id, application.registrationId, sender), true);
    assert.ok(await authenticateStaff(db, user.organizationId, email, password));
    const resetToken = randomBytes(32).toString('hex');
    const resetPassword = 'Bb8' + randomBytes(4).toString('hex');
    await db.staffPasswordReset.create({ data: { tokenHash: staffTokenHash(resetToken), userId: user.id,
      organizationId: user.organizationId, expiresAt: new Date(Date.now() + 30_000) } });
    await resetStaffPassword(db, user.organizationId, { token: resetToken, password: resetPassword, confirmation: resetPassword });
    assert.equal(await authenticateStaff(db, user.organizationId, email, password), null);
    assert.ok(await authenticateStaff(db, user.organizationId, email, resetPassword));
    const reviewAudit = await db.registrationSecurityEvent.findMany({ where: { applicationId: application.registrationId } });
    assert.deepEqual(new Set(reviewAudit.map(event => event.category)), new Set(['APPROVED', 'NOTIFICATION_ATTEMPT', 'NOTIFICATION_FAILED', 'NOTIFICATION_RETRY', 'NOTIFICATION_ACCEPTED']));
    console.log('PASS resend cooldown, invalid uploads, duplicate applications, unauthorized review, concurrent approval, login, short-password recovery and safe notification retry');

    const oldDate = new Date(Date.now() - 31 * 86400_000);
    const duplicateDraft = await verifiedApplication(db, duplicate);
    await db.companyRegistration.update({ where: { id: duplicateDraft.registrationId }, data: { updatedAt: oldDate } });
    await db.workspaceApplication.update({ where: { registrationId: duplicateDraft.registrationId }, data: { updatedAt: oldDate, sessionExpiresAt: oldDate } });
    const cleanup = await cleanupRegistrationSecurity(db);
    assert.equal(cleanup.registrations, 1);
    assert.equal(await db.companyRegistration.count({ where: { email: duplicateEmail } }), 0);
    assert.equal(await db.companyRegistration.count({ where: { email } }), 1);
    console.log('PASS abandoned draft, logo, token and registration credentials purged while approved application is preserved');
  } finally {
    global.fetch = fetchBefore;
    if (env.secret === undefined) delete process.env.TURNSTILE_SECRET_KEY; else process.env.TURNSTILE_SECRET_KEY = env.secret;
    if (env.header === undefined) delete process.env.WORKPULSE_REGISTRATION_IP_HEADER; else process.env.WORKPULSE_REGISTRATION_IP_HEADER = env.header;
  }
};
