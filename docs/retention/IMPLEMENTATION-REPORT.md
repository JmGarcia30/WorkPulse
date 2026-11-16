# WorkPulse Revision 1: Data Privacy and Retention

Implementation prepared for review on 2026-11-16. No claim of legal compliance is made.

## Workspace and production protection

- All implementation changes are in G:/CAPSTONE/WorkPulse-retention, branch revision/data-retention-review, based on a262eba.
- The original G:/CAPSTONE/WorkPulse directory was inspected read-only. Its original untracked workpulse-panel-video/ directory remains present; its tracked working tree remains unchanged.
- No push, merge, deployment, production query, or production migration was performed. No existing environment files were copied or loaded.
- Database tests create a new PostgreSQL cluster with synthetic data, bound to 127.0.0.1:55432. Test servers are stopped afterward. Local test binaries/data are ignored under .retention-local/.

## Implemented behavior

### Application privacy notice

The existing career form has a fourth section, Data Privacy and Retention, immediately before submission. It explains collection, recruitment processing, restricted access, outcome-dependent retention, employment links and preservation obligations. Applicants can expand the complete approved notice in the form or open the organization-specific page at /careers/[organizationSlug]/privacy.

A required acknowledgment is validated on the server before upload work. New applications record a server timestamp, notice version and exact notice text. The notice is checked again under the same organization lock used by policy publication. Applicant identity, application, acknowledgment evidence and resume metadata are persisted together, so a stale notice cannot leave a new applicant identity behind. Existing shared identities remain immutable through public submissions. Legacy employees whose sourceApplicationId remains populated while applicantId is absent are also resolved within the tenant, so employment preservation and linked holds stay visible. Duplicate submissions preserve the original application/evidence/files and retain the neutral receipt and verification workflow.

Acknowledgment does not authorize optional talent pooling, marketing or other optional processing. No optional-consent processing was enabled by this revision. If such processing is required later, it needs a separate purpose-specific consent workflow and withdrawal handling.

**Activation prerequisite:** new applications are unavailable until the organization publishes an approved notice and policy. Existing records, candidate portals and employment workflows remain available. This is an intentional setup gate; plan initial organization approvals before any release.

### Organization retention configuration

HR and organization administrators can use Organization Settings -> Data Retention, also linked under the existing Settings navigation. Configuration includes an organization approval reference, explicit publication acknowledgment, versioned notice text and five separately configurable periods. Draft values are inactive until approval. Policy changes include complete before/after audit snapshots. Changing notice text requires a new, never-previously-used notice version. Browser textarea line endings are normalized before comparison.

| Category | Initial proposal, requiring organization approval | Calculation anchor |
| --- | --- | --- |
| Rejected / withdrawn applicants | 12 calendar months | Latest matching terminal application-status event |
| Other completed / closed applications | 24 calendar months | Recorded job closure; archive event only when no closure event exists |
| Active / inactive employees | 12 calendar months, review reminder only | Latest employee status event, otherwise employee creation |
| Separated employees | 120 calendar months | Effective date of a completed separation case |
| Employment-linked recruitment | 120 calendar months after separation | Latest completed separation effective date across the person's linked employment records in this organization |

These numbers are discussion proposals, not statutory periods or disposal authority. Active/inactive employment is always preserved. Employment-linked recruitment has no calculated expiry while employment continues or separation/linkage is unresolved. HIRED applications without verifiable employment/separation evidence require review. A later visibility archive does not restart a recorded closure clock. Missing lifecycle dates are flagged for review rather than guessed from mutable updatedAt fields. Calendar-month arithmetic uses UTC and clamps month-end dates; the organization must approve this convention.

The read-only record dashboard displays due dates, reviews due, reviews approaching within 30 days, preservation warnings, legacy acknowledgment gaps and document/checklist references. Application/employee lists use separate pages of up to 50 records; filters and counts explicitly apply to the displayed page. Audit history also has pagination.

