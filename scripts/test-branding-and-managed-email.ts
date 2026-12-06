import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { readableForeground } from '../src/features/organization-branding/schema';
import { workspaceRouteAllowed } from '../src/lib/tenant/services';
import { emailDeliveryAllowed } from '../src/lib/email/delivery-policy';
import { renderBrandedEmail } from '../src/features/email-integration/test-email-template';
import { managedPlatformSmtpConfig } from '../src/lib/email/managed-delivery';

// 1. Contrast & CSS inheritance safeguards
assert.equal(readableForeground('#E5E7EB'), '#142033', 'Light primary color must pick dark sidebar foreground');
assert.equal(readableForeground('#D8B4A0'), '#142033', 'Warm light primary color must pick dark sidebar foreground');
assert.equal(readableForeground('#006B4F'), '#FFFFFF', 'Dark green primary color must pick white sidebar foreground');
assert.equal(readableForeground('#1A2B4C'), '#FFFFFF', 'Dark navy primary color must pick white sidebar foreground');

const workspaceCss = fs.readFileSync(
  path.join(process.cwd(), 'src/app/(dashboard)/workspace.css'),
  'utf8'
);
assert.match(workspaceCss, /\.wp-workspace\.wp-tenant-shell\s*\{[^}]*color:\s*#282934/s);
assert.match(workspaceCss, /\.wp-content-canvas\s*\{[^}]*color:\s*#282934/s);
assert.match(workspaceCss, /\.wp-workspace\s+\.wp-tenant-sidebar\s*\{[^}]*color:\s*var\(--tenant-primary-foreground/s);

// 2. Email Integration accessible independently of RECRUITMENT
assert.equal(
  workspaceRouteAllowed(['HR', 'PAYROLL'], '/dashboard/settings/email-integration'),
  true,
  'Email Integration route must be allowed without RECRUITMENT'
);
assert.equal(
  workspaceRouteAllowed(['HR'], '/api/email-integration'),
  true,
  'Email Integration API must be allowed without RECRUITMENT'
);
assert.equal(
  workspaceRouteAllowed(['HR'], '/dashboard/hiring/applicants'),
  false,
  'Hiring routes must still require RECRUITMENT'
);

// 3. Delivery policy isolation
const prevDeployment = process.env.WORKPULSE_DEPLOYMENT;
const prevAllowlist = process.env.WORKPULSE_AWS_EMAIL_RECIPIENTS;
process.env.WORKPULSE_DEPLOYMENT = 'aws-evaluation';
process.env.WORKPULSE_AWS_EMAIL_RECIPIENTS = '';

assert.equal(emailDeliveryAllowed('employee@acmecorp.com', 'platform'), true);
assert.equal(emailDeliveryAllowed('employee@acmecorp.com', 'managed', { approvedOrganization: true }), true);
assert.equal(emailDeliveryAllowed('employee@acmecorp.com', 'managed', { approvedOrganization: false }), false);
assert.equal(emailDeliveryAllowed('employee@acmecorp.com', 'smtp'), false);
assert.equal(emailDeliveryAllowed('fake@example.invalid', 'managed', { approvedOrganization: true }), false);

process.env.WORKPULSE_DEPLOYMENT = prevDeployment;
process.env.WORKPULSE_AWS_EMAIL_RECIPIENTS = prevAllowlist;

// 4. Organization-specific email identity & branding rendering
const rendered = renderBrandedEmail(
  {
    name: 'Taishin Realty Corp',
    slug: 'taishin',
    primaryColor: '#006B4F',
    accentColor: '#C7A759',
    senderDisplayName: 'Taishin HR',
    replyToEmail: 'hr@taishinrealty.com',
    inlineLogo: { cid: 'workpulse-organization-logo', content: Buffer.from('png'), contentType: 'image/png' },
  },
  {
    subject: 'Activate your WorkPulse account',
    greeting: 'Hello Alex,',
    paragraphs: ['Welcome aboard.'],
    action: { label: 'Activate account', url: 'https://workpulse-54-79-119-77.sslip.io/w/taishin/activate' },
  }
);
assert.match(rendered.html, /#006B4F/);
assert.match(rendered.html, /#C7A759/);
assert.match(rendered.html, /cid:workpulse-organization-logo/);
assert.match(rendered.html, /Sent by Taishin HR via WorkPulse/);
assert.match(rendered.html, /Replies go to hr@taishinrealty\.com/);

// 5. SMTP env unquoting
process.env.PLATFORM_SMTP_HOST = '"smtp.gmail.com"';
process.env.PLATFORM_SMTP_USER = 'workpulse.mailer@gmail.com';
process.env.PLATFORM_SMTP_PASSWORD = 'abcdabcdabcdabcd';
process.env.PLATFORM_EMAIL_FROM = '"workpulse.mailer@gmail.com"';
const smtp = managedPlatformSmtpConfig();
assert.equal(smtp.configured, true);
assert.equal(smtp.host, 'smtp.gmail.com');
assert.equal(smtp.from, 'workpulse.mailer@gmail.com');

console.log('ALL BRANDING & MANAGED EMAIL UNIT CHECKS PASSED');
