/* eslint-disable @typescript-eslint/no-require-imports -- Local browser verification on synthetic PostgreSQL fixtures only. */
const fs = require('node:fs'), path = require('node:path'), cp = require('node:child_process'), assert = require('node:assert/strict');
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
module.exports = async function verify({ db, org, hr, job, manager, foreign }) {
  const port = 3139, root = path.resolve(__dirname, '..');
  const password = 'Synthetic-Local-Browser-Only-4829!';
  await db.user.update({ where: { id: hr.id }, data: { passwordHash: await require('bcryptjs').hash(password, 10) } });
  await db.organizationBranding.create({ data: { organizationId: org.id, displayName: org.name, primaryColor: '#17324D', accentColor: '#167D77' } });
  await db.job.update({ where: { id: job.id }, data: { status: 'PUBLISHED' } });
  const log = fs.openSync(path.join(root, '.retention-local/browser-server.log'), 'w');
  const child = cp.spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-p', String(port), '-H', '127.0.0.1'], { cwd: root, env: { ...process.env, NODE_ENV: 'production', PLATFORM_ROOT_DOMAIN: 'localhost:' + port, PLATFORM_PUBLIC_ORIGIN: 'http://localhost:' + port, SESSION_SECRET: 'synthetic-retention-browser-session-secret-4829' }, windowsHide: true, stdio: ['ignore', log, log] });
  let browser;
  const checks = [];
  const origin = 'http://' + org.slug + '.localhost:' + port;
  let activeOrigin = origin;
  async function waitFor(expression, label) {
    for (let i = 0; i < 300; i++) { if (await browser.evaluate(expression)) return; await pause(100); }
    throw Error('Browser verification timed out: ' + label);
  }
  async function navigate(route, expression, label) {
    await browser.send('Page.navigate', { url: activeOrigin + route }); await waitFor(expression, label);
  }
  try {
    let ready = false;
    for (let i = 0; i < 200; i++) { try { const result = await fetch('http://127.0.0.1:' + port); if (result.status < 500) { ready = true; break; } } catch {} await pause(100); }
    assert(ready, 'Local server starts');
    const helper = fs.readFileSync(path.join(root, 'scripts/batch0-recovery-browser.cjs'), 'utf8').replace('production?9231:9230', 'production?9249:9248').replace("path.resolve('.next/recovery-browser-'+port)", "path.resolve('.retention-local/browser-profile-'+port)");
    const helperFile = path.join(root, '.retention-local/browser-helper.cjs'); fs.writeFileSync(helperFile, helper);
    browser = await require(helperFile)({ port, production: true, email: hr.email, password, tenantHost: org.slug + '.localhost' });
    checks.push('Normal HR password login and persisted tenant-bound session');
    await navigate('/dashboard/settings/retention', "document.querySelector('h1')?.textContent === 'Data Retention'", 'retention dashboard');
    await waitFor("document.readyState === 'complete' && document.body.innerText.includes('Retention review queue') && document.body.innerText.includes('Policy and review audit history')", 'retention sections finish streaming');
    await pause(800);
    const before = await db.retentionPolicy.findUniqueOrThrow({ where: { organizationId: org.id } });
    await browser.evaluate("(()=>{const form=document.querySelector('form input[name=noticeVersion]').form;form.querySelector('[name=approvalReference]').value='Browser organization approval reference';form.querySelector('[name=approved]').checked=true;form.requestSubmit();return true})()");
    for (let i = 0; i < 100; i++) { const saved = await db.retentionPolicy.findUniqueOrThrow({ where: { organizationId: org.id } }); if (saved.version === before.version + 1) break; await pause(100); }
    assert.equal((await db.retentionPolicy.findUniqueOrThrow({ where: { organizationId: org.id } })).version, before.version + 1);
    await waitFor("document.body.innerText.includes('Approved policy revision ' + " + (before.version + 1) + ")", 'saved policy renders');
    const screenshot = await browser.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    fs.writeFileSync(path.join(root, 'docs/retention/dashboard-desktop.png'), Buffer.from(screenshot.data, 'base64'));
    checks.push('HR configuration renders and real Server Action persists approved revision and audit');
    await browser.send('Network.clearBrowserCookies');
    await navigate('/careers/' + org.slug + '/' + job.slug + '/apply', "!!document.querySelector('[name=privacyAcknowledgment]')", 'public application');
    await waitFor("document.readyState === 'complete' && !!document.querySelector('[name=privacyAcknowledgment]')?.getClientRects().length", 'application content visible');
    assert.equal(await browser.evaluate("document.querySelectorAll('fieldset').length"), 4);
    assert(await browser.evaluate("document.querySelector('[name=privacyAcknowledgment]').required"));
    assert.equal(await browser.evaluate("document.querySelector('button[type=submit]').disabled"), false);
    const noticeLink = await browser.evaluate("[...document.querySelectorAll('a')].find(a=>a.getAttribute('href')?.endsWith('/privacy')).getAttribute('href')");
    assert.equal(noticeLink, '/careers/' + org.slug + '/privacy');
    await browser.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    assert(await browser.evaluate('document.documentElement.scrollWidth <= window.innerWidth + 1'));
    await pause(400);
    const mobile = await browser.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
    fs.writeFileSync(path.join(root, 'docs/retention/application-mobile.png'), Buffer.from(mobile.data, 'base64'));
    checks.push('Four-section public form, required acknowledgment, notice link and mobile layout');
    await browser.evaluate("(()=>{const data={firstName:'Browser',lastName:'Applicant',email:'browser-new@fixture.invalid',phone:'00000000000',coverLetter:'Synthetic browser application'};for(const [name,value] of Object.entries(data))document.querySelector('[name='+name+']').value=value;return true})()");
    assert.equal(await browser.evaluate("document.querySelector('form').checkValidity()"), false);
    await browser.evaluate("document.querySelector('[name=privacyAcknowledgment]').checked=true;document.querySelector('form').requestSubmit();true");
    await waitFor("location.search.includes('success=true') && document.body.innerText.includes('Application request received')", 'browser submission receipt');
    const application = await db.application.findFirstOrThrow({ where: { jobId: job.id, applicant: { email: 'browser-new@fixture.invalid' } } });
    assert.equal(application.privacyNoticeVersion, before.noticeVersion); assert(application.privacyAcknowledgedAt); assert.equal(application.privacyNoticeSnapshot, before.noticeBody);
    checks.push('Browser acknowledgment submission reaches real action/database and renders neutral receipt');
    await navigate(noticeLink, "document.querySelector('h1')?.textContent.includes('Data Privacy Notice')", 'complete privacy notice');
    assert(await browser.evaluate("document.body.innerText.includes('Version 2.0')"));
    checks.push('Complete published organization notice renders');
    const forbidden = await browser.evaluate("fetch('/careers/" + foreign.slug + "/privacy').then(r=>r.status)");
    assert.equal(forbidden, 404);
    checks.push('Foreign organization notice is rejected on the tenant host');
    // Verify current persisted role authorization through a real signed session.
    const { SignJWT } = require('jose'), { randomBytes, createHash } = require('node:crypto');
    const token = await new SignJWT({ userId: manager.id, organizationId: org.id, role: manager.role }).setProtectedHeader({ alg: 'HS256' }).setIssuedAt().setJti(randomBytes(32).toString('hex')).setExpirationTime('1h').sign(new TextEncoder().encode('synthetic-retention-browser-session-secret-4829'));
    await db.staffSession.create({ data: { tokenHash: createHash('sha256').update(token).digest('hex'), userId: manager.id, organizationId: org.id, expiresAt: new Date(Date.now() + 3600000) } });
    await browser.send('Network.setCookie', { name: '__Host-workpulse_session', value: token, url: origin, path: '/', secure: true, httpOnly: true, sameSite: 'Lax' });
    // Next.js streams a 200 shell before notFound(); assert the denied rendered page.
    await navigate('/dashboard/settings/retention', "document.readyState === 'complete' && document.body.innerText.includes('404') && !document.querySelector('[name=noticeBody]')", 'hiring manager not-found boundary');
    assert.equal(await browser.evaluate("!!document.querySelector('[name=noticeVersion]')"), false);
    checks.push('Hiring manager denied retention page through real session/route guards');
    // Prove first-time publication with a normal Organization Administrator login.
    await browser.close(); browser = null;
    await db.organizationBranding.create({ data: { organizationId: foreign.id, displayName: foreign.name, primaryColor: '#17324D', accentColor: '#167D77' } });
    const admin = await db.user.create({ data: { organizationId: foreign.id, role: 'ORGANIZATION_ADMIN', name: 'Organization Administrator Fixture', email: 'admin@foreign-retention.invalid', passwordHash: await require('bcryptjs').hash(password, 10) } });
    const foreignJob = await db.job.findFirstOrThrow({ where: { organizationId: foreign.id, status: 'PUBLISHED' } });
    activeOrigin = 'http://' + foreign.slug + '.localhost:' + port;
    browser = await require(helperFile)({ port, production: true, email: admin.email, password, tenantHost: foreign.slug + '.localhost' });
    const foreignApply = '/careers/' + foreign.slug + '/' + foreignJob.slug + '/apply';
    await navigate(foreignApply, "document.readyState === 'complete' && document.body.innerText.includes('Applications are temporarily unavailable')", 'unapproved organization applicant guidance');
    assert.equal(await browser.evaluate("document.querySelector('button[type=submit]').disabled"), true);
    assert.equal(await browser.evaluate("!!document.querySelector('[name=privacyAcknowledgment]')"), false);
    assert.equal(await db.retentionPolicy.count({ where: { organizationId: foreign.id } }), 0);
    await navigate('/dashboard/settings/retention', "document.readyState === 'complete' && document.body.innerText.includes('No approved policy.')", 'first-time organization configuration guidance');
    await pause(400);
    assert.equal(await browser.evaluate("document.querySelector('[name=approved]').checked"), false);
    await browser.evaluate("(()=>{const form=document.querySelector('[name=noticeVersion]').form;form.querySelector('[name=approvalReference]').value='Organization initial approval verification';form.noValidate=true;form.requestSubmit();return true})()");
    await waitFor("!!document.querySelector('form p[role=alert]')", 'server rejects missing organization approval');
    assert.equal(await db.retentionPolicy.count({ where: { organizationId: foreign.id } }), 0);
    assert.equal(await db.retentionEvent.count({ where: { organizationId: foreign.id } }), 0);
    checks.push('Unapproved organization shows HR/applicant guidance and rejects publication without explicit approval');
    await browser.evaluate("(()=>{const form=document.querySelector('[name=noticeVersion]').form;form.noValidate=false;form.querySelector('[name=approvalReference]').value='Organization initial approval verification';form.querySelector('[name=approved]').checked=true;form.requestSubmit();return true})()");
    await waitFor("document.body.innerText.includes('Approved policy revision 1')", 'initial organization approval committed');
    const initialPolicy = await db.retentionPolicy.findUniqueOrThrow({ where: { organizationId: foreign.id } });
    assert.equal(initialPolicy.version, 1); assert.equal(initialPolicy.noticeVersion, '1.0');
    const approval = await db.retentionEvent.findFirstOrThrow({ where: { organizationId: foreign.id, action: 'POLICY_APPROVED' } });
    assert.equal(approval.actorUserId, admin.id); assert.equal(approval.snapshot.before, null);
    checks.push('Organization Administrator completes first publication with a normal login and attributable audit');
    await browser.send('Network.clearBrowserCookies');
    await navigate(foreignApply, "document.readyState === 'complete' && !!document.querySelector('[name=privacyAcknowledgment]')?.getClientRects().length", 'newly approved organization accepts applications');
    assert.equal(await browser.evaluate("document.querySelector('button[type=submit]').disabled"), false);
    assert.equal(await browser.evaluate("document.querySelector('[name=privacyNoticeVersion]').value"), initialPolicy.noticeVersion);
    assert.equal(await browser.evaluate("document.querySelector('form details p').textContent"), initialPolicy.noticeBody);
    await browser.evaluate("(()=>{const data={firstName:'Approved',lastName:'Organization',email:'initial-approval@fixture.invalid',phone:'00000000000',coverLetter:'Synthetic initial approval applicant'};for(const [name,value] of Object.entries(data))document.querySelector('[name='+name+']').value=value;document.querySelector('[name=privacyAcknowledgment]').checked=true;document.querySelector('form').requestSubmit();return true})()");
    await waitFor("location.search.includes('success=true') && document.body.innerText.includes('Application request received')", 'first application after approval');
    const approvedApplication = await db.application.findFirstOrThrow({ where: { jobId: foreignJob.id, applicant: { email: 'initial-approval@fixture.invalid' } } });
    assert.equal(approvedApplication.privacyNoticeVersion, initialPolicy.noticeVersion); assert.equal(approvedApplication.privacyNoticeSnapshot, initialPolicy.noticeBody); assert(approvedApplication.privacyAcknowledgedAt);
    checks.push('Applications reopen only after explicit approval and preserve that organization notice and acknowledgment');
    fs.writeFileSync(path.join(root, 'docs/retention/browser-results.json'), JSON.stringify({ passed: true, checks, productionAccessed: false }, null, 2) + '\n');
    console.log('PASS browser: ' + checks.join('; '));
  } catch (error) {
    if (browser) { fs.writeFileSync(path.join(root, '.retention-local/browser-failure.json'), JSON.stringify(await browser.evaluate("({path:location.pathname,text:document.body.innerText.slice(0,10000)})"))); const shot = await browser.send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(root, '.retention-local/browser-failure.png'), Buffer.from(shot.data, 'base64')); }
    fs.writeFileSync(path.join(root, 'docs/retention/browser-results.json'), JSON.stringify({ passed: false, checks, failure: error.message, productionAccessed: false }, null, 2) + '\n');
    throw error;
  } finally {
    if (browser) await browser.close();
    if (child.pid) { const result = cp.spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' }); if (result.error) child.kill(); }
    fs.closeSync(log);
  }
};
