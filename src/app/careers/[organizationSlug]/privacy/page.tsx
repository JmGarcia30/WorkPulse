import { notFound } from 'next/navigation';
import { prisma } from '@/lib/db/prisma';
import { candidatePortalMatchesRequestTenant } from '@/features/hiring/document-access';
import { databaseSlugForTenant } from '@/lib/tenant/host';
import styles from '@/components/careers/ApplicationForm.module.css';

export default async function PrivacyNoticePage({ params }: { params: Promise<{ organizationSlug: string }> }) {
  const { organizationSlug } = await params;
  if (!await candidatePortalMatchesRequestTenant(organizationSlug)) notFound();
  const org = await prisma.organization.findUnique({ where: { slug: databaseSlugForTenant(organizationSlug) }, select: { name: true, careersEnabled: true, retentionPolicy: { select: { noticeBody: true, noticeVersion: true, approvedAt: true } } } });
  if (!org?.careersEnabled) notFound();
  return <article className={styles.appearance + ' ' + styles.shell + ' ' + styles.card + ' space-y-5'}>
    <h1 className={styles.title}>{org.name} - Data Privacy Notice</h1>
    {org.retentionPolicy ? <><p className={styles.hint}>Version {org.retentionPolicy.noticeVersion} | Published {org.retentionPolicy.approvedAt.toISOString().slice(0, 10)}</p><p className={styles.hint + ' whitespace-pre-wrap'}>{org.retentionPolicy.noticeBody}</p></> : <p>The organization has not yet published its approved notice. Contact its HR team before submitting an application.</p>}
  </article>;
}
