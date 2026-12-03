import { z } from 'zod';
import { brandColorSchema } from '@/features/organization-branding/schema';

export const sections = ['profile', 'branding', 'workforce', 'policies'] as const;
export type Section = typeof sections[number];
export const stepTitles = ['Organization profile', 'Workspace personalization', 'Workforce structure', 'HR configuration', 'Review and submit'];
export const consentVersion = 'workspace-application-v1';
export const defaults = { primaryColor: '#17324D', accentColor: '#167D77' };
export const industries = ['Education', 'Real estate', 'Professional services', 'Retail', 'Manufacturing', 'Other'];
export const workforceSizes = ['1–10', '11–50', '51–200', '201–500', '501+'];
export const weekdays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const payFrequencies = { MONTHLY: 'Monthly', SEMI_MONTHLY: 'Semi-monthly', WEEKLY: 'Weekly', BIWEEKLY: 'Biweekly' };
export const dailyPayBases = {
  SCHEDULED_PAYABLE_DAYS: 'Scheduled payable days',
  ACTUAL_PRESENT_DAYS: 'Actual days present',
  PRESENT_PLUS_PAID_LEAVE: 'Days present plus approved paid leave',
};
export const suggestions: Record<string, { departments: string; positions: string }> = {
  Education: { departments: 'Academics\nStudent Services\nAdministration', positions: 'Teacher\nDepartment Head\nRegistrar' },
  'Real estate': { departments: 'Sales\nProperty Operations\nAdministration', positions: 'Sales Associate\nField Coordinator\nProperty Manager' },
};
export const timeZones = ['Asia/Manila', 'Asia/Singapore', 'UTC', ...Intl.supportedValuesOf('timeZone').filter(zone => !['Asia/Manila', 'Asia/Singapore'].includes(zone))];

const text = (max: number) => z.string().trim().min(1, 'This field is required.').max(max).regex(/[^\s]/, 'This field is required.');
const lines = (max: number, min = 1) => z.array(text(max)).min(min, 'Enter at least one item.').max(30, 'Enter at most 30 items.')
  .refine(items => new Set(items.map(item => item.toLowerCase())).size === items.length, 'Remove duplicate entries.');
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Enter a valid time.');

export const profile = z.object({
  industry: text(80),
  size: z.enum(['1–10', '11–50', '51–200', '201–500', '501+'], { message: 'Select an organization size.' }),
  address: text(500),
  contactEmail: z.email('Enter a valid contact email.').max(254),
  phone: z.string().trim().regex(/^\+?[0-9][0-9 ().-]{5,29}$/, 'Enter a valid contact number.'),
  timeZone: z.string().refine(value => timeZones.includes(value), 'Select a valid time zone.'),
});
export const branding = z.object({ primaryColor: brandColorSchema, accentColor: brandColorSchema });
export const workforceDefaults = z.object({
  departments: lines(120), positions: lines(160), employmentTypes: lines(100),
});
export const workforce = workforceDefaults.extend({
  days: z.array(z.number().int().min(1).max(7)).min(1, 'Choose at least one working day.').max(7),
  start: time, end: time, breakStart: z.union([time, z.literal('')]),
}).superRefine((value, context) => {
  if (value.end <= value.start) context.addIssue({ code: 'custom', path: ['end'], message: 'Choose an end time after the start time.' });
  if (value.breakStart && (value.breakStart <= value.start || seconds(value.breakStart) + 3600 >= seconds(value.end))) {
    context.addIssue({ code: 'custom', path: ['breakStart'], message: 'The one-hour meal break must fit within working hours.' });
  }
  if (seconds(value.end) - seconds(value.start) >= 6 * 3600 && !value.breakStart) {
    context.addIssue({ code: 'custom', path: ['breakStart'], message: 'Set a one-hour meal break for schedules of six hours or more.' });
  }
});
export const policies = z.object({
  graceMinutes: z.number().int().min(0).max(60),
  payFrequency: z.enum(['MONTHLY', 'SEMI_MONTHLY', 'WEEKLY', 'BIWEEKLY']),
  dailyPayBasis: z.enum(['SCHEDULED_PAYABLE_DAYS', 'ACTUAL_PRESENT_DAYS', 'PRESENT_PLUS_PAID_LEAVE']),
  paidLeave: lines(100, 0),
  unpaidLeave: lines(100, 0),
  careersEnabled: z.boolean(),
  planTier: z.enum(['BASIC', 'PRO']),
}).superRefine((value, context) => {
  const names = [...value.paidLeave, ...value.unpaidLeave].map(name => name.toLowerCase());
  if (new Set(names).size !== names.length) context.addIssue({ code: 'custom', path: ['unpaidLeave'], message: 'Use distinct names for paid and unpaid leave.' });
});

export const configuration = z.object({ profile, branding, workforce, policies });
export type Configuration = z.infer<typeof configuration>;
export const draftConfiguration = configuration.partial();

export function seconds(value: string) {
  const [hours, minutes] = value.split(':').map(Number);
  return hours * 3600 + minutes * 60;
}

function items(form: FormData, key: string) {
  return String(form.get(key) ?? '').split(/\r?\n/).map(value => value.trim()).filter(Boolean);
}

export function readWorkforceDefaults(form: FormData) {
  return workforceDefaults.safeParse({ departments: items(form, 'departments'), positions: items(form, 'positions'), employmentTypes: items(form, 'employmentTypes') });
}

export function parseSection(section: Section, form: FormData) {
  const fields = Object.fromEntries(form);
  switch (section) {
    case 'profile': return profile.safeParse({ ...fields, industry: fields.industry === 'Other' ? fields.customIndustry : fields.industry });
    case 'branding': return branding.safeParse(fields);
    case 'workforce': return workforce.safeParse({ ...fields, departments: items(form, 'departments'), positions: items(form, 'positions'),
      employmentTypes: items(form, 'employmentTypes'), days: form.getAll('days').map(Number) });
    case 'policies': return policies.safeParse({ ...fields, graceMinutes: fields.graceMinutes === '' || !fields.graceMinutes ? NaN : Number(fields.graceMinutes),
      paidLeave: items(form, 'paidLeave'), unpaidLeave: items(form, 'unpaidLeave'), careersEnabled: fields.careersEnabled === 'on' });
  }
}
