import { isSagaOrganizationSlug } from '@/lib/tenant/saga';
// Use the unique persisted organization slug, never a display name or leave code.
export function isSagaLeaveOrganization(organization: { slug: string } | null | undefined) {
  return isSagaOrganizationSlug(organization?.slug);
}
