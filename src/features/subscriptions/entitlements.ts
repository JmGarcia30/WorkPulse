import 'server-only';
import { prisma } from '@/lib/db/prisma';
import { hasFeature } from './domain';
import { isCurrentEntitlement } from './domain';

export type PaidFeature = 'aiResumeParsing' | 'advancedAnalytics' | 'gmailIntegration' | 'customBranding';
export { isCurrentEntitlement, subscriptionTerm } from './domain';
export async function getOrganizationEntitlement(organizationId: string) {
  const [record, plans] = await Promise.all([
    prisma.organizationSubscription.findUnique({ where: { organizationId }, include: { plan: true } }),
    prisma.subscriptionPlan.findMany({ orderBy: { tier: 'asc' } }),
  ]);
  return { record, plans, active: isCurrentEntitlement(record) };
}
export async function requireOrganizationFeature(organizationId: string, feature: PaidFeature) {
  const [data, organization] = await Promise.all([
    prisma.organizationSubscription.findUnique({ where: { organizationId }, include: { plan: true } }),
    prisma.organization.findUnique({ where: { id: organizationId }, select: { enabledServices: true } }),
  ]);
  const services = organization?.enabledServices ?? [];
  if (services.length && feature === 'customBranding') return data;
  if (services.length && feature === 'advancedAnalytics' && !services.includes('ANALYTICS')) throw new Error('SERVICE_UNAVAILABLE');
  if (services.length && (feature === 'aiResumeParsing' || feature === 'gmailIntegration') && !services.includes('RECRUITMENT')) throw new Error('SERVICE_UNAVAILABLE');
  if (!hasFeature(data, feature)) {
    throw new Error('SUBSCRIPTION_FEATURE_UNAVAILABLE');
  }
  return data;
}
export const paidFeatureLabels: Record<PaidFeature, string> = {
  aiResumeParsing: 'AI resume parsing',
  advancedAnalytics: 'Advanced analytics',
  gmailIntegration: 'Gmail integration',
  customBranding: 'Custom branding',
};
