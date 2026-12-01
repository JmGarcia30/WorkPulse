// Canonical persisted identity in the isolated AWS migration target.
// Request aliases never grant institutional policy; use only persisted organization.slug.
export const SAGA_SLUG = 'saga';
export const LEGACY_SAGA_SLUG = 'st-aloysius';
export function isSagaOrganizationSlug(slug: string | null | undefined): boolean {
  return slug === SAGA_SLUG;
}
