import { z } from 'zod';
import { platformEmail } from '@/features/platform-admin/credentials';
import { workspaceSlug } from '@/features/platform-admin/onboarding-schema';

export const registrationPasswordMinimum = 15;

function nameField(maximum: number, label: string) {
  return z.string().trim().min(2, `Enter ${label} of at least 2 characters.`)
    .max(maximum, `Use at most ${maximum} characters.`)
    .refine(value => /\p{L}/u.test(value) && /^[\p{L}\p{M}\p{N} .,'’&()\-]+$/u.test(value) &&
      !/^(.)\1+$/u.test(value.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')), `Enter a valid ${label}.`);
}

export function registrationPasswordChecks(value: string) {
  const compact = value.toLowerCase().replace(/\s/g, '');
  const predictable = /^(.+?)\1+$/u.test(compact) ||
    /^(?:password|workpulse|qwerty|letmein|admin)(?:[0-9!@#$%*]+|password)*$/.test(compact) ||
    ['abcdefghijklmnopqrstuvwxyz', '01234567890123456789', 'qwertyuiopasdfghjklzxcvbnm'].some(sequence =>
      sequence.includes(compact) || [...sequence].reverse().join('').includes(compact));
  return {
    length: [...value].length >= registrationPasswordMinimum,
    size: new TextEncoder().encode(value).length <= 72,
    unpredictable: !!compact && !predictable && !/\p{Cc}/u.test(value),
  };
}

export const companyRegistration = z.object({
  companyName: nameField(150, 'company name').refine(name => !!companySlugBase(name), 'Choose a company name that can form a valid workspace address.'),
  administratorName: nameField(100, 'personal name'),
  email: platformEmail,
  password: z.string().max(72, 'Use at most 72 characters.').superRefine((value, context) => {
    const checks = registrationPasswordChecks(value);
    if (!checks.length) context.addIssue({ code: 'custom', message: `Use at least ${registrationPasswordMinimum} characters.` });
    if (!checks.size) context.addIssue({ code: 'custom', message: 'Use at most 72 UTF-8 bytes.' });
    if (!checks.unpredictable) context.addIssue({ code: 'custom', message: 'Avoid repeated patterns, common passwords, and predictable sequences.' });
  }),
});
export type RegistrationInput = z.infer<typeof companyRegistration>;
export const companyRegistrationForm = companyRegistration.extend({ confirmation: z.string() }).superRefine((value, context) => {
  if (!value.confirmation || value.password !== value.confirmation) {
    context.addIssue({ code: 'custom', path: ['confirmation'], message: 'Enter the same password again.' });
  }
});
export type RegistrationState = { error?: string; success?: string; email?: string; retryAt?: number; fields?: Partial<Record<keyof RegistrationInput | 'confirmation', string[]>> };

export function companySlugBase(name: string) {
  const base = name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48).replace(/-+$/g, '');
  return workspaceSlug.safeParse(base).success ? base : '';
}
