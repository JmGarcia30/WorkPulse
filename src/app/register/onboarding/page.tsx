import Link from 'next/link';
import Image from 'next/image';
import { cookies } from 'next/headers';
import { prisma } from '@/lib/db/prisma';
import { workspaceActivationOrigin } from '@/features/platform-admin/onboarding';
import { approvedPlan } from '@/features/subscriptions/approved-plans';
import { draftConfiguration } from '@/features/organization-onboarding/schema';
import { nextSection, sessionCookie, verifiedApplication } from '@/features/organization-onboarding/drafts';
import { WorkspaceWizard } from '@/features/organization-onboarding/wizard';

export default async function OnboardingPage({ searchParams }: { searchParams: Promise<{ step?: string }> }) {
  const application = await verifiedApplication(prisma, (await cookies()).get(sessionCookie)?.value ?? '');
  const requested = Number((await searchParams).step);
  const possible = application ? nextSection(application.configuration) : 1;
  const step = Number.isInteger(requested) && requested >= 1 ? Math.min(requested, possible) : possible;
  const plans = application?.status === 'DRAFT' && step === 4
    ? (await prisma.subscriptionPlan.findMany({ where: { active: true }, select: {
      tier: true, name: true, description: true, monthlyPriceMinor: true, yearlyPriceMinor: true,
    }, orderBy: { tier: 'asc' } })).map(approvedPlan) : [];

  return <main className="min-h-screen bg-[#f8f6f4] px-4 pb-10 pt-6 text-slate-950">
    <header className="mx-auto mb-5 flex max-w-4xl items-center justify-between gap-3">
      <Link href="/" aria-label="WorkPulse home"><Image src="/branding/workpulse-logo.png" alt="WorkPulse" width={160} height={32} unoptimized priority /></Link>
      <span className="text-right text-xs font-medium text-slate-600">Workspace application</span>
    </header>
    <div className="mx-auto max-w-4xl rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
      {!application ? <div className="space-y-4">
        <h1 className="text-2xl font-semibold">Verify your email to continue</h1>
        <p className="text-sm">Use your registration email to request a new code. After verification, you can resume your draft or check whether your application is still under review.</p>
        <Link className="text-sm font-semibold text-[#7a0000] underline" href="/register/verify">Return to email verification</Link>
      </div> : application.status === 'DRAFT' ? <WorkspaceWizard key={step} step={step}
        draft={draftConfiguration.parse(application.configuration)} name={application.registration.companyName} email={application.registration.email}
        workspace={workspaceActivationOrigin(application.slug)} plans={plans}
        savedLogo={step === 2 && application.logo && application.logoMimeType
          ? 'data:' + application.logoMimeType + ';base64,' + Buffer.from(application.logo).toString('base64') : undefined} />
      : <section className="space-y-4">
        <p className="text-sm font-medium text-[#7a0000]">{application.registration.companyName}</p>
        <h1 className="text-2xl font-semibold">
          {application.status === 'PENDING' ? 'Pending platform approval' : application.status === 'REJECTED' ? 'Application rejected' : 'Application approved'}
        </h1>
        {application.status === 'PENDING' && <p className="text-sm">Your application is under review. WorkPulse will email the decision to {application.registration.email}. Sign-in becomes available after approval and email delivery.</p>}
        {application.status === 'REJECTED' && <p className="whitespace-pre-wrap text-sm">{application.rejectionReason}</p>}
        {application.status === 'APPROVED' && (application.notificationStatus === 'SENT'
          ? <Link className="text-sm font-semibold text-[#7a0000] underline" href={workspaceActivationOrigin(application.slug) + '/login'}>Sign in to your workspace</Link>
          : <p className="text-sm">Your workspace is approved. Sign-in will be available when the approval notification has been sent.</p>)}
      </section>}
    </div>
  </main>;
}
