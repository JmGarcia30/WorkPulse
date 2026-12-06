import Link from 'next/link';
import { notFound } from 'next/navigation';
import { prisma } from '@/lib/db/prisma';
import { requirePlatformAdministrator } from '@/features/platform-admin/session';
import { workspaceActivationOrigin } from '@/features/platform-admin/onboarding';
import { configuration } from '@/features/organization-onboarding/schema';
import { ApplicationSummary } from '@/features/organization-onboarding/summary';
import { ApplicationReviewForm } from '@/features/organization-onboarding/review-form';
import { registrationFingerprint, suspiciousCategories } from '@/features/company-registration/security';

export default async function ApplicationPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePlatformAdministrator();
  const { id } = await params;
  const item = await prisma.workspaceApplication.findUnique({ where: { registrationId: id }, include: {
    registration: { select: { companyName: true, administratorName: true, email: true, organizationId: true } },
  } });
  if (!item || item.status === 'DRAFT') notFound();
  const data = configuration.parse(item.configuration);
  const activity = await prisma.registrationSecurityEvent.findMany({ where: { OR: [
    { applicationId: id }, { emailKey: registrationFingerprint(item.registration.email, 'email'), category: { in: [...suspiciousCategories] } },
  ] }, select: { id: true, category: true, operation: true, createdAt: true }, orderBy: { createdAt: 'desc' }, take: 15 });
  return <div className="space-y-5">
    <Link href="/platform/applications" className="text-sm underline">Back to applications</Link>
    <header className="space-y-2">
      <h1 className="text-2xl font-semibold">{item.registration.companyName}</h1>
      <p className="text-sm">{item.registration.administratorName} · {item.registration.email}</p>
      <p className="text-sm">Submitted {item.submittedAt?.toISOString().slice(0, 10)} · {item.status.toLowerCase()} · Consent {item.consentVersion}</p>
      {item.reviewedAt && <p className="text-sm">Reviewed {item.reviewedAt.toISOString().slice(0, 10)} · Notification {item.notificationStatus?.toLowerCase()}</p>}
      {item.durationMonths && <p className="text-sm">Subscription term: {item.durationMonths} months</p>}
      {item.rejectionReason && <p className="whitespace-pre-wrap text-sm">Rejection reason: {item.rejectionReason}</p>}
      {item.registration.organizationId && <Link href={'/platform/organizations/' + item.registration.organizationId} className="text-sm underline">View approved organization</Link>}
    </header>
    {item.logo && item.logoMimeType && <figure className="w-fit rounded-xl border bg-white p-3">
      {/* eslint-disable-next-line @next/next/no-img-element -- Private application logo is rendered as a validated data URL. */}
      <img alt="Submitted organization logo" className="h-16 w-16 object-contain" src={'data:' + item.logoMimeType + ';base64,' + Buffer.from(item.logo).toString('base64')} />
    </figure>}
    <ApplicationSummary data={data} organization={item.registration.companyName} email={item.registration.email} workspace={workspaceActivationOrigin(item.slug)} />
    {!!activity.length && <details className="rounded-xl border bg-white p-3 text-sm"><summary className="cursor-pointer font-medium">Application security activity</summary>
      <ul className="mt-2 space-y-1">{activity.map(event => <li key={event.id}><time dateTime={event.createdAt.toISOString()}>{event.createdAt.toISOString().slice(0, 16).replace('T', ' ')} UTC</time> · {event.operation} · {event.category.toLowerCase().replaceAll('_', ' ')}</li>)}</ul>
    </details>}
    <ApplicationReviewForm modular={!!data.services} registrationId={id} status={item.status} delivered={item.notificationStatus === 'SENT'} notificationStatus={item.notificationStatus} />
  </div>;
}
