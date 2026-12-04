import Link from 'next/link';
import Image from 'next/image';
import { cookies } from 'next/headers';
import { poppins } from '@/lib/fonts';
import { prisma } from '@/lib/db/prisma';
import { workspaceActivationOrigin } from '@/features/platform-admin/onboarding';
import { draftConfiguration } from '@/features/organization-onboarding/schema';
import { nextSection, sessionCookie, verifiedApplication } from '@/features/organization-onboarding/drafts';
import { WorkspaceWizard } from '@/features/organization-onboarding/wizard';

export default async function OnboardingPage({ searchParams }: { searchParams: Promise<{ step?: string }> }) {
  const application = await verifiedApplication(prisma, (await cookies()).get(sessionCookie)?.value ?? '');
  const requested = Number((await searchParams).step);
  const possible = application ? nextSection(application.configuration) : 1;
  const step = Number.isInteger(requested) && requested >= 1 ? Math.min(requested, possible) : possible;

  return (
    <main className={`${poppins.className} min-h-screen bg-[#f8f6f4] px-4 py-8 text-slate-950`}>
      <div className="mx-auto max-w-5xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        {!application ? (
          <div className="space-y-4 p-8">
            <Link href="/" aria-label="WorkPulse home">
              <Image src="/branding/workpulse-logo.png" alt="WorkPulse" width={150} height={30} unoptimized priority />
            </Link>
            <h1 className="text-2xl font-semibold">Verify your email to continue</h1>
            <p className="text-sm text-slate-600">
              Use your registration email to request a new code. After verification, you can resume your draft or check whether your application is still under review.
            </p>
            <Link className="inline-block text-sm font-semibold text-[#7a0000] underline" href="/register/verify">
              Return to email verification
            </Link>
          </div>
        ) : application.status === 'DRAFT' ? (
          <WorkspaceWizard
            key={step}
            step={step}
            draft={draftConfiguration.parse(application.configuration)}
            name={application.registration.companyName}
            email={application.registration.email}
            workspace={workspaceActivationOrigin(application.slug)}
            savedLogo={
              step === 3 && application.logo && application.logoMimeType
                ? 'data:' + application.logoMimeType + ';base64,' + Buffer.from(application.logo).toString('base64')
                : undefined
            }
          />
        ) : (
          <section className="space-y-4 p-8">
            <Link href="/" aria-label="WorkPulse home">
              <Image src="/branding/workpulse-logo.png" alt="WorkPulse" width={150} height={30} unoptimized priority />
            </Link>
            <p className="text-sm font-medium text-[#7a0000]">{application.registration.companyName}</p>
            <h1 className="text-2xl font-semibold">
              {application.status === 'PENDING'
                ? 'Pending platform approval'
                : application.status === 'REJECTED'
                  ? 'Application rejected'
                  : 'Application approved'}
            </h1>
            {application.status === 'PENDING' && (
              <p className="text-sm text-slate-600">
                Your application is under review. WorkPulse will email the decision to {application.registration.email}. Sign-in becomes available after approval and email delivery.
              </p>
            )}
            {application.status === 'REJECTED' && (
              <p className="whitespace-pre-wrap text-sm text-slate-700">{application.rejectionReason}</p>
            )}
            {application.status === 'APPROVED' &&
              (application.notificationStatus === 'SENT' ? (
                <Link
                  className="inline-block text-sm font-semibold text-[#7a0000] underline"
                  href={workspaceActivationOrigin(application.slug) + '/login'}
                >
                  Sign in to your workspace
                </Link>
              ) : (
                <p className="text-sm text-slate-600">
                  Your workspace is approved. Sign-in will be available when the approval notification has been sent.
                </p>
              ))}
          </section>
        )}
      </div>
    </main>
  );
}