### Safe review and preservation

No deletion/anonymization action, scheduled disposal task, or file destruction is implemented. Recording a review keeps records in the queue. Administrators can record legal holds, mandatory-preservation flags and release decisions with a reason; stale edits are rejected. Latest preservation decisions remain effective after a review note. Employment-linked records expose linked holds and preservation warnings. Releasing a flag does not authorize disposal or disable employment/statutory safeguards.

Operations scope applications through job.organizationId and employees through organizationId. Actors come from the existing persisted, tenant-bound session guard; service functions also verify current database membership and role. Employee-only roles, hiring managers and foreign-tenant actors are denied. Audit actor references use a composite tenant/user foreign key.

The global Applicant identity and shared file pointers are not disposal units. This revision never modifies or deletes shared identity, payroll, employment history, statutory evidence or uploads as a retention operation. Any future disposal workflow must resolve shared identities, cross-application/cross-organization references, linked employment and all uploaded-document pointers before destroying anything.

## Minimal additive schema change

- Application: nullable privacyNoticeVersion, privacyAcknowledgedAt, privacyNoticeSnapshot. Legacy records stay NULL; no historical acknowledgment is fabricated. A database CHECK requires either all three fields or none.
- RetentionPolicy: one approved, versioned configuration per organization, including notice text, periods, approval reference and timestamp.
- RetentionEvent: tenant/user-bound append-only policy, review and preservation history with reason, policy revision and JSON snapshot. A PostgreSQL trigger rejects UPDATE/DELETE of audit history.
- Organization/User: inverse Prisma relations only. No retention fields are added to Employee and no existing employment/payroll schema is changed.
- Additive SQL: prisma/migrations/20261116000100_data_privacy_retention/migration.sql. Generated offline and tested only on a fresh local schema containing a legacy application. It has not been applied to any hosted environment.

## Verification

Evidence files: [final checks](final-checks.json), [payroll/ESS results](payroll-ess-results.json), [integration results](integration-results.json), [browser results](browser-results.json), [desktop dashboard](dashboard-desktop.png), [mobile application](application-mobile.png).

The local integration suite covers migration preservation; calendar/leap-year boundaries and review thresholds; role and tenant isolation; organization approval; invalid settings; stale/concurrent policy updates; notice version reuse; server-required acknowledgment; uploaded resume/checklist references; duplicate application and immutable shared identity; invalid files; publication during an upload; current-role checks; legal hold and mandatory preservation; stale review edits; database rejection of audit tampering; overdue/missing-date queues; actual applicant-to-employee conversion, employment/probation links, evidence preservation and idempotency; closed, separated and hired record calculations; linked protection visibility and preservation after release.

Browser verification uses the production build on localhost with synthetic fixtures and real Next.js routing/actions/database writes. It covers normal HR login; policy publication; four-section application rendering and native required validation; mobile layout; actual acknowledged submission/receipt; the complete public notice; foreign-tenant notice denial; and a hiring-manager not-found boundary. Next.js may stream a 200 shell before rendering notFound; the authorization test asserts denial of the rendered page and absence of private configuration, rather than relying on that shell status.

Checks run:

- Prisma validate and generate: passed (existing package.json Prisma configuration deprecation warning remains).
- Full TypeScript check: passed.
- ESLint on all changed TypeScript/TSX/CJS files: passed.
- Next.js production build with webpack: passed using an explicit localhost test URL.
- Local retention integration suite: 13 check groups passed.
- Browser flow: 10 check groups passed, including first-time Organization Administrator approval before reopening.
- Existing candidate security suite: passed with NODE_ENV=production and notice-aware synthetic fixtures.
- Repaired recruitment functional suite: 63 groups passed.
- Existing hiring policy regression: passed.
- Existing BIR/payroll calculation suite: 56 tests passed.
- Existing ESS return-role regression: passed.
- Real local payroll/ESS presentation regression: 28 assertions passed, covering generation/finalization, stored payslip parity, tenant/role denial, missing setup and immutable finalized snapshots.
- git diff --check: passed.

