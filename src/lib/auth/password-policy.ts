import { z } from 'zod';

export const passwordRequirements = 'Use at least 8 characters, including an uppercase letter, a lowercase letter, and a number.';

export function fitsPasswordLimit(value: string) {
  return new TextEncoder().encode(value).length <= 72;
}

export const accountPassword = z.string()
  .refine(value => [...value].length >= 8 && /\p{Lu}/u.test(value) && /\p{Ll}/u.test(value) && /\p{Nd}/u.test(value), passwordRequirements)
  .refine(fitsPasswordLimit, 'Choose a shorter password.');
