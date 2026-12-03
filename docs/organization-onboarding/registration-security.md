# Registration security deployment

AWS remains on its current release until review approval. Apply the onboarding and registration-security migrations in order on the release database. Confirm that no duplicate pending workspace slugs exist before applying the case-insensitive partial unique index. The onboarding service already serializes submissions for each slug.

## Configure Cloudflare Turnstile

1. In the Cloudflare dashboard, open **Turnstile**, select **Add widget**, and choose **Managed**. Add the canonical public registration hostname `workpulse-54-79-119-77.sslip.io` with no scheme, port, or path. Add only the hostname that serves `/register` and `/register/verify`. The tenant hostnames do not need to be added.
2. In the root-readable `/etc/workpulse/evaluation.env` used by `workpulse.service`, set `TURNSTILE_SITE_KEY` to the public sitekey and `TURNSTILE_SECRET_KEY` to its associated private secret. Keep the secret out of Git, browser variables, shell history, and logs. Configure the variables before activating the new release. The server rejects signup and resend if it cannot validate a challenge.
3. Set `WORKPULSE_REGISTRATION_IP_HEADER=x-forwarded-for` only after confirming the AWS Nginx registration route overwrites that header with `$remote_addr` and the Next.js port is inaccessible from the internet. The application expects one valid IP address, not a forwarded list. Use a separate widget for staging and verify that the provider returns the exact canonical hostname and matching `signup` or `resend` action.
4. Keep the existing platform SMTP settings. Check verified sign-up, resend, approval, and recovery using an authorized mailbox, and check a rejected or expired challenge without generating email.

## Retention and audit

Schedule a daily authenticated HTTPS GET to `/api/cron/registration-cleanup` using the existing `CRON_SECRET` as a bearer token. The endpoint purges up to 500 abandoned drafts and 500 never-verified registrations per run after 30 days of inactivity. It removes their saved logos, draft sessions and pending credentials. It also removes day-old replay claims and ingress counters, and public abuse events after 30 days. Submitted applications and administrator decision records remain. Reviewers can see recent registration activity and application indicators in Platform Administration. Burst events are coalesced, and indicators are review signals.

Verification used a disposable local database. The browser test substitutes the Turnstile widget and Siteverify response, while SMTP and the authorized inbox are real. Complete provider-side testing with the production widget after deployment approval.
