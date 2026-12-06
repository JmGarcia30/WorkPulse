import 'server-only';
import { prisma } from '@/lib/db/prisma';
import { sendSagaRecruitmentEmail, type CompanyEmail } from '@/features/email-integration/service';
import { organizationEmailBranding, renderBrandedEmail } from '@/features/email-integration/test-email-template';
import { sendWorkPulseManagedEmail } from './managed-delivery';

export async function recruitmentOrganization(organizationId: string) {
  const org = await prisma.organization.findUnique({ where: { id: organizationId }, select: { id: true, name: true, slug: true } });
  if (!org) throw Error('RECRUITMENT_ORGANIZATION_REQUIRED');
  return org;
}
export function sendSagaRecruitment(organizationId: string, input: CompanyEmail, legacySender: () => Promise<{ success: boolean; mode: 'smtp' | 'preview_log'; id: string }>) {
  return sendSagaRecruitmentEmail(prisma, organizationId, input, legacySender);
}
export async function sendCompanyRecruitmentEmail(org: { id: string; name: string }, input: { to: string; candidateName: string; title: string; message: string; portalUrl: string }) {
  const branding = await organizationEmailBranding(prisma, org.id);
  const message = renderBrandedEmail(branding, {
    subject: input.title + ' — ' + branding.name,
    greeting: `Hello ${input.candidateName},`,
    paragraphs: [input.message],
    hrDepartment: true,
    signature: true,
    action: { label: 'Open candidate portal', url: input.portalUrl },
  });
  return sendWorkPulseManagedEmail(org.id, { ...message, to: input.to }, {
    category: 'HR_WORKFLOW',
    dedupeKey: `recruitment:${input.to.toLowerCase()}:${message.subject}`,
  });
}

export async function sendCompanyApplicantAccessEmail(organizationId: string, input: { to: string; url: string }) {
  const branding = await organizationEmailBranding(prisma, organizationId);
  const message = renderBrandedEmail(branding, {
    subject: `Verify your application email — ${branding.name}`,
    greeting: 'Hello,',
    paragraphs: [
      'Verify your email address to access your application. This single-use link expires in 15 minutes.',
    ],
    hrDepartment: true,
    action: { label: 'Verify application email', url: input.url },
  });
  return sendWorkPulseManagedEmail(organizationId, { ...message, to: input.to }, {
    category: 'HR_WORKFLOW',
  });
}
