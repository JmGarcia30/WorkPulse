/* eslint-disable @typescript-eslint/no-require-imports -- Isolated PostgreSQL integration runner with controlled Next.js boundaries. */
const fs = require('node:fs'), path = require('node:path'), cp = require('node:child_process'), Module = require('node:module');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
if (!['workpulse-retention', 'workpulse-combined'].includes(path.basename(root).toLowerCase())) throw Error('RETENTION_WORKTREE_REQUIRED');
const local = path.join(root, '.retention-local');
const artifacts = path.join(local, 'review-artifacts');
fs.mkdirSync(artifacts, { recursive: true });
const directory = fs.mkdtempSync(path.join(local, 'db-'));
const url = 'postgresql://retention:local-test-only@127.0.0.1:55432/workpulse_retention_disposable';
Object.assign(process.env, { DATABASE_URL: url, NODE_ENV: 'test' });
for (const key of ['VERCEL', 'VERCEL_ENV', 'DIRECT_URL']) delete process.env[key];
const original = Module._load;
let db, pg, tenantAllowed = true, uploadCount = 0, deliveryCount = 0, policyDuringUpload;
Module._load = function(name, parent, main) {
  if (name === 'server-only') return {};
  if (name === '@/lib/db/prisma' || name === '../src/lib/db/prisma') return { prisma: db };
  if (name === 'next/navigation') return { redirect: location => { const error = Error('REDIRECT'); error.location = location; error.digest = 'NEXT_REDIRECT'; throw error; } };
  if (name === '@/features/hiring/document-access') return { candidatePortalMatchesRequestTenant: async () => tenantAllowed };
  if (name === './candidate-access' && parent?.filename.endsWith('careers' + path.sep + 'actions.ts')) return { issueCandidateLink: async () => { deliveryCount++; } };
  if (name === '@/lib/storage') return { localStorageProvider: { upload: async () => { uploadCount++; if (policyDuringUpload) await policyDuringUpload(); return { storageKey: 'synthetic/resume.pdf' }; } } };
  return original.call(this, name, parent, main);
};
require('tsx/cjs');
const checks = [];
function pass(name) { checks.push(name); console.log('PASS ' + name); }
async function redirected(fn, fragment) { await assert.rejects(fn, error => error.location?.includes(fragment)); }
async function main() {
  const { default: EmbeddedPostgres } = await import('../.retention-local/node_modules/embedded-postgres/dist/index.js');
  pg = new EmbeddedPostgres({ databaseDir: directory, port: 55432, user: 'retention', password: 'local-test-only', persistent: true, createPostgresUser: false, initdbFlags: ['--encoding=UTF8', '--locale=C'], postgresFlags: ['-h', '127.0.0.1'], onLog: () => {}, onError: () => {} });
  await pg.initialise(); await pg.start(); await pg.createDatabase('workpulse_retention_disposable');
  const client = pg.getPgClient('workpulse_retention_disposable', '127.0.0.1'); await client.connect();
  try {
    const baseline = path.join(local, 'baseline.prisma');
    fs.writeFileSync(baseline, cp.execFileSync('git', ['show', 'a262eba:prisma/schema.prisma'], { cwd: root }));
    const diff = cp.spawnSync(process.execPath, ['node_modules/prisma/build/index.js', 'migrate', 'diff', '--from-empty', '--to-schema-datamodel', baseline, '--script'], { cwd: root, env: process.env, encoding: 'utf8' });
    if (diff.status !== 0) throw Error(diff.stderr);
    await client.query(diff.stdout);
    await client.query(`INSERT INTO "Organization" (id,name,slug,"updatedAt") VALUES ('legacy-org','Legacy','legacy',NOW());
      INSERT INTO "Job" (id,"organizationId",title,slug,department,"employmentType",location,description,responsibilities,qualifications,requirements,"updatedAt") VALUES ('legacy-job','legacy-org','Legacy','legacy','HR','Full-Time','Local','','','','',NOW());
      INSERT INTO "Applicant" (id,"firstName","lastName",email,phone,"updatedAt") VALUES ('legacy-applicant','Legacy','Candidate','legacy@fixture.invalid','000',NOW());
      INSERT INTO "Application" (id,"jobId","applicantId","coverLetter","updatedAt") VALUES ('legacy-application','legacy-job','legacy-applicant','Legacy',NOW());`);
    await client.query(fs.readFileSync(path.join(root, 'prisma/migrations/20261116000100_data_privacy_retention/migration.sql'), 'utf8'));
  } finally { await client.end(); }
  const { PrismaClient } = require('@prisma/client'); db = new PrismaClient({ datasources: { db: { url } }, log: [] });
  const legacy = await db.application.findUniqueOrThrow({ where: { id: 'legacy-application' } });
  assert.equal(legacy.privacyAcknowledgedAt, null); assert.equal(legacy.coverLetter, 'Legacy');
  await assert.rejects(db.application.update({ where: { id: legacy.id }, data: { privacyNoticeVersion: 'partial-evidence' } }));
  pass('Additive migration preserves legacy data, rejects partial evidence and never invents acknowledgment');
  const domain = require('../src/features/retention/domain.ts');
  assert.equal(domain.addCalendarMonths(new Date('2024-01-31T12:30:00Z'), 1).toISOString(), '2024-02-29T12:30:00.000Z');
  assert.equal(domain.addCalendarMonths(new Date('2024-02-29T00:00:00Z'), 12).toISOString(), '2025-02-28T00:00:00.000Z');
  const leap = new Date('2024-02-29T12:30:00Z');
  assert.equal(domain.addRetentionDuration(leap, { amount: 1, unit: 'days' }).toISOString(), '2024-03-01T12:30:00.000Z');
  assert.equal(domain.addRetentionDuration(leap, { amount: 1, unit: 'years' }).toISOString(), '2025-02-28T12:30:00.000Z');
  const jan = new Date('2024-01-31T12:30:00Z');
  assert.equal(domain.addRetentionDuration(jan, { amount: 1, unit: 'months' }).toISOString(), domain.addRetentionDuration(jan, 1).toISOString());
  assert.equal(domain.addRetentionDuration(jan, { amount: 30, unit: 'days' }).toISOString(), '2024-03-01T12:30:00.000Z');
  assert(!domain.periodsSchema.safeParse({ ...domain.proposedPeriods, activeEmployees: { amount: 101, unit: 'years' } }).success);
  assert.equal(domain.reviewTiming(null, 12).status, 'Review required: missing lifecycle date');
  assert.equal(domain.reviewTiming(new Date(), undefined).status, 'Policy approval required');
  assert.equal(domain.reviewTiming(new Date('2025-01-01'), 12, new Date('2026-01-01')).status, 'Review required');
  assert(domain.reviewTiming(new Date('2025-01-20'), 12, new Date('2026-01-01')).status.startsWith('Approaching'));
  for (const role of [...Object.values(require('@prisma/client').Role), '']) assert.equal(domain.canManageRetention(role), ['HR_ADMIN', 'ORGANIZATION_ADMIN'].includes(role));
  assert.equal(domain.applicationCategory({ status: 'REJECTED', linked: true, jobStatus: 'CLOSED' }), 'hiredApplications');
  pass('Calendar boundaries, review thresholds, missing dates, role matrix and employment precedence');
  const org = await db.organization.create({ data: { name: 'Retention Fixture', slug: 'retention-fixture', contactEmail: 'hr@fixture.invalid' } });
  const foreign = await db.organization.create({ data: { name: 'Foreign Fixture', slug: 'foreign-fixture' } });
  const hr = await db.user.create({ data: { organizationId: org.id, role: 'HR_ADMIN', name: 'HR Fixture', email: 'hr@retention.invalid' } });
  const manager = await db.user.create({ data: { organizationId: org.id, role: 'HIRING_MANAGER', name: 'Manager Fixture', email: 'manager@retention.invalid' } });
  const actor = { userId: hr.id, organizationId: org.id, role: hr.role, email: hr.email, name: hr.name };
  const service = require('../src/features/retention/service.ts');
  const notice = require('../src/features/retention/notice.ts').proposedNotice(org.name, org.contactEmail);
  const input = { expectedVersion: 0, noticeVersion: '1.0', noticeBody: notice, periods: domain.proposedPeriods, approvalReference: 'Synthetic organization approval for integration test', approved: true };
  await assert.rejects(service.savePolicy({ ...actor, role: 'HIRING_MANAGER', userId: manager.id }, input), /FORBIDDEN/);
  await assert.rejects(service.savePolicy({ ...actor, organizationId: foreign.id }, input), /FORBIDDEN/);
  await assert.rejects(service.savePolicy(actor, { ...input, approved: false }));
  await assert.rejects(service.savePolicy(actor, { ...input, periods: { ...input.periods, rejectedWithdrawn: -1 } }));
  assert.equal(await db.retentionPolicy.count(), 0);
  await db.user.update({ where: { id: hr.id }, data: { role: 'HIRING_MANAGER' } });
  await assert.rejects(service.savePolicy(actor, input), /FORBIDDEN/);
  await db.user.update({ where: { id: hr.id }, data: { role: 'HR_ADMIN' } });
  const unapprovedJob = await db.job.create({ data: { organizationId: foreign.id, title: 'Unapproved Fixture', slug: 'unapproved-job', department: 'HR', employmentType: 'Full-Time', location: 'Local', description: 'Fixture', responsibilities: 'Fixture', qualifications: 'Fixture', requirements: 'Fixture', status: 'PUBLISHED' } });
  const unapprovedForm = new FormData();
  for (const [key, value] of Object.entries({ jobId: unapprovedJob.id, organizationSlug: foreign.slug, firstName: 'Blocked', lastName: 'Fixture', email: 'blocked-unapproved@fixture.invalid', phone: '00000000000', coverLetter: 'Unapproved fixture', privacyAcknowledgment: 'acknowledged', privacyNoticeVersion: '1.0' })) unapprovedForm.set(key, value);
  await redirected(() => require('../src/features/careers/actions.ts').submitApplicationAction(unapprovedForm), 'error=');
  assert.equal(await db.applicant.count({ where: { email: 'blocked-unapproved@fixture.invalid' } }), 0);
  assert.equal(await db.retentionPolicy.count({ where: { organizationId: foreign.id } }), 0);
  pass('Unapproved organization blocks submissions and persisted role revocation blocks policy publication');
  let policy = await service.savePolicy(actor, input);
  await assert.rejects(service.savePolicy(actor, input), /STALE_POLICY/);
  await assert.rejects(service.savePolicy(actor, { ...input, expectedVersion: 1, noticeBody: notice + ' changed' }), /NEW_NOTICE_VERSION_REQUIRED/);
  const race = await Promise.allSettled([service.savePolicy(actor, { ...input, expectedVersion: 1, noticeBody: notice.replace(/\n/g, '\r\n') }), service.savePolicy(actor, { ...input, expectedVersion: 1 })]);
  assert.equal(race.filter(result => result.status === 'fulfilled').length, 1);
  policy = await db.retentionPolicy.findUniqueOrThrow({ where: { organizationId: org.id } });
  assert.equal(policy.version, 2);
  pass('Organization approval, validation, cross-tenant and role denial, version integrity and concurrent policy updates');
  const makeJob = (organizationId, slug) => db.job.create({ data: { organizationId, title: 'Fixture Job', slug, department: 'HR', employmentType: 'Full-Time', location: 'Local', description: 'Fixture', responsibilities: 'Fixture', qualifications: 'Fixture', requirements: 'Fixture', status: 'PUBLISHED' } });
  const job = await makeJob(org.id, 'fixture-job');
  const foreignJob = await makeJob(foreign.id, 'foreign-job');
  const submit = require('../src/features/careers/actions.ts').submitApplicationAction;
  function form(email, file = false) { const data = new FormData(); for (const [key, value] of Object.entries({ jobId: job.id, organizationSlug: org.slug, firstName: 'Applicant', lastName: 'Fixture', email, phone: '00000000000', coverLetter: 'Synthetic cover letter', privacyAcknowledgment: 'acknowledged', privacyNoticeVersion: '1.0' })) data.set(key, value); if (file) data.set('resume', new File(['synthetic'], 'resume.pdf', { type: 'application/pdf' })); return data; }
  const missing = form('missing@fixture.invalid', true); missing.delete('privacyAcknowledgment');
  await redirected(() => submit(missing), 'error=');
  const forged = form('forged@fixture.invalid', true); forged.set('privacyNoticeVersion', 'forged'); await redirected(() => submit(forged), 'error=');
  const invalidAcknowledgment = form('invalid-acknowledgment@fixture.invalid', true); invalidAcknowledgment.set('privacyAcknowledgment', 'true'); await redirected(() => submit(invalidAcknowledgment), 'error=');
  assert.equal(uploadCount, 0);
  tenantAllowed = false; await redirected(() => submit(form('tenant@fixture.invalid')), '/careers'); tenantAllowed = true;
  await redirected(() => submit(form('candidate@fixture.invalid', true)), '?success=true');
  const application = await db.application.findFirstOrThrow({ where: { jobId: job.id }, include: { applicant: true, documents: true, recruitmentDocuments: true } });
  assert.equal(application.privacyNoticeVersion, '1.0'); assert.equal(application.privacyNoticeSnapshot, notice); assert(application.privacyAcknowledgedAt instanceof Date);
  assert.equal(application.documents.length, 1); assert(application.recruitmentDocuments.length > 0); assert.equal(uploadCount, 1); assert.equal(deliveryCount, 1);
  const beforeAck = application.privacyAcknowledgedAt.toISOString();
  await redirected(() => submit(form('CANDIDATE@fixture.invalid', true)), '?success=true');
  assert.equal(await db.application.count({ where: { jobId: job.id } }), 1); assert.equal(uploadCount, 1);
  assert.equal((await db.application.findUniqueOrThrow({ where: { id: application.id } })).privacyAcknowledgedAt.toISOString(), beforeAck);
  assert.equal((await db.applicant.findUniqueOrThrow({ where: { id: application.applicantId } })).firstName, 'Applicant');
  pass('Server acknowledgment checks precede upload; submission preserves evidence, documents, checklist, duplicate prevention and shared identity');
  const invalidFile = form('bad-file@fixture.invalid'); invalidFile.set('resume', new File(['bad'], 'resume.exe')); await redirected(() => submit(invalidFile), 'error=');
  policyDuringUpload = async () => { await service.savePolicy(actor, { ...input, expectedVersion: 2, noticeVersion: '2.0', noticeBody: notice + '\nNew notice version.' }); policyDuringUpload = undefined; };
  await redirected(() => submit(form('racing@fixture.invalid', true)), 'error=');
  assert.equal(await db.application.count({ where: { applicant: { email: 'racing@fixture.invalid' } } }), 0);
  assert.equal(await db.applicant.count({ where: { email: 'racing@fixture.invalid' } }), 0);
  await assert.rejects(service.savePolicy(actor, { ...input, expectedVersion: 3 }), /NOTICE_VERSION_ALREADY_USED/);
  pass('Upload validation and notice-publication race reject stale acknowledgment; published versions cannot be reused');
  const foreignApplication = await db.application.create({ data: { jobId: foreignJob.id, applicantId: application.applicantId, coverLetter: 'Foreign tenant record' } });
  const review = { targetType: 'APPLICATION', targetId: application.id, action: 'PROTECTION_UPDATED', reason: 'Synthetic legal hold authority reference', legalHold: true, mandatoryPreservation: true, expectedEventId: '' };
  await assert.rejects(service.recordReview(actor, { ...review, targetId: foreignApplication.id }), /RECORD_NOT_FOUND/);
  await assert.rejects(service.recordReview({ ...actor, role: 'HIRING_MANAGER' }, review), /FORBIDDEN/);
  await service.recordReview(actor, review);
  await assert.rejects(service.recordReview(actor, review), /STALE_REVIEW/);
  const held = await db.retentionEvent.findFirstOrThrow({ where: { targetId: application.id }, orderBy: { createdAt: 'desc' } });
  await service.recordReview(actor, { ...review, action: 'REVIEW_RECORDED', expectedEventId: held.id });
  await assert.rejects(db.retentionEvent.update({ where: { id: held.id }, data: { reason: 'Tamper attempt' } }));
  await assert.rejects(db.retentionEvent.delete({ where: { id: held.id } }));
  pass('Cross-tenant review denial, legal hold and mandatory preservation, stale-review protection and database-enforced append-only audit');
  const read = require('../src/features/retention/read-model.ts');
  await db.application.update({ where: { id: application.id }, data: { status: 'REJECTED' } });
  await db.applicationStatusHistory.create({ data: { applicationId: application.id, fromStatus: 'APPLIED', toStatus: 'REJECTED', changedById: hr.id, createdAt: new Date('2020-01-01') } });
  let dashboard = await read.retentionDashboard(actor);
  assert(dashboard.rows.some(row => row.id === application.id && row.status === 'Review required'));
  assert(!dashboard.rows.some(row => row.id === foreignApplication.id));
  assert(dashboard.events.some(event => event.id === held.id && event.snapshot.legalHold));
  await assert.rejects(read.retentionDashboard({ ...actor, role: 'HIRING_MANAGER' }), /FORBIDDEN/);
  pass('Read model tenant isolation, overdue queue, hold persistence after review and unauthorized read denial');
  // Reuse the established readiness fixture against this fresh local database.
  const filename = path.join(root, 'scripts/test-h1-employee-core.ts');
  let source = fs.readFileSync(filename, 'utf8').split('async function main()')[0];
  source = source.replace('contractExecutedAt: new Date(),', 'contractExecutedAt: input.startDate,');
  const fixture = new Module(filename, module); fixture.filename = filename; fixture.paths = Module._nodeModulePaths(path.dirname(filename));
  fixture._compile(require('typescript').transpileModule(source + '\nmodule.exports = { createReadyApplication };', { compilerOptions: { module: require('typescript').ModuleKind.CommonJS, target: require('typescript').ScriptTarget.ES2022, esModuleInterop: true } }).outputText, filename);
  const ready = await fixture.exports.createReadyApplication({ organizationId: org.id, actorUserId: hr.id, category: 'NON_TEACHING', email: 'conversion@fixture.invalid', firstName: 'Conversion', jobSuffix: 'retention-conversion', startDate: new Date('2026-06-30T00:00:00Z') });
  await db.application.update({ where: { id: ready.application.id }, data: { privacyNoticeVersion: '1.0', privacyAcknowledgedAt: new Date(), privacyNoticeSnapshot: notice } });
  const hiringPolicy = require('../src/features/hiring/document-policy.ts').resolveHiringDocumentPolicy(org, 'NON_TEACHING');
  const templates = require('../src/features/hiring/onboarding-pipeline.ts').getOnboardingTaskTemplates(hiringPolicy, 'NON_TEACHING');
  const onboarding = await db.onboardingProcess.findUniqueOrThrow({ where: { applicationId: ready.application.id } });
  await db.onboardingTask.createMany({ data: templates.map(template => ({ onboardingProcessId: onboarding.id, title: template.title, type: template.type, isRequired: template.isRequired, status: 'VERIFIED', verifiedAt: new Date(), verifiedById: hr.id })) });
  const convert = require('../src/features/employees/conversion.ts').convertApplicationToEmployee;
  const conversionInput = { applicationId: ready.application.id, organizationId: org.id, actorUserId: hr.id, probationStandardsConfirmed: true };
  await assert.rejects(convert({ ...conversionInput, organizationId: foreign.id }));
  const converted = await convert(conversionInput);
  const employee = await db.employee.findUniqueOrThrow({ where: { id: converted.employeeId }, include: { employmentRecords: true } });
  assert.equal(employee.sourceApplicationId, ready.application.id); assert.equal(employee.applicantId, ready.applicant.id); assert.equal(employee.employeeStatus, 'ACTIVE'); assert.equal(employee.employmentRecords.length, 1);
  const convertedApp = await db.application.findUniqueOrThrow({ where: { id: ready.application.id } });
  assert.equal(convertedApp.privacyNoticeVersion, '1.0'); assert.equal(convertedApp.status, 'HIRED');
  assert((await convert(conversionInput)).idempotent);
  dashboard = await read.retentionDashboard(actor);
  assert.equal(dashboard.rows.find(row => row.id === ready.application.id).category, 'hiredApplications');
  assert.equal(dashboard.rows.find(row => row.id === ready.application.id).dueAt, null);
  assert(dashboard.rows.find(row => row.id === employee.id).safeguards.some(text => text.includes('preservation required')));
  assert.equal(await db.retentionEvent.count({ where: { organizationId: foreign.id } }), 0);
  pass('Applicant-to-employee conversion, source links, notice evidence, employment preservation, tenant denial and idempotency');
  // Preserve actual employment, compensation and historical payroll fixture rows.
  const compensation = await db.employeeCompensation.create({ data: { organizationId: org.id, employeeId: employee.id, compensationType: 'MONTHLY', baseRate: '36000', payFrequency: 'MONTHLY', effectiveFrom: new Date('2026-06-30') } });
  const payrollPeriod = await db.payrollPeriod.create({ data: { organizationId: org.id, name: 'Retention historical payroll fixture', periodStart: new Date('2026-07-01'), periodEnd: new Date('2026-07-31'), payDate: new Date('2026-07-31'), status: 'FINALIZED', finalizedAt: new Date(), finalizedById: hr.id } });
  const payrollEntry = await db.payrollEntry.create({ data: { organizationId: org.id, employeeId: employee.id, payrollPeriodId: payrollPeriod.id, employeeCompensationId: compensation.id, baseAmount: '36000', grossAmount: '36000', totalDeductions: '0', netAmount: '36000', status: 'FINALIZED', calculationSnapshot: { syntheticRetentionFixture: true, recordedNet: '36000.00' } } });
  async function protectedData() {
    return JSON.stringify(await Promise.all([
      db.employmentRecord.findMany({ where: { employeeId: employee.id }, orderBy: { id: 'asc' } }),
      db.employeeCompensation.findUniqueOrThrow({ where: { id: compensation.id } }),
      db.payrollPeriod.findUniqueOrThrow({ where: { id: payrollPeriod.id } }),
      db.payrollEntry.findUniqueOrThrow({ where: { id: payrollEntry.id } }),
      db.recruitmentDocument.findMany({ where: { applicationId: ready.application.id }, orderBy: { id: 'asc' } }),
    ]));
  }
  const beforeProtection = await protectedData();
  const activeHold = { ...review, targetType: 'EMPLOYEE', targetId: employee.id, expectedEventId: '' };
  await service.recordReview(actor, activeHold);
  assert.equal(await protectedData(), beforeProtection);
  await db.employee.update({ where: { id: employee.id }, data: { applicantId: null } });
  const legacyLinkDashboard = await read.retentionDashboard(actor);
  const legacyLinkedApplication = legacyLinkDashboard.rows.find(row => row.id === ready.application.id);
  assert.equal(legacyLinkedApplication.category, 'hiredApplications');
  assert.equal(legacyLinkedApplication.status, 'Preserved during employment');
  assert(legacyLinkedApplication.linkedIds.includes(employee.id));
  assert(legacyLinkDashboard.events.some(event => event.targetId === employee.id && event.snapshot.legalHold));
  await db.employee.update({ where: { id: employee.id }, data: { applicantId: ready.applicant.id } });
  pass('Legacy source-application employment link retains active preservation and linked legal holds without applicantId');
  pass('Active employee legal hold preserves employment, recruitment documents and finalized payroll/compensation snapshots');
  // Every retention category and fallback is exercised without deleting records.
  await db.job.update({ where: { id: job.id }, data: { status: 'CLOSED' } });
  const closedPerson = await db.applicant.create({ data: { firstName: 'Closed', lastName: 'Fixture', email: 'closed@fixture.invalid', phone: '000' } });
  const closed = await db.application.create({ data: { jobId: job.id, applicantId: closedPerson.id, coverLetter: 'Closed fixture' } });
  dashboard = await read.retentionDashboard(actor);
  assert.equal(dashboard.rows.find(row => row.id === closed.id).category, 'closedApplications');
  assert.equal(dashboard.rows.find(row => row.id === closed.id).anchor, null);
  const closedDate = new Date('2020-02-01T00:00:00Z');
  await db.accountSecurityEvent.create({ data: { organizationId: org.id, subjectIdentifier: job.id, actorIdentifier: hr.id, action: 'JOB_CLOSED', success: true, createdAt: closedDate } });
  await db.accountSecurityEvent.create({ data: { organizationId: org.id, subjectIdentifier: job.id, actorIdentifier: hr.id, action: 'JOB_ARCHIVED', success: true } });
  await db.employee.update({ where: { id: employee.id }, data: { employeeStatus: 'SEPARATED' } });
  dashboard = await read.retentionDashboard(actor);
  assert.equal(dashboard.rows.find(row => row.id === employee.id).status, 'Review required: missing lifecycle date');
  await db.employeeSeparationCase.create({ data: { organizationId: org.id, employeeId: employee.id, separationType: 'OTHER', reason: 'Synthetic completed separation', policySnapshot: {}, initiatedById: hr.id, requestKey: 'retention-separated-fixture', requestFingerprint: 'fixture', status: 'COMPLETED', completedAt: new Date(), proposedEffectiveDate: new Date('2026-07-01T00:00:00Z') } });
  const lastEmployeeEvent = await db.retentionEvent.findFirstOrThrow({ where: { organizationId: org.id, targetType: 'EMPLOYEE', targetId: employee.id }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] });
  const employeeHold = { ...review, targetType: 'EMPLOYEE', targetId: employee.id, expectedEventId: lastEmployeeEvent.id };
  await service.recordReview(actor, employeeHold);
  dashboard = await read.retentionDashboard(actor);
  assert.equal(dashboard.rows.find(row => row.id === closed.id).anchor.toISOString(), closedDate.toISOString());
  assert.equal(dashboard.rows.find(row => row.id === employee.id).category, 'separatedEmployees');
  assert.equal(dashboard.rows.find(row => row.id === ready.application.id).anchor.toISOString(), '2026-07-01T00:00:00.000Z');
  assert(dashboard.events.some(event => event.targetId === employee.id && event.snapshot.legalHold));
  const latest = await db.retentionEvent.findFirstOrThrow({ where: { targetId: application.id }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] });
  await service.recordReview(actor, { ...review, expectedEventId: latest.id, legalHold: false, mandatoryPreservation: false, reason: 'Synthetic authorized release reference' });
  assert.equal(await db.application.count({ where: { id: application.id } }), 1);
  assert.equal(await db.document.count({ where: { applicationId: application.id } }), 1);
  assert.equal(await db.employmentRecord.count({ where: { employeeId: employee.id } }), 1);
  assert.equal(await protectedData(), beforeProtection);
  const withdrawnPerson = await db.applicant.create({ data: { firstName: 'Withdrawn', lastName: 'Fixture', email: 'withdrawn@fixture.invalid', phone: '000' } });
  const withdrawn = await db.application.create({ data: { jobId: job.id, applicantId: withdrawnPerson.id, coverLetter: 'Withdrawn fixture', status: 'WITHDRAWN' } });
  const withdrawnAt = new Date('2020-03-01T00:00:00Z');
  await db.applicationStatusHistory.create({ data: { applicationId: withdrawn.id, fromStatus: 'APPLIED', toStatus: 'WITHDRAWN', changedById: hr.id, createdAt: withdrawnAt } });
  const firstPage = await read.retentionDashboard(actor, '', '', '');
  const withdrawnRow = firstPage.rows.find(row => row.id === withdrawn.id);
  assert.equal(withdrawnRow.category, 'rejectedWithdrawn'); assert.equal(withdrawnRow.anchor.toISOString(), withdrawnAt.toISOString()); assert.equal(withdrawnRow.status, 'Review required');
  assert(firstPage.rows.every(row => row.id !== foreignApplication.id));
  pass('Closed, active, separated and hired policies use lifecycle evidence; holds propagate to linked rows and release preserves records/documents/employment');
  const payrollRegression = await require('./test-payroll-presentation.ts').runPayrollPresentation(db);
  assert(payrollRegression.passed);
  fs.writeFileSync(path.join(artifacts, 'payroll-ess-results.json'), JSON.stringify({ passed: true, assertions: payrollRegression.assertions, isolatedLocalDatabase: true }, null, 2) + '\n');
  pass('Payroll generation/finalization, HR and ESS payslip parity, tenant/role restrictions and immutable snapshots');
  const result = { passed: true, checks, database: { host: '127.0.0.1', port: 55432, name: 'workpulse_retention_disposable', productionAccessed: false }, checkedAt: new Date().toISOString() };
  fs.writeFileSync(path.join(artifacts, 'integration-results.json'), JSON.stringify(result, null, 2) + '\n');
  if (process.env.RETENTION_BROWSER === '1') { Module._load = original; await require('./test-retention-browser.cjs')({ db, org, hr, job, manager, foreign }); }
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(async () => {
  if (db) await db.$disconnect();
  if (pg) {
    await pg.stop();
    // The dependency's exit hook forces success on beforeExit and calls an async
    // callback without arguments on exit. Our explicit cleanup replaces both.
    const exitHooks = require('../.retention-local/node_modules/async-exit-hook');
    for (const event of exitHooks.hookedEvents()) exitHooks.unhookEvent(event);
  }
  Module._load = original;
});
