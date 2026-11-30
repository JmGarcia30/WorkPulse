# Combined Capstone Revisions: Retention and HR Analytics

## Result and history

Both revisions are integrated locally on `revision/combined-capstone-revisions` in `G:/CAPSTONE/WorkPulse-combined`. All recorded combined checks pass. The final integration commit is a two-parent merge; its hash is reported after creation rather than embedded into its own content.

| Revision | Commit |
| --- | --- |
| Common base | a262ebaa8234980ba7f7f02e05000fb21f18883b |
| Completed retention revision / first merge parent | 49bee1bdb89be441dee4da768869e489953f6cc2 |
| Independent analytics revision / second merge parent | 53da9329caaa66f003034c5a8d87fad3240def4f |

The independent analytics commit uses the requested message: `feat: implement predictive and prescriptive HR analytics`. It contains 14 intended implementation, test and documentation files. Generated raw logs, dependencies, environment files, local databases and browser profiles were excluded.

The integration branch was created from the completed retention branch. The existing `revision/data-retention-review` and `revision/predictive-prescriptive-analytics` branch tips were verified unchanged during combined testing. No main-branch merge, push, deployment, production query/migration, or landing-page revision was performed.

## Conflict and migration review

Both revision tips descend directly from the same common base. Retention changes application privacy/retention workflows and their additive schema; analytics adds aggregate read models, dashboard cards and PDF sections.

The only merge conflict was .gitignore. Its resolution preserves the retention local-runtime exclusion, adds the analytics/combined local-runtime exclusions, and excludes reproducible raw verification logs. Neither revision's application code was removed or rewritten to resolve conflicts.

The combined Prisma schema and migration directory are byte-for-byte identical to the completed retention revision. Analytics introduces no migration. All 52 existing migrations, including `20261116000100_data_privacy_retention`, were applied to a disposable local database; they were also applied in the attendance suite's required private schema. No migration-name or schema conflict was introduced.

Retention and analytics application source were compared against their respective revision commits; their implementations are preserved. Integration-specific code changes are limited to verification: approved worktree guards, combined orchestration, cross-feature fixtures, proper test environments, and reliable test-process exit handling.

## Features verified together

### Privacy, retention and preservation

Tests exercise explicit organization policy publication and audit records, required applicant acknowledgment, server validation before uploads, notice version/snapshot preservation, stale-notice races, duplicate submissions and immutable shared applicant identity.

The retention review dashboard is tested for lifecycle-based categories, overdue/missing-date handling, approved review periods, linked applicant/employee records, legal holds, mandatory preservation and append-only review evidence. Active employment, associated recruitment files, compensation and finalized payroll snapshots remain preserved. Legacy applications keep their original missing acknowledgment rather than receiving invented evidence.

Browser tests use normal HR and Organization Administrator password login and real Server Actions. They verify initial policy approval, notice updates, an unapproved organization remaining closed to submissions, subsequent reopening only after approval, and application acknowledgment persisted against the correct organization notice. Foreign notices and unauthorized managers are rejected.

### Analytics and prescriptions

Descriptive analytics retain their existing calculations and employee-category/date-filter semantics. Forecasts use organization-scoped retained data and display their period, methodology, comparisons, available history, backtest results and insufficient-data states.

Both statistical models use a four-week simple moving average:

`forecast(t) = (y[t-4] + y[t-3] + y[t-2] + y[t-1]) / 4`

Attendance observations are weekly finalized NORMAL-disposition present / (present + absent + incomplete) percentages. Each eligible week requires at least ten records across three dates. Leave, open, missing, rest and no-schedule records are not imputed as absence. Recruitment counts retained applications, including archived records, through the owning job's tenant. Missing application weeks remain unknown, not zero. Twelve consecutive eligible weeks are required.

Four chronological held-out weeks are evaluated with `MAE = mean(abs(actual - prediction))` and `RMSE = sqrt(mean((actual - prediction)^2))`. Each prediction uses only the four weeks preceding its target; the baseline uses the preceding single week. A mutation test confirms that changing a held-out target and later observations cannot influence that earlier fold's prediction, while changing recent data changes the final forecast.

Recommendations use computed comparisons, forecasts and error metrics, not hardcoded predictions. They require a model at least as accurate as the baseline, consistent observed/projected direction, and a change larger than MAE. Attendance declines must reach three percentage points. Recruitment changes must reach the greater of two applications or 20% of the previous average. Actions suggest reviewing scheduling support, screening capacity or recruitment visibility. They make no employment decisions or individual risk scores.

The final synthetic forecast fixture produces attendance 80.00%, with MAE/RMSE/baseline MAE all zero. Recruitment is 2.25 expected applications (displayed as 2.3), with MAE 0.25, RMSE 0.50 and baseline MAE 0.25. These are controlled fixture results, not measured production accuracy.

### Cross-feature safeguards, access and subscriptions

Additional combined tests publish a real synthetic policy, apply legal-hold and mandatory-preservation events to an applicant and employee, and verify:
- Forecast history and results remain unchanged by retention protection metadata.
- Protected records remain visible with audit evidence in the correctly scoped retention queues.
- Analytics preserves policy, application and employment records.

Forecast reads remain behind persisted actor/organization/role validation and the existing FULL entitlement branch. Basic and expired Pro return their existing workforce summaries. Pro PDF export succeeds, Basic export returns 403, and unauthorized/cross-tenant sessions cannot receive analytics. Existing legacy entitlement handling remains unchanged.

