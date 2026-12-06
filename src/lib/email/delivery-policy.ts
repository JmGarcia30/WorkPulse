import { z } from 'zod';

export const deliverableEmail = z.email().refine(address =>
  !/\.(?:invalid|test|localhost|example)$|@(?:example\.com|example\.net|example\.org)$/i.test(address),
  'Enter a real work email address.',
);

export type EmailDeliveryChannel = 'platform' | 'managed' | 'gmail' | 'smtp';

export function emailDeliveryAllowed(
  to: string,
  channel: EmailDeliveryChannel,
  options?: { approvedOrganization?: boolean }
) {
  if (!deliverableEmail.safeParse(to).success) return false;
  if (process.env.WORKPULSE_DEPLOYMENT === 'aws-evaluation') {
    if (channel === 'platform') return true;
    const allowed = (process.env.WORKPULSE_AWS_EMAIL_RECIPIENTS ?? '')
      .split(',')
      .map(email => email.trim().toLowerCase())
      .filter(Boolean);
    if (channel === 'managed') {
      if (process.env.WORKPULSE_AWS_EMAIL_REQUIRE_ALLOWLIST === 'true') {
        return allowed.includes(to.toLowerCase());
      }
      return Boolean(options?.approvedOrganization) || allowed.includes(to.toLowerCase());
    }
    if (channel === 'gmail') {
      return Boolean(options?.approvedOrganization) || allowed.includes(to.toLowerCase());
    }
    return false;
  }
  return process.env.VERCEL_ENV !== 'preview';
}