The previously failing scripts/test-hiring-functional-fixes.cjs is now repaired and passes all 63 functional regression groups without an external preload. All original assertions remain, with additional lock and tenant/collision assertions. No tests were skipped and no production authorization, validation or lock was removed. The entire historical regression catalog and all payroll/ESS browser screens were not exercised; focused verification is not full-system certification.

### Reproduce local integration/browser checks (Windows)

Run only from WorkPulse-retention. The runner enforces that worktree directory name, uses baseline commit a262eba, overrides DATABASE_URL to localhost, and never loads environment files.

1. npm ci
2. npm install --prefix .retention-local --no-save --no-audit --no-fund embedded-postgres@17.10.0-beta.17
3. npm run test:retention
4. To include browser checks, first build with DATABASE_URL pointing at a disposable localhost target, then set RETENTION_BROWSER=1 and run npm run test:retention. Chrome must be installed at the existing repository test helper's Windows path. Ports 55432, 3139 and 9249 must be free.

The [embedded-postgres project documentation](https://github.com/leinelissen/embedded-postgres) describes the local runner dependency. It is installed only under ignored test tooling and is not an application runtime dependency. No automated cloud database provisioning is required.

## Files changed

| Files | Purpose |
| --- | --- |
| prisma/schema.prisma; prisma/migrations/20261116000100_data_privacy_retention/migration.sql | Additive policy, audit and application evidence schema |
| src/features/retention/domain.ts; notice.ts; service.ts; actions.ts; read-model.ts; ActionForm.tsx | Validation, proposed notice, tenant/role enforcement, transactional policy/review actions, dates, dashboard data and pending/error feedback |
| src/app/(dashboard)/dashboard/settings/retention/page.tsx | Configuration, preserved-record review queue and audit history |
| src/app/careers/[organizationSlug]/privacy/page.tsx | Complete organization-specific published notice |
| src/components/careers/ApplicationForm.tsx; src/app/careers/[organizationSlug]/[jobSlug]/apply/page.tsx; src/features/careers/actions.ts | Fourth section, approved notice loading and server-persisted acknowledgment |
| src/app/(dashboard)/dashboard/organization/page.tsx; src/components/layout/DashboardSidebarNav.tsx | Existing organization/settings navigation links |
| src/lib/db/prisma.ts | Refresh a stale development client when retention delegates are missing |
| scripts/test-retention-local.cjs; scripts/test-retention-browser.cjs | Reproducible disposable PostgreSQL and real-browser verification |
| scripts/test-hiring-functional-fixes.cjs | Strict standalone mock for tenant registration locking and employee duplicate lookups; all assertions retained |
| scripts/test-hiring-candidate-security.cjs; scripts/workflow-ui-fixture.tsx | Existing fixtures updated for required notice acknowledgment |
| package.json; .gitignore | Test command and ignored local test tools/data |
| docs/retention/* | This report and synthetic verification evidence/screenshots |

## Decisions and limitations requiring review

1. Legal/privacy review is still required for applicable jurisdiction, lawful processing grounds, privacy contact, recipients/service providers, transfers, rights procedure, notice wording, retention triggers, record-specific statutory preservation, claims periods and proposed durations. The UI's organization approval is a recorded administrative decision, not verification of those legal matters.
2. Approve each organization's complete notice and periods before enabling new applications. No default configuration is silently published. Changing a period recomputes review dates against existing lifecycle evidence and is auditable; it never triggers disposal.
3. Missing legacy dates/evidence require human review. Legacy applications are not retroactively marked acknowledged. Active/inactive review intervals are not disposal periods.
4. All expired/due records remain preserved. A separately designed and approved disposal workflow, with hold enforcement and shared-file/reference checks, is still required. Existing unrelated destructive operations were not redesigned by this revision; the new flags do not constitute a complete organization-wide DLP system.
5. Review counts/filters are per page, not organization-wide totals. No scheduled reminders, bulk review, full file inventory or legal-record classification engine is included.
6. Storage upload and the existing post-application checklist/email workflow remain outside the application database transaction. A notice/deadline change or database failure after upload can leave an unreferenced upload; this revision deliberately does not run a cleanup/deletion job. Address orphan-upload reconciliation through a separately approved storage workflow.
7. Migration has only been exercised against a synthetic local database. Hosted-development migration rehearsal and organization acceptance testing remain release prerequisites. No production migration, push, merge or deployment has been performed.

## Final fixes and verification follow-up

### Recruitment regression root cause and correction

The exact failing test was scripts/test-hiring-functional-fixes.cjs. Its standalone fixture lagged behind the existing employee conversion and shared employee-creation APIs:

- conversion.ts and records.ts acquire a parameterized PostgreSQL advisory transaction lock for employee-registration:<organizationId>. The mock exposed neither $queryRaw nor the employee.findFirst duplicate checks used for number allocation and direct-registration email detection.
- Importing server modules directly outside Next.js also needed a replacement for the framework's server-only compilation marker. This is now contained in the test itself; no external preload is required.
- The corrected mock checks the tagged SQL template, exact tenant-scoped lock parameter, case-insensitive number/email lookup and minimal projection. It asserts that conversion and shared employee creation both acquire the lock. Its user lookup now honors the requested database role filter as well as tenant/user IDs.
- Retention independently uses $queryRaw to lock the Organization row FOR UPDATE. That lock serializes notice publication, acknowledgment and review writes. It was not the failing advisory-lock call in this older conversion test, and it remains fully enforced in production and exercised against PostgreSQL by the retention suite.

All readiness, authorization, tenant denial, rollback/conflict simulation, immutable verified-record, rejection/conversion concurrency and conversion-idempotency assertions remain. The repaired test passes 63 groups. Production conversion and employee-creation logic were not changed.

### Additional data-protection correction

A scoped dashboard lookup now includes the direct source-application Employee relation in addition to applicant.employees. This handles legacy rows with a missing Employee.applicantId while retaining the explicit sourceApplicationId link. The relation is filtered by organization, deduplicated and covered by a real-database test that temporarily removes applicantId and verifies active-employment preservation and linked legal-hold visibility. No deletion or anonymization was added.

The expanded local tests also cover withdrawn applicants, all role enum values, persisted HR role revocation, unapproved-organization submission denial, invalid checkbox evidence, partial evidence rejected by the database CHECK, and byte-for-byte preservation of employment, recruitment-document, compensation, payroll-period and finalized payroll-entry snapshots across review/hold/release operations.

### Exact approval steps for HR / Organization Administrators

1. Confirm that the target development/release environment has the additive retention migration and generated Prisma client. Sign into the correct organization's workspace as HR_ADMIN or ORGANIZATION_ADMIN. A hiring manager or employee cannot approve policies.
2. Open Settings -> Organization Settings -> Data Retention, or the Data Retention navigation link. Canonical route: /dashboard/settings/retention. Existing tenant routing supplies /saga or /w/<slug> prefixes when required.
3. If no policy exists, the page states that proposed settings are inactive. Review the entire draft privacy notice and all five proposed periods. Confirm organization-specific privacy contact, purposes, recipients, rights handling, applicable processing grounds, preservation requirements and duration/trigger decisions with the appropriate reviewers.
4. Edit the complete notice and version. Supply an organization approval/review reference and reason (at least 10 characters). Check the explicit organization approval acknowledgment. Defaults are never automatically published.
5. Select Approve and publish policy. On success, confirm Approved policy revision N and its timestamp. In Policy and review audit history, inspect the POLICY_APPROVED entry, actor and before/after snapshot. For first publication the prior snapshot is null. If validation fails, correct the inputs and re-enter any approval reference/checkbox reset by the form; reload stale-policy errors before retrying.
6. Open the matching organization's public job application. Before publication it displays a clear unavailable/configuration message and disables submission. After publication the approved notice/version and complete-notice link appear, with a required applicant acknowledgment. The browser and server both enforce it.
7. Test an acknowledged application in the isolated environment. Confirm the neutral receipt and the application database fields privacyNoticeVersion, privacyAcknowledgedAt and privacyNoticeSnapshot. Missing/invalid acknowledgment, a stale version or no approved policy must fail without creating an application or applicant identity.
8. For later changes, use a new notice version when changing text; previously published versions cannot be reused. Period-only changes may retain unchanged notice text/version, but still create a new approved policy revision and audit record. Neither publication nor review authorizes disposal.

The expanded browser suite verifies both normal HR login/revision publication and a normal Organization Administrator login with no prior notice: absent-policy guidance; a deliberately submitted missing-approval request rejected by the real server action with no policy/audit created; explicit first publication; then public application reopening and persistence of that organization's exact approved notice and acknowledgment. No policy was automatically approved or bypassed.

### Migration requirements and release sequence

The only Revision 1 migration remains prisma/migrations/20261116000100_data_privacy_retention/migration.sql. No additional schema migration was needed for these final fixes. It adds the nullable legacy-safe application evidence fields, RetentionPolicy and RetentionEvent tables, tenant/actor foreign keys and indexes, the complete-evidence CHECK and append-only audit trigger.

An authorized release operator must verify the target connection and existing migration history, rehearse the migration on an isolated development/staging database, and generate the Prisma client before exposing the changed application code. Use the reviewed migration file through Prisma Migrate, not db push, because the custom CHECK and trigger are part of the protection model. Existing historical migrations must already be satisfied. There is no historical acknowledgment backfill and no policy auto-approval/seed.

This session applied SQL only to a new localhost synthetic database built from the inspected pre-revision schema plus this additive migration. It did not replay the entire historical migration chain on a hosted environment and did not run production migration commands. Hosted migration rehearsal remains an operator prerequisite. After schema rollout, organization approval must be completed before that organization's applications reopen.

### Deployment readiness assessment

Revision 1 implementation and its requested scoped verification are ready for technical review and organization acceptance. The former recruitment fixture failure is resolved. Remaining failures in the requested verification set: none. The final localhost database, web server and browser debugging ports were verified closed. The release still requires review of the migration/target, a hosted development or staging rehearsal, organization approval of actual notice text and retention decisions, and legal/privacy review; technical test success does not establish legal compliance. Existing limitations concerning manual legacy review, page-scoped counts, orphan-upload reconciliation and a future separately approved disposal workflow remain.

No production data was accessed or modified, and nothing was pushed, merged or deployed. Revision 2 / Predictive and Prescriptive Analytics has not been started.

### Files changed during this final-fixes follow-up

- scripts/test-hiring-functional-fixes.cjs: complete strict standalone transaction mock and additional lock/role assertions.
- src/features/retention/read-model.ts: same-tenant legacy source-application employment fallback and preservation visibility.
- scripts/test-retention-local.cjs: broader approval/role/withdrawal/evidence coverage, legacy-link regression, actual payroll/employment/document preservation and the existing payroll/ESS integration regression.
- scripts/test-retention-browser.cjs: first-time Organization Administrator approval, rejected missing approval, organization-specific applicant reopening and saved evidence.
- docs/retention/IMPLEMENTATION-REPORT.md, integration-results.json, browser-results.json, validation-summary.json, final-checks.json, payroll-ess-results.json and refreshed synthetic screenshots: current instructions and verification evidence.

No production authorization/validation was weakened, no existing assertions were removed, no tests were skipped, and no new schema migration or application runtime dependency was introduced by this follow-up.