Recruitment, employee self-service, attendance, payroll, withholding/statutory calculations and candidate portal security are covered by the existing regression suites as well as the new cross-feature assertions.

## Final test evidence

All entries in [verification.json](verification.json) pass. The combined orchestration records 16 successful suite/completion/protection checks; the nested analytics matrix records 46 successful checks.

| Verification | Final result |
| --- | --- |
| Prisma generation, validation and full local migration chain | Passed |
| Combined production Next.js webpack build | Passed; 61 routes generated |
| Explicit TypeScript check | Passed |
| Targeted lint across both revisions and test harnesses | Passed |
| Analytics-side matrix | 46 checks passed |
| Pure forecast model regression | 11 groups passed |
| Existing descriptive analytics regression | 44 assertions passed |
| Existing attendance regression in private schema | 39 assertions passed |
| Employee self-service account, ownership, role and activation regression | Passed |
| Retention integration | 13 groups passed |
| Retention browser | 10 checks passed |
| Analytics browser | 12 checks passed |
| Recruitment functional regression | 63 groups passed |
| Candidate portal security | 4 groups passed |
| Hiring-policy regression | Passed |
| Payroll / HR and ESS payslip parity | 28 assertions passed |
| Payroll BIR/statutory calculation regression | 56 tests passed |
| Original source-file hashes and revision branch tips | Passed |
| Git conflict-marker / whitespace review | Passed |

Current evidence is also recorded in [analytics verification](../predictive-analytics/verification.json), [retention integration](../retention/integration-results.json), [retention browser](../retention/browser-results.json), and [payroll/ESS verification](../retention/payroll-ess-results.json).

Desktop and mobile screenshots were regenerated and visually reviewed: [analytics desktop](../predictive-analytics/analytics-desktop.png), [analytics mobile](../predictive-analytics/analytics-mobile.png), [retention dashboard](../retention/dashboard-desktop.png), and [application privacy form](../retention/application-mobile.png). They contain only synthetic fixture information or placeholder text. Cards fit their viewports, paragraphs wrap, and detailed analytics tables scroll within their cards.

### Verification adjustments

The attendance regression's safety guard was preserved. Its required `batch3_test_...` schema was provisioned inside the disposable local database and migrated before the suite ran.

The retention queue deliberately excludes unresolved applications on active requisitions. The synthetic cross-feature fixture was corrected to use a closed requisition; no product eligibility rule was weakened.

The standalone candidate-security test expects production-style secure cookies. Its environment was corrected to `NODE_ENV=production`; its email, storage and data dependencies remain mocked. The already-passing database/build/browser suites were retained while only the affected and remaining tests were rerun.

The embedded PostgreSQL package's exit hook could mask a failure exit code. The analytics harness now explicitly unhooks it after cleanup. The combined runner independently verifies the nested completion flags, so neither a zero process status nor stale success files alone can certify the suite.

## Isolation, source preservation and final staging

Testing used only newly created PostgreSQL clusters bound to 127.0.0.1 on ports 55439 and 55432. The attendance schema is private to the former disposable cluster. Browser servers ran locally on ports 3149 and 3139 using the combined production build. Server/database processes were stopped after testing. No production credentials or environment files were copied into the integration worktree.

All 2,694 original tracked working-file content hashes captured before the analytics commit were verified unchanged afterward. No checkout, reset or source edit was performed in the original `G:/CAPSTONE/WorkPulse` directory.

A pre-existing Git bookkeeping condition remains visible: the original worktree and the retention worktree were both attached to the analytics branch before this task. The authorized analytics commit advances that shared reference, so the original worktree's older index appears as inverse staged differences relative to the new analytics HEAD. Its files were not edited or deleted. This status was not reset or otherwise altered in the original directory.

The independent analytics worktree remains at its saved commit. The retention branch remains at its completed retention commit. The integration worktree contains only the merged revisions, verification adaptations and reviewed evidence/documentation. Raw logs, local profiles, generated builds, dependencies and database clusters remain ignored.

Staged text and images were reviewed for credentials/sensitive information. Only synthetic fixture credentials and data are present in test code; actual session secrets and tokens are generated at runtime and are not stored in reports. No real applicant/employee data, private key, provider token, environment file or remote database credential is included.

## Reproduction and limitations

From the integration worktree, with its installed local dependencies and Chrome:

```powershell
node scripts/test-combined-revisions.cjs
```

The harness is deliberately Windows/worktree specific. It requires its own node_modules, the ignored local embedded PostgreSQL package under .retention-local/node_modules, available local ports, and the phase-one original-source hash snapshot for the final preservation check.

Retention periods and notice wording require explicit organization approval; they are not legal compliance conclusions. The feature remains review/preservation only, without automatic deletion, anonymization or optional talent-pool consent processing.

Forecasts require sufficient retained history, estimate the current calendar week from previously completed weeks, and have only four evaluation folds. They do not model seasonality, holidays, staffing changes, future job openings or already observed current-week activity. Missing recruitment weeks cannot be distinguished from genuine zero activity without a completeness ledger and therefore remain unknown.

Backtests are retrospective on currently retained records and current employment cohorts. Original record versions and ingestion timestamps are not reconstructed, so origin-time availability cannot be independently certified. No target/future-week values enter the forecast formula. Confidence intervals and production accuracy claims are not fabricated.

No external AI service, individual risk scoring, automated employment decision, production migration, deployment, push or landing-page work was introduced.
