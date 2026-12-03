import { z } from 'zod';

export const registrationPasswordMinimum = 15;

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

export const accountPassword = z.string().max(72, 'Use at most 72 characters.').superRefine((value, context) => {
  const checks = registrationPasswordChecks(value);
  if (!checks.length) context.addIssue({ code: 'custom', message: `Use at least ${registrationPasswordMinimum} characters.` });
  if (!checks.size) context.addIssue({ code: 'custom', message: 'Use at most 72 UTF-8 bytes.' });
  if (!checks.unpredictable) context.addIssue({ code: 'custom', message: 'Avoid repeated patterns, common passwords, and predictable sequences.' });
});
