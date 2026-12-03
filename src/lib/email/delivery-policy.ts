import { z } from 'zod';

export const deliverableEmail = z.email().refine(address =>
  !/\.(?:invalid|test|localhost|example)$|@(?:example\.com|example\.net|example\.org)$/i.test(address),
  'Enter a real work email address.',
);

export function emailDeliveryAllowed(to: string, channel: 'platform' | 'gmail' | 'smtp') {
  if (!deliverableEmail.safeParse(to).success) return false;
  if (process.env.WORKPULSE_DEPLOYMENT === 'aws-evaluation') {
    const allowed = (process.env.WORKPULSE_AWS_EMAIL_RECIPIENTS ?? '').split(',').map(email => email.trim().toLowerCase());
    return allowed.includes(to.toLowerCase()) && channel !== 'smtp';
  }
  return process.env.VERCEL_ENV !== 'preview';
}
