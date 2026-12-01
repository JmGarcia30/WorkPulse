import Link from 'next/link';
import Image from 'next/image';
import {
  ArrowRight,
  BarChart3,
  BriefcaseBusiness,
  Check,
  Cloud,
  DatabaseZap,
  FileCheck2,
  FolderKanban,
  Layers3,
  LockKeyhole,
  ReceiptText,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  UserCheck,
  XCircle,
  Zap,
} from 'lucide-react';
import { discoveryOrigin } from '@/lib/tenant/host';
import { LandingNavbar } from './landing-navbar';
import { ProductModulesShowcase } from './product-modules-showcase';
import { FaqAccordion, type FaqItem } from './faq-accordion';
import { RevealOnScroll } from './reveal-on-scroll';
import styles from './landing-clean.module.css';

const lifecycleStages = [
  {
    number: '01',
    title: 'Recruitment',
    text: 'Publish jobs on your workspace careers portal and track candidates by stage.',
    Icon: BriefcaseBusiness,
  },
  {
    number: '02',
    title: 'Hiring',
    text: 'Evaluate interviews, assessments, and required documents before extending offers.',
    Icon: FileCheck2,
  },
  {
    number: '03',
    title: 'Onboarding',
    text: 'Convert accepted offers directly into active employee files and onboarding tasks.',
    Icon: UserCheck,
  },
  {
    number: '04',
    title: 'Workforce Management',
    text: 'Maintain employee records, probation milestones, attendance, and leave policies.',
    Icon: FolderKanban,
  },
  {
    number: '05',
    title: 'Payroll',
    text: 'Calculate statutory deductions and deliver finalized payslips to self-service.',
    Icon: ReceiptText,
  },
  {
    number: '06',
    title: 'Analytics',
    text: 'Monitor workforce trends, retention, and hiring momentum in one view.',
    Icon: BarChart3,
  },
] as const;

const beforeItems = [
  'Resumes buried across email threads and spreadsheets',
  'Re-typing new hire details after an offer is signed',
  'Manual attendance and leave reconciliation before payday',
] as const;

const afterItems = [
  'Stage-gated hiring pipeline with verified checklists',
  'One-click conversion from candidate to employee file',
  'Schedules, RFID logs, and leave feeding payroll',
] as const;

const basic = [
  'Core HR, employee records, and exit management',
  'Manual recruitment with up to 5 active job postings',
  'Attendance, RFID kiosk, leave, payroll, and ESS',
  'Basic analytics, standard reports, branding, and Gmail integration',
] as const;

const pro = [
  'Everything in Basic',
  'Unlimited active job postings',
  'AI-assisted resume parsing',
  'Advanced descriptive, predictive, and prescriptive analytics exports',
  'Custom organization branding',
] as const;

const faqItems: readonly FaqItem[] = [
  {
    id: 'multi-tenant',
    question: 'How does WorkPulse keep each organization’s data separate?',
    answer:
      'Every registered organization receives its own workspace address and tenant-scoped records. Signed routing context and role-based session checks ensure HR administrators and employees can only access data belonging to their organization.',
  },
  {
    id: 'basic-vs-pro',
    question: 'What is the difference between the Basic and Pro plans?',
    answer:
      'Basic includes Core HR, manual recruitment (up to 5 active published job postings), attendance, RFID kiosk support, leave, payroll, ESS, exit management, standard reports, and Gmail integration. Pro adds unlimited active job postings, AI-assisted resume parsing, advanced analytics exports, and custom organization branding.',
  },
  {
    id: 'ess-access',
    question: 'Do employees get their own portal without accessing HR admin tools?',
    answer:
      'Yes. Employees activate their own Employee Self-Service account to view attendance logs, file leave requests, download finalized payslips, and manage their profile, while HR administration routes remain restricted to authorized HR roles.',
  },
  {
    id: 'retention-privacy',
    question: 'Can organizations configure how long candidate and HR records are retained?',
    answer:
      'Yes. Organization administrators can configure retention policies and run governed retention reviews within their workspace settings without altering finalized statutory or financial audit records.',
  },
  {
    id: 'getting-started',
    question: 'How do we start using WorkPulse for our organization?',
    answer:
      'Use Create Workspace to register your organization, verify your email, and sign in to configure your branding, work schedules, leave policies, and payroll settings.',
  },
] as const;

