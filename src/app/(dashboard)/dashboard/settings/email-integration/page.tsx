import { isSagaOrganizationSlug } from '@/lib/tenant/saga';
import { formatStatusLabel } from '@/lib/ui/format-status';
import { prisma } from '@/lib/db/prisma';
import { googleConfigured } from '@/features/email-integration/google';
import { requireEmailAdministrator } from '@/features/email-integration/authorization';
import { ManagedEmailSettingsPanel } from '@/features/email-integration/forms';
import { emailMessage } from '@/features/email-integration/messages';
import { readableForeground } from '@/features/organization-branding/schema';
import { managedPlatformSmtpConfig } from '@/lib/email/managed-delivery';
import { headers } from 'next/headers';
import { requestAuthority, publicOrigin } from '@/lib/tenant/host';

export default async function EmailIntegrationPage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string; error?: string }>;
}) {
  const actor = await requireEmailAdministrator();
  const params = await searchParams;
  const host = requestAuthority(await headers());
  const publicHost = new URL(publicOrigin()).host;
  const configured = googleConfigured() && host === publicHost;

  const org = await prisma.organization.findUniqueOrThrow({
    where: { id: actor.organizationId },
    select: {
      name: true,
      slug: true,
      logoUrl: true,
      branding: {
        select: {
          displayName: true,
          primaryColor: true,
          accentColor: true,
        },
      },
      emailIntegration: {
        select: {
          email: true,
          status: true,
          lastError: true,
          testedAt: true,
          recruitmentGmailActive: true,
          senderDisplayName: true,
          replyToEmail: true,
          replyToVerifiedAt: true,
          pendingReplyToEmail: true,
        },
      },
    },
  });

  const record = org.emailIntegration;
  const isSaga = isSagaOrganizationSlug(org.slug);
  const connected = record?.status === 'CONNECTED' && Boolean(record.email);
  const orgDisplayName = org.branding?.displayName?.trim() || org.name;
  const primaryColor = org.branding?.primaryColor || '#282934';
  const accentColor = org.branding?.accentColor || '#167D77';
  const smtp = managedPlatformSmtpConfig();

  const oauthStatusLabel = connected
    ? 'Connected'
    : record?.status
      ? formatStatusLabel(record.status)
      : 'Not connected';

  return (
    <div className="space-y-6 text-[#282934]">
      <section className="wp-card p-6 space-y-2">
        <h1 className="wp-page-title text-[#282934]">Email integration</h1>
        <p className="text-sm text-[#626b66]">
          Manage how {orgDisplayName} sends activation, invitation, and HR workflow emails through WorkPulse.
        </p>
        {params.email === 'CONNECTED' && (
          <p role="status" className="text-sm font-medium text-emerald-800">
            {emailMessage('CONNECTED')}
          </p>
        )}
        {params.error && (
          <p role="alert" className="wp-alert-danger">
            {emailMessage(params.error)}
          </p>
        )}
        {record?.lastError && !params.error && (
          <p role="alert" className="wp-alert-danger">
            {emailMessage(record.lastError)}
          </p>
        )}
      </section>

      <ManagedEmailSettingsPanel
        organizationName={orgDisplayName}
        senderDisplayName={record?.senderDisplayName ?? orgDisplayName}
        platformFromAddress={smtp.configured ? smtp.from : null}
        smtpConfigured={smtp.configured}
        primaryColor={primaryColor}
        accentColor={accentColor}
        primaryForeground={readableForeground(primaryColor)}
        logoUrl={org.logoUrl ?? undefined}
        replyToEmail={record?.replyToVerifiedAt ? record.replyToEmail : null}
        replyToVerifiedAt={record?.replyToVerifiedAt ? record.replyToVerifiedAt.toISOString() : null}
        pendingReplyToEmail={record?.pendingReplyToEmail ?? null}
        oauthConfigured={configured}
        oauthConnected={connected}
        oauthEmail={record?.email ?? null}
        oauthStatusLabel={oauthStatusLabel}
        isSaga={isSaga}
        sagaGmailActive={Boolean(record?.recruitmentGmailActive)}
        sagaCanActivateGmail={Boolean(connected && record?.testedAt)}
      />
    </div>
  );
}
