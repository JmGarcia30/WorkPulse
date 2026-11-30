# Revision 2: Predictive and Prescriptive Analytics

> Integration checkout note: this document preserves the independent analytics save context (commit 53da932, originally 40 checks). This checkout now combines that revision with retention commit 49bee1b. The current verification JSON and screenshots were regenerated with 46 analytics-side checks; see [the combined report](../combined-revisions/IMPLEMENTATION_REPORT.md) for current combined results and history.

Implemented in `G:/CAPSTONE/WorkPulse-retention` on `revision/predictive-prescriptive-analytics`.
Base commit: `a262ebaa8234980ba7f7f02e05000fb21f18883b`.

## Independent analytics save authorized

The user explicitly authorized saving this independent analytics implementation despite the missing retention ancestor. Its 40 technical checks pass on base a262eba. The required retention commit `49bee1bdb89be441dee4da768869e489953f6cc2` exists on `revision/data-retention-review`; it is not part of this independent branch's history.

This commit saves analytics only. Combined retention/analytics verification is a separate integration step on `revision/combined-capstone-revisions`, based on the completed retention revision. This report does not claim the retention implementation is present in the independent analytics branch.

## Inspection and scope

The existing analytics module has tenant-scoped workforce, attendance, leave, payroll and probation read models, a server-rendered dashboard, and a Pro PDF report. Basic returns a workforce summary before any full-analytics aggregates run. Full access uses the existing `advancedAnalytics` entitlement, including its legacy-access exception.

The schema already provides the required history:

- `DailyAttendanceRecord`: organization, employee, attendance date, stored outcome, disposition and finalization timestamp.
- `Application`: application timestamp and archive timestamp; tenant ownership follows its `Job.organizationId`.
- Current employment records provide the existing employee-category cohort.

No schema migration, forecast persistence, external AI dependency or production-data change was needed. Schema/data availability was verified with disposable synthetic records; production organizations' historical coverage was not queried. Runtime eligibility is evaluated separately for every organization and attendance cohort.

The requested branch was already checked out in the original worktree. The retention worktree checked out that same branch with Git's shared-worktree override. The user has authorized committing analytics independently. Git branch references are shared, but original WorkPulse source files are not edited; nothing is pushed or deployed.

## Features

Existing descriptive calculations, date/category filters and PDF sections remain available. The dashboard adds two forecast cards and rule-based HR responses using WorkPulse's existing card, typography, color and table styles.

Each card shows its Monday–Sunday forecast period, estimate when eligible, recent-versus-prior four-week averages with dates, backtest errors, baseline performance, and expandable weekly history and methodology. Unavailable models show a reason and no estimate. Native details controls support keyboard interaction. Tables scroll within cards on small screens.

The Pro PDF now also includes forecast periods, methods, comparisons, individual backtest results, accuracy summaries, recommendations and limitations.

The forecast target is the week immediately following the latest completed week: the current Monday–Sunday calendar week. Current-week records are excluded even when the dashboard is opened partway through that week. This is a whole-week estimate based on the prior completed weeks, not an estimate of only the remaining days. Forecast history is independent of descriptive date filters, with that distinction shown in the interface.

## Forecasting methods and availability

Both forecasts use a fixed four-week simple moving average:

`next weekly estimate = (last week + two weeks ago + three weeks ago + four weeks ago) / 4`

Every week has equal weight. The model has no fitted coefficients, provider calls, random fallback values, seasonal adjustment or causal interpretation.

The query loads 16 completed calendar weeks and requires the latest 12 consecutive weeks to be eligible. Weekly dates follow the organization's timezone. Attendance uses stored date fields; recruitment UTC timestamps are explicitly converted to local dates before bucketing.

### Attendance

The weekly rate is:

`100 × finalized PRESENT records / finalized (PRESENT + ABSENT + INCOMPLETE) records`

Only NORMAL-disposition records finalized by the read's as-of instant qualify. Approved leave, rest days, no-schedule days, open and missing records do not count as absences. Each week requires at least 10 eligible records across at least three attendance dates. Missing or undersupported weeks remain unknown, never zero. Rates stay within 0–100 because inputs are checked and the model averages valid rates.

Attendance respects the dashboard's current-employment category cohort, including an empty cohort.

### Recruitment

The series counts applications by `appliedAt`, including archived applications and all statuses. It forecasts application volume, not hires, candidate quality or suitability.

The first observed activity week is excluded. All completed weeks without retained application records remain unknown, including weeks after initial activity, because there is no independent recording-completeness ledger. No gaps are zero-filled. Unknown weeks suppress forecasts and recommendations. Eligibility still requires 12 consecutive eligible weeks and the existing application-count/activity thresholds; with the conservative unknown-week policy, every required week must contain retained activity. True zero-activity weeks cannot currently be distinguished from missing history.

Recruitment is explicitly organization-wide and independent of the employee-type filter. Candidate applications do not share the current-employee cohort used by attendance.

## Accuracy evaluation

Four rolling-origin, one-week-ahead backtests evaluate the latest four completed weeks. Each prediction uses only the four weeks preceding its held-out target. The comparison baseline predicts the last observed week's value. The model and thresholds are fixed; backtests do not select or tune them.