function Hero({ workspaceUrl }: { workspaceUrl: string }) {
  return (
    <section className={styles.hero} aria-labelledby="hero-heading" id="hero">
      <div className={styles.heroContent}>
        <p className={`${styles.heroEyebrow} ${styles.heroAnimateEyebrow}`}>
          <Image src="/branding/workpulse-mark.png" alt="" width={24} height={19} unoptimized aria-hidden="true" />
          WorkPulse Workforce Management
        </p>
        <h1 id="hero-heading" className={`${styles.heroTitle} ${styles.heroAnimateTitle}`}>
          Manage your workforce<br />
          <span>all in one place.</span>
        </h1>
        <p className={`${styles.heroSubtitle} ${styles.heroAnimateSubtitle}`}>
          From hiring and employee records to attendance, leave, and self-service,
          WorkPulse keeps workforce operations connected.
        </p>
        <div className={`${styles.heroActions} ${styles.heroAnimateActions}`}>
          <div className={styles.heroButtonRow}>
            <Link href="/register" className={styles.primaryButton}>Create your workspace <ArrowRight size={16} aria-hidden="true" /></Link>
            <Link href="#lifecycle" className={styles.heroOutlineButton}>See how it works <ArrowRight size={15} aria-hidden="true" /></Link>
          </div>
          <a href={workspaceUrl} className={styles.heroTextLink}>Find your workspace <ArrowRight size={15} aria-hidden="true" /></a>
        </div>
      </div>
      <svg className={`${styles.heroWaves} ${styles.heroAnimateWaves}`} viewBox="0 0 1440 170" preserveAspectRatio="none" aria-hidden="true" focusable="false">
        <path fill="#e9cdd0" d="M0 114 C145 70 265 116 385 151 C505 180 624 144 755 112 C883 81 991 108 1100 66 C1226 18 1325 5 1440 0 L1440 170 L0 170Z" />
        <path fill="#d9adb4" d="M0 149 C152 128 260 142 380 170 L715 170 C892 145 1005 130 1124 93 C1252 53 1362 60 1440 37 L1440 170 L0 170Z" />
        <path fill="#8c2035" d="M835 170 C984 155 1090 132 1200 91 C1308 51 1374 39 1440 37 L1440 170Z" />
        <path fill="#690c22" d="M1071 170 C1203 151 1303 98 1440 81 L1440 170Z" />
      </svg>
    </section>
  );
}

