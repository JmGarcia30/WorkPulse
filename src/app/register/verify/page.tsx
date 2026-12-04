import Link from 'next/link';
import Image from 'next/image';
import { CompanyVerificationForm } from '@/features/company-registration/forms';
import { discoveryOrigin } from '@/lib/tenant/host';
import styles from '@/app/request-demo/request-demo.module.css';

export default function CompanyVerificationPage() {
  return <main className={styles.page}>
    <div className={styles.layout}>
      <section className={styles.intro} aria-labelledby="verify-title">
        <Link href="/" className={styles.brand} aria-label="Back to WorkPulse">
          <Image src="/branding/workpulse-logo.png?v=trans-2" alt="WorkPulse" width={160} height={28} style={{ height: '28px', width: 'auto', objectFit: 'contain' }} unoptimized priority />
        </Link>
        <div className={styles.introCopy}>
          <p className={styles.eyebrow}>Secure onboarding</p>
          <h1 id="verify-title">Verify your email to start onboarding.</h1>
          <p className={styles.supportingCopy}>Enter the code sent to your registration email to configure your workspace and apply for approval.</p>
        </div>
      </section>
      <section className={styles.formPanel} aria-label="Verify company email">
        <div className={styles.formHeading}><p>Email verification</p><span>Six-digit verification code</span></div>
        <div style={{ marginTop: 28 }}><CompanyVerificationForm siteKey={process.env.TURNSTILE_SITE_KEY} /></div>
        <p className="mt-4 text-sm"><Link className="text-[#7a0000] underline" href="/register">Start a registration</Link></p>
        <p className="mt-4 text-sm"><Link className="text-[#7a0000] underline" href="/register/onboarding">Resume onboarding or check your application</Link></p>
        <p className="mt-4 text-sm"><a className="text-[#7a0000] underline" href={discoveryOrigin()}>Find your workspace to sign in</a></p>
      </section>
    </div>
  </main>;
}