The interface and report show each held-out week's actual value, prediction and baseline, plus:

- MAE: mean absolute prediction error.
- RMSE: square root of mean squared prediction error.
- Baseline MAE and whether the moving average matches or improves upon it.

Attendance errors use percentage points; recruitment errors use application counts. No percentage-accuracy score or calibrated confidence interval is invented. Forecasts remain visible with a caution when the baseline is more accurate, but cannot generate a recommendation.

### Formulas and measured fixture accuracy

For target week t, the model is `forecast(t) = mean(y[t-4], y[t-3], y[t-2], y[t-1])`.
For each of four held-out weeks, `error = actual - forecast`, `MAE = sum(abs(error)) / 4`, and `RMSE = sqrt(sum(error^2) / 4)`. The baseline for a held-out week is `y[t-1]`.

The final disposable-database/browser fixture produces:

| Metric | Attendance | Recruitment after the timezone-boundary fixture |
| --- | --- | --- |
| Weekly forecast | 80.00% | 2.25 applications (displayed as 2.3) |
| Backtest MAE | 0.00 percentage points | 0.25 applications |
| Backtest RMSE | 0.00 percentage points | 0.50 applications |
| Baseline MAE | 0.00 percentage points | 0.25 applications |

The recruitment held-out actual counts are 2, 2, 2, 3; each held-out prediction and baseline is 2. The changed latest count also changes the forecast, demonstrating data-driven output. Pure model tests additionally verify a rising series with MAE/RMSE 2.5 versus baseline MAE 1 (recommendations suppressed), a noisy attendance decline with MAE 10 versus baseline MAE 12.5, and noisy recruitment changes with MAE 2 versus baseline MAE 2.5 (documented rule responses generated).

A new mutation test changes a held-out target and all subsequent weeks while preserving its preceding training observations. The earlier fold's prediction remains unchanged; the held-out actual and final forecast change. This verifies chronological input separation and that predictions are not hardcoded.

**Historical-availability limit:** these are retrospective metrics on the records retained today and the current employment cohort. The schema has no immutable record-version/ingestion ledger for reconstructing precisely what was stored at each earlier origin. Later attendance corrections, historical imports/backdating, deletions and current category changes can affect the historical series. No future target values enter the moving-average formula, but original point-in-time data availability cannot be independently certified. The UI and PDF disclose this distinction. The fixture results are not real-organization accuracy claims.

## Prescriptive rules

Recommendations require sufficient history, model MAE no worse than the baseline, matching observed/forecast direction, and a projected change larger than the backtest MAE.

Materiality compares the latest four-week average with the preceding four weeks:

- Attendance decline: at least three percentage points. Suggest reviewing team schedule coverage, record completeness, workload and scheduling support with HR.
- Recruitment increase: at least two applications and at least 20% of the prior average, implemented as the larger threshold. Suggest reserving screening time and reviewing interview capacity.
- Recruitment decline: the same materiality rule. Suggest reviewing job visibility, channel activity and requisitions before changing outreach.

Every suggestion includes the observed change, forecast, thresholds and model/baseline errors. Otherwise the dashboard reports no verified actionable trend. These are deterministic planning rules, not statistical-significance or causality claims. They produce no individual employee risk scores, candidate ranking, automated hiring, termination, discipline or other employment decisions.

## Access and isolation

Existing request guards and subscription checks are preserved. Only HR administrators and organization administrators can view analytics. Full forecast reads occur after persisted actor/role/organization validation and only on the FULL branch. Basic and expired Pro retain their existing workforce-summary behavior; legacy access remains governed by the existing entitlement function.

Attendance queries scope both records and their joined employees to the authenticated organization. Recruitment scopes applications through their owning jobs. Prisma parameter binding handles organization IDs, dates, timezones and cohort IDs. No request parameter chooses the tenant. New forecast payloads contain aggregate periods, rates/counts and model evidence, without employee identifiers. No new mutation endpoint or employment action was introduced.

## Verification results

Final verification: **40 recorded technical checks passed**, with no failed entries in [verification.json](verification.json).

| Verification | Result |
| --- | --- |
| Prisma client generation and schema validation | Passed |
| Entire existing migration chain on disposable PostgreSQL | Passed |
| Forecast arithmetic, invalid/sparse/gapped history, bounds, calendar boundaries, baseline evaluation and recommendation rules | Passed: 11 test groups |
| Existing descriptive analytics regression | Passed: 44 assertions |
| Existing subscription domain regression | Passed |
| New aggregate-data and security integration assertions | Passed: 18 checks |
| Production Next.js webpack build, including framework type checking | Passed |
| Explicit TypeScript check without incremental artifacts | Passed |
| ESLint on analytics files, dashboard, report route and new test harnesses | Passed |
| Production-build Chrome checks | Passed: 12 checks |
| Final completion assertion | Passed |
| Git whitespace/diff check | Passed |