function PainPoints() {
  return (
    <section className={styles.bandWhite} id="pain-points" aria-labelledby="pain-heading">
      <div className={styles.container}>
        <RevealOnScroll>
          <div className={styles.editorialSplit}>
            <div className={styles.editorialText}>
              <p className={styles.eyebrow}>People first. Paperwork second.</p>
              <h2 id="pain-heading">More time for people. Less time for paperwork.</h2>
              <p className={styles.editorialLead}>
                HR teams should spend their energy supporting employees and building strong teams—not chasing spreadsheets, scattered emails, and manual payroll reconciliations.
              </p>
              <div className={styles.editorialCompareRow}>
                <article className={styles.editorialCompareBefore}>
                  <span className={styles.comparisonTagBefore}>Before</span>
                  <h3>Manual &amp; fragmented</h3>
                  <ul className={styles.editorialMiniList}>
                    {beforeItems.map((item) => (
                      <li key={item}>
                        <XCircle size={15} aria-hidden="true" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </article>
                <article className={styles.editorialCompareAfter}>
                  <span className={styles.comparisonTagAfter}>With WorkPulse</span>
                  <h3>Connected &amp; clear</h3>
                  <ul className={styles.editorialMiniList}>
                    {afterItems.map((item) => (
                      <li key={item}>
                        <Check size={15} aria-hidden="true" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </article>
              </div>
            </div>
            <div className={styles.photoFrame}>
              <Image
                src="/marketing/hr-leader-editorial.jpg"
                alt="Filipino HR manager reviewing workforce operations on a tablet at a sunlit desk"
                width={1200}
                height={900}
                sizes="(max-width: 960px) 100vw, 50vw"
                className={styles.photoImg}
                priority
              />
            </div>
          </div>
        </RevealOnScroll>
      </div>
    </section>
  );
}

function RecruitmentStory() {
  return (
    <section className={styles.bandIvory} id="hiring-story" aria-labelledby="hiring-story-heading">
      <div className={styles.container}>
        <RevealOnScroll>
          <div className={styles.editorialSplitReverse}>
            <div className={styles.photoWithInset}>
              <div className={styles.photoFrame}>
                <Image
                  src="/marketing/recruitment-interview.jpg"
                  alt="HR lead and job candidate conversing in a bright modern interview room"
                  width={1200}
                  height={900}
                  sizes="(max-width: 960px) 100vw, 50vw"
                  className={styles.photoImg}
                />
              </div>
              <div className={styles.insetUiPanel} role="img" aria-label="Sample WorkPulse hiring pipeline preview">
                <div className={styles.insetUiHeader}>
                  <span>
                    <BriefcaseBusiness size={14} aria-hidden="true" />
                    Hiring Pipeline &bull; Sample Candidate
                  </span>
                  <span className={styles.showcaseBadgeGreen}>Ready to Hire</span>
                </div>
                <div className={styles.insetUiGrid}>
                  <div>
                    <span>Candidate</span>
                    <strong>Marco Valerio</strong>
                  </div>
                  <div>
                    <span>Assessments</span>
                    <strong>Passed (89/100)</strong>
                  </div>
                  <div>
                    <span>Onboarding</span>
                    <strong className={styles.toneGood}>Checklist Verified</strong>
                  </div>
                </div>
              </div>
            </div>
            <div className={styles.editorialText}>
              <p className={styles.eyebrow}>Recruitment &amp; Onboarding</p>
              <h2 id="hiring-story-heading">Great teams start with great people.</h2>
              <p className={styles.editorialLead}>
                Give candidates a calm, transparent hiring experience from their first application to their onboarding checklist—while keeping every interview note, document check, and offer approval in one place.
              </p>
              <ul className={styles.showcaseOutcomes}>
                <li>
                  <Check size={16} aria-hidden="true" />
                  <span>Structured screening, interview, assessment, and offer stages</span>
                </li>
                <li>
                  <Check size={16} aria-hidden="true" />
                  <span>Verified document requirements tailored to each organization</span>
                </li>
                <li>
                  <Check size={16} aria-hidden="true" />
                  <span>Direct conversion into active employee records with zero re-entry</span>
                </li>
              </ul>
              <Link href="/register" className={styles.textCta}>
                Launch your hiring workspace <ArrowRight size={16} aria-hidden="true" />
              </Link>
            </div>
          </div>
        </RevealOnScroll>
      </div>
    </section>
  );
}

function Lifecycle() {
  return (
    <section className={styles.bandWhite} id="lifecycle" aria-labelledby="lifecycle-heading">
      <div className={styles.container}>
        <RevealOnScroll>
          <div className={styles.sectionHeaderCenter}>
            <p className={styles.eyebrow}>Connected Employee Lifecycle</p>
            <h2 id="lifecycle-heading">From their first interview to their next payday.</h2>
            <p className={styles.sectionLead}>
              Every stage shares verified context—eliminating duplicate data entry across hiring, daily operations, and payroll.
            </p>
          </div>
          <ol className={styles.lifecycleTrack}>
            {lifecycleStages.map(({ number, title, text, Icon }) => (
              <li className={styles.lifecycleNode} key={title}>
                <div className={styles.lifecycleNodeTop}>
                  <span className={styles.lifecycleBadge}>
                    <Icon size={20} strokeWidth={1.8} aria-hidden="true" />
                  </span>
                  <span className={styles.lifecycleNum}>{number}</span>
                </div>
                <h3>{title}</h3>
                <p>{text}</p>
              </li>
            ))}
          </ol>
        </RevealOnScroll>
      </div>
    </section>
  );
}

function Modules() {
  return (
    <section className={styles.bandIvory} id="modules" aria-labelledby="modules-heading">
      <div className={styles.container}>
        <RevealOnScroll>
          <div className={styles.sectionHeaderCenter}>
            <p className={styles.eyebrow}>Interactive Product Showcase</p>
            <h2 id="modules-heading">Meet your new HR workspace.</h2>
            <p className={styles.sectionLead}>
              Explore how WorkPulse supports HR teams and staff across every daily workflow. Previews use synthetic sample records.
            </p>
          </div>
          <ProductModulesShowcase />
        </RevealOnScroll>
      </div>
    </section>
  );
}

function EmployeeExperience() {
  return (
    <section className={styles.bandPeach} id="employee-experience" aria-labelledby="ess-heading">
      <div className={styles.container}>
        <RevealOnScroll>
          <div className={styles.editorialSplit}>
            <div className={styles.editorialText}>
              <p className={styles.eyebrow}>Employee Self-Service</p>
              <h2 id="ess-heading">Empower every employee with clarity on the go.</h2>
              <p className={styles.editorialLead}>
                Staff shouldn&apos;t have to wait on HR emails to check leave balances, confirm daily attendance logs, or download their latest payslip.
              </p>
              <div className={styles.insetUiPanel} role="img" aria-label="Sample WorkPulse Employee Self-Service view">
                <div className={styles.insetUiHeader}>
                  <span>
                    <UserCheck size={14} aria-hidden="true" />
                    My ESS Portal &bull; Sample Employee
                  </span>
                  <span className={styles.showcaseBadgeGreen}>Active Account</span>
                </div>
                <div className={styles.insetUiGrid}>
                  <div>
                    <span>Available Leave</span>
                    <strong>12.0 Days</strong>
                  </div>
                  <div>
                    <span>Today&apos;s Log</span>
                    <strong>07:58 AM</strong>
                  </div>
                  <div>
                    <span>Latest Payslip</span>
                    <strong className={styles.toneGood}>Finalized</strong>
                  </div>
                </div>
              </div>
            </div>
            <div className={styles.photoFrame}>
              <Image
                src="/marketing/employee-mobile-ess.jpg"
                alt="Smiling Filipino employee checking Employee Self-Service on a smartphone in a bright workplace lounge"
                width={1200}
                height={900}
                sizes="(max-width: 960px) 100vw, 50vw"
                className={styles.photoImg}
              />
            </div>
          </div>
        </RevealOnScroll>
      </div>
    </section>
  );
}

function PeopleSection() {
  return (
    <section className={styles.bandWhite} id="people" aria-labelledby="people-heading">
      <div className={styles.container}>
        <RevealOnScroll>
          <div className={styles.editorialSplitReverse}>
            <div className={styles.photoFrame}>
              <Image
                src="/marketing/workplace-collaboration.jpg"
                alt="Filipino HR specialist, employee, and organization administrator collaborating around a sunlit table"
                width={1200}
                height={900}
                sizes="(max-width: 960px) 100vw, 50vw"
                className={styles.photoImg}
              />
            </div>
            <div className={styles.editorialText}>
              <p className={styles.eyebrow}>Built Around People</p>
              <h2 id="people-heading">Great workplaces begin with better people management.</h2>
              <p className={styles.editorialLead}>
                WorkPulse gives HR personnel, employees, and administrators the exact tools they need—with clear boundaries that protect sensitive records.
              </p>
              <div className={styles.peopleBenefitsList}>
                <article className={styles.peopleBenefitRow}>
                  <h3>For HR Personnel</h3>
                  <p>Coordinate hiring, onboarding, attendance, leave approvals, and payroll cutoffs without jumping between disconnected tools.</p>
                </article>
                <article className={styles.peopleBenefitRow}>
                  <h3>For Employees</h3>
                  <p>Check attendance logs, file leave requests, and access finalized payslips directly through self-service.</p>
                </article>
                <article className={styles.peopleBenefitRow}>
                  <h3>For Organization Administrators</h3>
                  <p>Configure workspace policies, branding, data retention governance, and plan entitlements with full organizational visibility.</p>
                </article>
              </div>
            </div>
          </div>
        </RevealOnScroll>
      </div>
    </section>
  );
}

function WorkforceIntelligence() {
  return (
    <section className={styles.bandBurgundy} id="intelligence" aria-labelledby="intelligence-heading">
      <div className={styles.container}>
        <RevealOnScroll>
          <div className={styles.intelligenceLayout}>
            <div className={styles.intelligenceTop}>
              <div>
                <p className={styles.eyebrowLight}>Workforce Intelligence</p>
                <h2 id="intelligence-heading">See what&apos;s happening. Prepare for what&apos;s next.</h2>
                <p className={styles.sectionLeadLight}>
                  Turn verified attendance, leave, and hiring history into structured insights built for HR review.
                </p>
              </div>
              <div className={styles.intelligenceCtaBox}>
                <p>
                  <strong>Upgrade to Pro</strong> to unlock predictive trend projections, prescriptive HR recommendations, and advanced analytics exports.
                </p>
                <Link href="#plans" className={styles.ivoryButton}>
                  Compare Basic &amp; Pro <ArrowRight size={15} aria-hidden="true" />
                </Link>
              </div>
            </div>

            <div className={styles.intelligenceGrid}>
              <article className={styles.intelligenceCard}>
                <span className={styles.intelligenceLabel}>
                  <BarChart3 size={14} aria-hidden="true" />
                  Descriptive
                </span>
                <h3>Current workforce pulse</h3>
                <p>
                  Track active headcount, daily attendance status, leave distribution, and hiring pipeline volume across departments.
                </p>
              </article>
              <article className={styles.intelligenceCard}>
                <span className={styles.intelligenceLabel}>
                  <TrendingUp size={14} aria-hidden="true" />
                  Predictive (Pro)
                </span>
                <h3>Rolling-origin trend forecasts</h3>
                <p>
                  Inspect short-horizon attendance and recruitment projections generated from historical workspace observations when minimum support is met.
                </p>
              </article>
              <article className={styles.intelligenceCard}>
                <span className={styles.intelligenceLabel}>
                  <Sparkles size={14} aria-hidden="true" />
                  Prescriptive (Pro)
                </span>
                <h3>Actionable HR guidance</h3>
                <p>
                  Surface clear, review-oriented recommendations for shift coverage, onboarding readiness, and hiring bottlenecks—keeping HR in control.
                </p>
              </article>
            </div>
            <p className={styles.intelligenceDisclaimer}>
              Forecasts and recommendations depend on recorded historical data and support thresholds; WorkPulse provides decision-support insights for HR review rather than guaranteed predictions.
            </p>
          </div>
        </RevealOnScroll>
      </div>
    </section>
  );
}

function IndustrySolutions() {
  return (
    <section className={styles.bandIvory} id="solutions" aria-labelledby="solutions-heading">
      <div className={styles.container}>
        <RevealOnScroll>
          <div className={styles.sectionHeaderCenter}>
            <p className={styles.eyebrow}>Industry Solutions</p>
            <h2 id="solutions-heading">Multi-tenant by design for institutions and growing businesses.</h2>
            <p className={styles.sectionLead}>
              Whether you support faculty and campus personnel or a growing business team, every organization operates in its own isolated workspace.
            </p>
          </div>
          <div className={styles.solutionsGrid}>
            <article className={styles.solutionPhotoCard}>
              <div className={styles.solutionPhotoWrap}>
                <Image
                  src="/marketing/solution-education.jpg"
                  alt="Filipino educators and school administrators collaborating in a bright campus room"
                  width={1200}
                  height={750}
                  sizes="(max-width: 830px) 100vw, 50vw"
                  className={styles.photoImg}
                />
              </div>
              <div className={styles.solutionPhotoBody}>
                <h3>Educational Institutions</h3>
                <p>
                  Support teaching and non-teaching classifications, academic probation terms, structured recruitment document policies, and campus RFID attendance.
                </p>
                <ul className={styles.solutionList}>
                  <li><Check size={15} aria-hidden="true" /><span>Configurable teaching and non-teaching hiring checklists</span></li>
                  <li><Check size={15} aria-hidden="true" /><span>Probation and regularization milestone tracking</span></li>
                  <li><Check size={15} aria-hidden="true" /><span>Dedicated careers portal per institution workspace</span></li>
                </ul>
              </div>
            </article>
            <article className={styles.solutionPhotoCard}>
              <div className={styles.solutionPhotoWrap}>
                <Image
                  src="/marketing/solution-smb.jpg"
                  alt="Filipino small business owner and team reviewing operations together"
                  width={1200}
                  height={750}
                  sizes="(max-width: 830px) 100vw, 50vw"
                  className={styles.photoImg}
                />
              </div>
              <div className={styles.solutionPhotoBody}>
                <h3>Small &amp; Medium Businesses</h3>
                <p>
                  Replace ad-hoc spreadsheets with unified applicant tracking, shift scheduling, statutory payroll processing, and employee self-service.
                </p>
                <ul className={styles.solutionList}>
                  <li><Check size={15} aria-hidden="true" /><span>Fast organization registration and workspace setup</span></li>
                  <li><Check size={15} aria-hidden="true" /><span>Automated attendance-to-payroll cutoff calculations</span></li>
                  <li><Check size={15} aria-hidden="true" /><span>Scalable Basic and Pro feature entitlements</span></li>
                </ul>
              </div>
            </article>
          </div>
        </RevealOnScroll>
      </div>
    </section>
  );
}

function DataProtection() {
  return (
    <section className={styles.bandWhite} id="security" aria-labelledby="security-heading">
      <div className={styles.container}>
        <RevealOnScroll>
          <div className={styles.sectionHeaderCenter}>
            <p className={styles.eyebrow}>Cloud &amp; Data Protection</p>
            <h2 id="security-heading">Your workforce. Your data. Your peace of mind.</h2>
            <p className={styles.sectionLead}>
              Built with strict tenant isolation, role-based access boundaries, and configurable data retention governance.
            </p>
          </div>
          <div className={styles.protectionGrid}>
            <article className={styles.protectionCard}>
              <Cloud size={22} aria-hidden="true" />
              <h3>AWS Hosting &amp; HTTPS</h3>
              <p>Deployed with TLS/HTTPS encryption in transit and isolated private storage outside the public web root.</p>
            </article>
            <article className={styles.protectionCard}>
              <ShieldCheck size={22} aria-hidden="true" />
              <h3>Tenant Isolation</h3>
              <p>Signed routing context and organization-scoped database queries keep workspace data strictly separated.</p>
            </article>
            <article className={styles.protectionCard}>
              <LockKeyhole size={22} aria-hidden="true" />
              <h3>Role-Based Permissions</h3>
              <p>Separate boundaries for HR administrators, hiring managers, employees, and platform administrators.</p>
            </article>
            <article className={styles.protectionCard}>
              <DatabaseZap size={22} aria-hidden="true" />
              <h3>Retention Management</h3>
              <p>Configurable workspace retention policies with reviewable audit trails and protected financial snapshots.</p>
            </article>
          </div>
          <div className={styles.protectionFooter}>
            <Link href="/security" className={styles.textCta}>
              Read more about WorkPulse security <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
        </RevealOnScroll>
      </div>
    </section>
  );
}

function GettingStarted() {
  return (
    <section className={styles.bandIvory} id="getting-started" aria-labelledby="start-heading">
      <div className={styles.container}>
        <RevealOnScroll>
          <div className={styles.sectionHeaderCenter}>
            <p className={styles.eyebrow}>Getting Started</p>
            <h2 id="start-heading">Up and running in three straightforward steps.</h2>
          </div>
          <div className={styles.stepsGrid}>
            <article className={styles.stepCard}>
              <span className={styles.stepNum}>1</span>
              <h3>Register your organization</h3>
              <p>Create your workspace name, verify your administrator email, and activate your dedicated organization portal.</p>
            </article>
            <article className={styles.stepCard}>
              <span className={styles.stepNum}>2</span>
              <h3>Configure workspace &amp; policies</h3>
              <p>Set up work schedules, leave types, hiring requirements, payroll settings, and optional organization branding.</p>
            </article>
            <article className={styles.stepCard}>
              <span className={styles.stepNum}>3</span>
              <h3>Manage your workforce</h3>
              <p>Publish roles, onboard employees, track daily attendance, run payroll cutoffs, and empower staff via ESS.</p>
            </article>
          </div>
        </RevealOnScroll>
      </div>
    </section>
  );
}

function Plans() {
  return (
    <section className={styles.bandWhite} id="plans" aria-labelledby="plans-heading">
      <div className={styles.container}>
        <RevealOnScroll>
          <div className={styles.sectionHeaderCenter}>
            <p className={styles.eyebrow}>WorkPulse Subscriptions</p>
            <h2 id="plans-heading">Plans built for clarity today and growth tomorrow.</h2>
            <p className={styles.sectionLead}>
              Start with essential HR, attendance, and payroll tools on Basic, or unlock AI resume parsing, unlimited job postings, and predictive analytics on Pro.
            </p>
          </div>
          <div className={styles.planGrid}>
            <article className={styles.planCard}>
              <div className={styles.planHeader}>
                <span className={styles.planIcon}><Layers3 size={25} strokeWidth={1.8} /></span>
                <div><h3>Basic</h3><p>Essential HR, attendance, leave, and payroll operations.</p></div>
              </div>
              <div className={styles.planPrice}>Price available upon request</div>
              <ul>{basic.map(item => <li key={item}><Check size={16} aria-hidden="true" /><span>{item}</span></li>)}</ul>
              <Link href="/register" className={styles.planOutlineButton}>Start with Basic <ArrowRight size={16} aria-hidden="true" /></Link>
            </article>
            <article className={styles.planCardPro}>
              <div className={styles.planHeader}>
                <span className={styles.planIcon}><Zap size={25} strokeWidth={1.8} /></span>
                <div><h3>Pro</h3><p>Advanced intelligence, AI parsing, and unlimited hiring scale.</p></div>
              </div>
              <div className={styles.planPricePro}>Contact for pricing</div>
              <ul>{pro.map(item => <li key={item}><Check size={16} aria-hidden="true" /><span>{item}</span></li>)}</ul>
              <Link href="/register" className={styles.planFilledButton}>Get started with Pro <ArrowRight size={16} aria-hidden="true" /></Link>
            </article>
          </div>
        </RevealOnScroll>
      </div>
    </section>
  );
}

function FaqSection() {
  return (
    <section className={styles.bandPeach} id="faq" aria-labelledby="faq-heading">
      <div className={styles.container}>
        <RevealOnScroll>
          <div className={styles.sectionHeaderCenter}>
            <p className={styles.eyebrow}>Frequently Asked Questions</p>
            <h2 id="faq-heading">Clear answers before you launch your workspace.</h2>
          </div>
          <FaqAccordion items={faqItems} />
        </RevealOnScroll>
      </div>
    </section>
  );
}

function FinalCTA() {
  return (
    <section className={styles.finalTeamBand} id="final-cta" aria-labelledby="final-cta-heading">
      <Image
        src="/marketing/team-wide-banner.jpg"
        alt="Diverse Filipino workplace team smiling together in a sunlit modern office"
        fill
        sizes="100vw"
        className={styles.finalTeamBg}
      />
      <div className={styles.finalTeamScrim} aria-hidden="true" />
      <div className={styles.finalTeamContent}>
        <div className={styles.finalTeamInner}>
          <p className={styles.eyebrowLight}>People First. Paperwork Second.</p>
          <h2 id="final-cta-heading">Behind every great organization are great people.</h2>
          <p>
            Give your HR team, administrators, and employees one unified platform built around clarity, trust, and everyday ease.
          </p>
          <div className={styles.finalTeamActions}>
            <Link href="/register" className={styles.ivoryButton}>
              Get Started <ArrowRight size={16} aria-hidden="true" />
            </Link>
            <Link href="#modules" className={styles.burgundyOutlineButton}>
              Explore Product Tour <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

function Footer({ workspaceUrl }: { workspaceUrl: string }) {
  return (
    <footer className={styles.bandDark}>
      <div className={styles.darkFooterInner}>
        <div className={styles.darkFooterBrand}>
          <Link
            href="/"
            aria-label="WorkPulse home"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              background: '#fffaf4',
              padding: '8px 14px',
              borderRadius: '8px',
            }}
          >
            <Image
              src="/branding/workpulse-logo.png?v=trans-2"
              alt="WorkPulse"
              width={163}
              height={34}
              unoptimized
            />
          </Link>
          <p>
            Workforce operations and HR management built to keep people first and paperwork second.
          </p>
        </div>
        <nav aria-label="Footer navigation" className={styles.darkFooterCols}>
          <div>
            <strong>Product</strong>
            <Link href="#pain-points">Why WorkPulse</Link>
            <Link href="#hiring-story">Recruitment</Link>
            <Link href="#lifecycle">Employee Lifecycle</Link>
            <Link href="#modules">Product Showcase</Link>
            <Link href="#intelligence">Workforce Intelligence</Link>
          </div>
          <div>
            <strong>Solutions</strong>
            <Link href="#solutions">Education &amp; SMBs</Link>
            <Link href="#employee-experience">Employee Self-Service</Link>
            <Link href="#people">HR, Staff &amp; Admins</Link>
            <Link href="/features">All Features</Link>
          </div>
          <div>
            <strong>Workspace</strong>
            <Link href="#plans">Plans &amp; Entitlements</Link>
            <Link href="/register">Create Workspace</Link>
            <a href={workspaceUrl}>Find Workspace / Sign In</a>
          </div>
          <div>
            <strong>Trust &amp; Info</strong>
            <Link href="/security">Security &amp; Isolation</Link>
            <Link href="#getting-started">Getting Started</Link>
            <Link href="#faq">FAQ</Link>
          </div>
        </nav>
      </div>
      <div className={styles.darkFooterBottom}>
        <span>&copy; {new Date().getFullYear()} WorkPulse</span>
        <span>People first. Paperwork second.</span>
      </div>
    </footer>
  );
}

export default function HomePage() {
  const workspaceUrl = discoveryOrigin();
  return (
    <div className={styles.page}>
      <a href="#main-content" className={styles.skipLink}>Skip to main content</a>
      <LandingNavbar workspaceUrl={workspaceUrl} />
      <main id="main-content">
        <Hero workspaceUrl={workspaceUrl} />
        <PainPoints />
        <RecruitmentStory />
        <Lifecycle />
        <Modules />
        <EmployeeExperience />
        <PeopleSection />
        <WorkforceIntelligence />
        <IndustrySolutions />
        <DataProtection />
        <GettingStarted />
        <Plans />
        <FaqSection />
        <FinalCTA />
      </main>
      <Footer workspaceUrl={workspaceUrl} />
    </div>
  );
}
