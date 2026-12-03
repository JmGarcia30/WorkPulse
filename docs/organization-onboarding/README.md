# Organization onboarding and approval

Self-service registration opens a seven-day, email-verified onboarding session. Applicants complete five steps, review their configuration and selected plan, acknowledge the application notice, and submit. A pending or rejected application has no tenant. Approval provisions the tenant through the existing organization initializer, applies its HR configuration and begins a manually approved subscription term. The administrator password becomes usable after the approval email is accepted by the mail provider. A failed notification can be retried without creating another workspace.

The additive migration creates the WorkspaceApplication table and adds optional organization profile and workforce defaults. Existing organizations retain their current setup. Approved applications use the existing branding, schedule, attendance grace, payroll policy, leave type, career portal and subscription records. Employee registration uses the saved department, position, employment-type and pay-frequency defaults. WorkPulse creates no sample workforce or applicants and records no payment.

## Local verification

- Production build, TypeScript, ESLint and PostgreSQL registration regression checks passed.
- The browser used two disposable organizations with different workforce settings. Both completed registration and onboarding. Pending dashboard access was denied, and the applications were visible in Platform Administration.
- The authorized inbox received two verification messages, the approval message and the rejection message. The approved user signed in, saw the logo and workforce defaults, and the rejected workspace stayed unavailable. Database regression checks covered tenant isolation, two distinct approved configurations, session expiry and renewal, duplicate approval, notification retries and the unchanged SAGA fixture.
- AWS release 2c700d3-aws1 was left in place. The new migration and any AWS acceptance run require release approval.

## Screenshots

- [Workspace personalization](screenshots/01-workspace-personalization.png)
- [Review and submit](screenshots/02-review-and-submit.png)
- [Pending approval on mobile](screenshots/03-pending-mobile.png)
- [Platform application queue](screenshots/04-platform-applications.png)

The screenshots show localhost fixtures. Mailbox details are redacted.