Database/security coverage includes retained and archived application counts, current-week exclusion, deterministic backtesting, local Monday boundaries across UTC Sunday, attendance category isolation, empty/foreign tenants, aggregate-only forecast payloads, Basic and expired-Pro restrictions, report entitlement denial, forged organizations, stale roles and read-only attendance behavior.

Chrome coverage includes populated forecasts, preserved descriptive sections, expandable methodology/history/backtests, mobile page width and card containment with expanded tables, sparse history, Pro PDF export, Basic PDF denial, and completed-navigation checks for manager, cross-tenant and anonymous denial. Desktop (1440 by 1100) and mobile (390 by 844) output were both visually inspected; expanded card content wraps correctly.

Committed evidence includes [mobile](analytics-mobile.png) and [desktop](analytics-desktop.png) screenshots and [verification.json](verification.json). Raw build, model, regression, TypeScript and lint logs are retained locally but ignored as generated artifacts. Empty TypeScript/lint logs indicate successful checks with no diagnostics. Zero forecast error in stable synthetic fixtures is expected and is not a claim about real-world accuracy.

### Reproduction

From the specified retention worktree:

```powershell
node scripts/test-predictive-local.cjs
```

The harness overrides database URLs with a loopback-only disposable database on port 55439, applies migrations there, creates synthetic tenants, builds locally, runs checks, starts the production build on port 3149, and launches hidden headless Chrome. Server and database processes stop when it finishes. Generated database/browser files remain in ignored local directories. No production connection is required.

Prerequisites are the repository's installed dependencies, the existing local `embedded-postgres@17.10.0-beta.17` installation under `.retention-local/node_modules`, Chrome at `C:/Program Files/Google/Chrome/Application/chrome.exe`, and available local ports 55439, 3149 and 9257. The harness deliberately restricts execution to this worktree. It is a Windows local verification harness, not a portable CI setup.

The pure model tests can run independently with:

```powershell
node node_modules/tsx/dist/cli.mjs scripts/test-predictive-model.ts
```

## Final audit and repository state

The finalization audit corrected an unsupported zero-fill assumption in recruitment. Empty weeks now have an observed stored-record count of zero but an analytical value of null (unknown), and suppress both the prediction and its recommendations. Four new database assertions delete only disposable fixture records inside rollback transactions and verify missing attendance/recruitment weeks stay unknown and cannot produce recommendations. Two new unit groups verify unknown recruitment history and target/future-value separation.

Recommendation thresholds are documented constants, while comparisons, forecast values, errors, competitive-baseline status and evidence text are computed from actual analytical results. Responses now refer to the forecast week and evidence includes its actual start/end dates.

The original desktop artifact showed only the page header at a small default viewport. It was replaced with a 1440-by-1100 capture of the forecast section. The 390-by-844 mobile capture was regenerated. Both were visually reviewed; cards fit, text wraps, and detailed tables scroll within the cards. No real employee or applicant data appears in the screenshots.

All 23 changed files were reviewed for sensitive content, including 21 text files and two synthetic screenshots. Pattern checks found no private keys, provider tokens, literal session JWTs or remote database credentials. The fixed database password is a documented disposable loopback fixture credential; the session signing secret and test JWTs are generated at runtime and not written into reports. Environment files, database clusters and browser profiles remain ignored.

No retention implementation file, schema or migration was edited by Revision 2. The only path shared with the retention commit's changed-file list is .gitignore, where local verification directories are ignored. This static comparison does not replace testing the combined implementation after the missing retention dependency is resolved.

Save scope: analytics source, tests, this report, the JSON verification summary and synthetic screenshots. Raw logs, environment files, database clusters, dependencies and browser profiles are excluded. This independent revision is being committed locally with explicit user authorization. Combined revision history, conflict resolutions and combined verification belong in the subsequent integration report. No push, deployment, production-data modification or landing-page work is authorized.

## Limitations

- Twelve-week eligibility is deliberately conservative; small or newly onboarded organizations may have no forecast.
- Four backtests are a small evaluation sample. They measure recent retained-history error, not guaranteed future performance.
- The current-week estimate does not incorporate already observed current-week activity or forecast additional future weeks.
- The model does not account for holidays, academic cycles, seasonality, campaigns, changing vacancies, future schedules or workforce changes.
- Attendance estimates describe eligible recorded workdays, not every scheduled employee or missing attendance record.
- Weekly attendance rates have equal weight despite potentially different weekly record counts.
- Application completeness has no independent ingestion/uptime ledger. Weeks without retained records therefore remain unknown, rather than presumed zero, even if genuine zero activity is plausible. Deleted records and imported/backdated applications can still distort retained counts. Archived applications are included.
- Historical versions and original ingestion times are not reconstructed; accuracy is retrospective on currently retained data, not an independently verified point-in-time replay.
- The independent analytics branch excludes the retention commit by explicit user authorization. Retention functionality must be verified on the separate combined integration branch.
- Current employment category is used for historical attendance cohorts, matching existing dashboard semantics.
- Rules may intentionally produce no suggestion when a simpler baseline wins, the signal is small, or evidence is incomplete.
- Production history and real-world model accuracy were not assessed. No external AI service, production writes, deployment or employment automation was introduced.
