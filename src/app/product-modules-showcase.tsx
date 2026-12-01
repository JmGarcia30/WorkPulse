'use client';

import { useState } from 'react';
import {
  BarChart3,
  BriefcaseBusiness,
  CheckCircle2,
  Clock3,
  CreditCard,
  ShieldCheck,
  TrendingUp,
  UserCheck,
} from 'lucide-react';
import styles from './landing-clean.module.css';

interface ShowcaseTab {
  id: string;
  label: string;
  eyebrow: string;
  headline: string;
  benefitCopy: string;
  outcomes: string[];
  preview: React.ReactNode;
}

const TABS: ShowcaseTab[] = [
  {
    id: 'recruitment',
    label: 'Recruitment',
    eyebrow: 'Hiring Pipeline & Onboarding',
    headline: 'Move strong candidates from application to employee file without re-typing.',
    benefitCopy:
      'Review applicant qualifications, track interview stages, and convert accepted offers into active employee records with onboarding checklists intact.',
    outcomes: [
      'Stage-gated screening, assessments, interviews, and offers',
      'AI-assisted resume parsing available on Pro plans',
      'Direct candidate-to-employee conversion with audit history',
    ],
    preview: (
      <div className={styles.showcaseFrame} role="img" aria-label="Synthetic WorkPulse recruitment pipeline interface">
        <div className={styles.showcaseBar}>
          <span className={styles.showcaseBarTitle}>
            <BriefcaseBusiness size={14} aria-hidden="true" />
            Hiring Pipeline &bull; Sample Workspace
          </span>
          <span className={styles.showcaseBadgeGreen}>Offer Accepted</span>
        </div>
        <div className={styles.showcaseProfileRow}>
          <div className={styles.showcaseAvatar}>MV</div>
          <div>
            <strong>Marco Valerio</strong>
            <p>Senior Systems Specialist &bull; Synthetic Candidate</p>
          </div>
        </div>
        <div className={styles.showcaseStatPair}>
          <div>
            <span>Readiness Status</span>
            <strong>Checklist Verified</strong>
          </div>
          <div>
            <span>Document Policy</span>
            <strong className={styles.toneGood}>11 / 11 Submitted</strong>
          </div>
        </div>
        <ul className={styles.showcaseCheckList}>
          <li>
            <CheckCircle2 size={14} aria-hidden="true" />
            <span>Initial Screening &amp; Department Interview: Recommended</span>
          </li>
          <li>
            <CheckCircle2 size={14} aria-hidden="true" />
            <span>Written Assessment: Passed (89 / 100)</span>
          </li>
          <li>
            <CheckCircle2 size={14} aria-hidden="true" />
            <span>Signed Offer &amp; Privacy Notice: Recorded</span>
          </li>
        </ul>
      </div>
    ),
  },
  {
    id: 'attendance',
    label: 'Attendance',
    eyebrow: 'Scheduling & RFID Kiosk',
    headline: 'Accurate time logs from the kiosk straight into payroll.',
    benefitCopy:
      'Assign shift schedules, capture RFID kiosk punches with cooldown and duplicate protection, and resolve attendance corrections through manager review.',
    outcomes: [
      'Shift schedule templates with grace periods and break rules',
      'Tenant-scoped RFID kiosk authentication and card enrollment',
      'Audited attendance corrections before payroll cutoffs',
    ],
    preview: (
      <div className={styles.showcaseFrame} role="img" aria-label="Synthetic WorkPulse attendance and RFID log interface">
        <div className={styles.showcaseBar}>
          <span className={styles.showcaseBarTitle}>
            <Clock3 size={14} aria-hidden="true" />
            Daily Attendance &bull; Sample Cutoff
          </span>
          <span className={styles.showcaseBadgeGreen}>On Time</span>
        </div>
        <div className={styles.showcasePunchGrid}>
          <div>
            <span>Time In (RFID)</span>
            <strong>07:58 AM</strong>
            <small>Main Campus Kiosk</small>
          </div>
          <div>
            <span>Time Out (RFID)</span>
            <strong>05:04 PM</strong>
            <small>Shift 08:00 &ndash; 17:00</small>
          </div>
        </div>
        <div className={styles.showcaseStatPair}>
          <div>
            <span>Late / Undertime</span>
            <strong>0 mins</strong>
          </div>
          <div>
            <span>Overtime</span>
            <strong>Approved (+0.5 hr)</strong>
          </div>
        </div>
        <ul className={styles.showcaseCheckList}>
          <li>
            <CheckCircle2 size={14} aria-hidden="true" />
            <span>Duplicate scan protection active for card digest</span>
          </li>
          <li>
            <CheckCircle2 size={14} aria-hidden="true" />
            <span>Leave balance &amp; holiday rules automatically applied</span>
          </li>
        </ul>
      </div>
    ),
  },
  {
    id: 'payroll',
    label: 'Payroll',
    eyebrow: 'Statutory & Cutoff Processing',
    headline: 'Review every deduction, finalize with confidence, and deliver payslips.',
    benefitCopy:
      'Combine attendance rates, leave treatment, and statutory contributions (SSS, PhilHealth, Pag-IBIG, and BIR withholding) in one transparent cutoff workflow.',
    outcomes: [
      'Employee-level attendance rate and compensation configuration',
      'Immutable finalized payroll snapshots with audit trails',
      'Instant delivery to Employee Self-Service payslip views',
    ],
    preview: (
      <div className={styles.showcaseFrame} role="img" aria-label="Synthetic WorkPulse payroll cutoff summary interface">
        <div className={styles.showcaseBar}>
          <span className={styles.showcaseBarTitle}>
            <CreditCard size={14} aria-hidden="true" />
            Payroll Cutoff &bull; Sample Statement
          </span>
          <span className={styles.showcaseBadgeBurgundy}>Finalized Snapshot</span>
        </div>
        <div className={styles.showcaseLedger}>
          <div>
            <span>Basic &amp; Taxable Earnings</span>
            <strong>PHP 19,500.00</strong>
          </div>
          <div>
            <span>SSS / PhilHealth / Pag-IBIG</span>
            <strong>- PHP 1,625.00</strong>
          </div>
          <div>
            <span>Withholding Tax (BIR)</span>
            <strong>- PHP 938.08</strong>
          </div>
          <div className={styles.showcaseLedgerTotal}>
            <span>Net Pay</span>
            <strong>PHP 16,936.92</strong>
          </div>
        </div>
        <ul className={styles.showcaseCheckList}>
          <li>
            <CheckCircle2 size={14} aria-hidden="true" />
            <span>Statutory reconciliation verified prior to finalization</span>
          </li>
          <li>
            <CheckCircle2 size={14} aria-hidden="true" />
            <span>Printable PDF payslip available in ESS</span>
          </li>
        </ul>
      </div>
    ),
  },
  {
    id: 'ess',
    label: 'Employee Self-Service',
    eyebrow: 'Staff Portal',
    headline: 'Fewer routine HR inquiries with clear self-service access.',
    benefitCopy:
      'Give employees a dedicated portal to check attendance logs, file leave requests, view finalized payslips, and manage their profile without emailing HR.',
    outcomes: [
      'Dedicated employee role separation from HR back-office routes',
      'Leave filing with real-time balance checks and approval status',
      'Direct access to finalized payslips and employment records',
    ],
    preview: (
      <div className={styles.showcaseFrame} role="img" aria-label="Synthetic WorkPulse Employee Self-Service portal interface">
        <div className={styles.showcaseBar}>
          <span className={styles.showcaseBarTitle}>
            <UserCheck size={14} aria-hidden="true" />
            My ESS Portal &bull; Sample Employee
          </span>
          <span className={styles.showcaseBadgeGreen}>Active Account</span>
        </div>
        <div className={styles.showcaseProfileRow}>
          <div className={styles.showcaseAvatar}>EV</div>
          <div>
            <strong>Elena Vance</strong>
            <p>EMP-2026-0014 &bull; Regular Employee</p>
          </div>
        </div>
        <div className={styles.showcaseStatPair}>
          <div>
            <span>Available Leave</span>
            <strong>12.0 Days</strong>
          </div>
          <div>
            <span>Latest Payslip</span>
            <strong className={styles.toneGood}>Ready to View</strong>
          </div>
        </div>
        <ul className={styles.showcaseCheckList}>
          <li>
            <CheckCircle2 size={14} aria-hidden="true" />
            <span>Attendance summary &amp; correction requests up to date</span>
          </li>
          <li>
            <CheckCircle2 size={14} aria-hidden="true" />
            <span>Role-scoped access isolated to own records</span>
          </li>
        </ul>
      </div>
    ),
  },
  {
    id: 'analytics',
    label: 'Analytics',
    eyebrow: 'Workforce Intelligence',
    headline: 'Spot attendance shifts and hiring bottlenecks early.',
    benefitCopy:
      'Track headcount, attendance trends, and recruitment velocity with descriptive dashboards—and unlock predictive forecasts and prescriptive HR actions on Pro.',
    outcomes: [
      'Descriptive workforce, attendance, leave, and hiring metrics',
      'Rolling-origin predictive trends for attendance and recruitment',
      'Prescriptive HR recommendations with transparent support thresholds',
    ],
    preview: (
      <div className={styles.showcaseFrame} role="img" aria-label="Synthetic WorkPulse HR analytics interface">
        <div className={styles.showcaseBar}>
          <span className={styles.showcaseBarTitle}>
            <BarChart3 size={14} aria-hidden="true" />
            Workforce Analytics &bull; Sample Trends
          </span>
          <span className={styles.showcaseBadgeBurgundy}>Pro Intelligence</span>
        </div>
        <div className={styles.showcaseStatPair}>
          <div>
            <span>Attendance Rate</span>
            <strong>96.4%</strong>
          </div>
          <div>
            <span>Forecast Horizon</span>
            <strong>Next 4 Weeks</strong>
          </div>
        </div>
        <div className={styles.showcaseChartBox}>
          <div className={styles.showcaseChartHeader}>
            <span>
              <TrendingUp size={13} aria-hidden="true" />
              Observed vs. Projected Attendance
            </span>
            <small>Sample data</small>
          </div>
          <svg viewBox="0 0 380 84" className={styles.showcaseChartSvg} aria-hidden="true">
            <path
              d="M8 62 L68 54 L128 48 L188 52 L248 38 L308 32"
              fill="none"
              stroke="#7a0000"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            <path
              d="M308 32 L340 28 L372 24"
              fill="none"
              stroke="#b46b55"
              strokeWidth="2.5"
              strokeDasharray="5 5"
              strokeLinecap="round"
            />
            <circle cx="308" cy="32" r="4" fill="#7a0000" />
            <circle cx="372" cy="24" r="4" fill="#b46b55" />
          </svg>
        </div>
        <ul className={styles.showcaseCheckList}>
          <li>
            <ShieldCheck size={14} aria-hidden="true" />
            <span>Prescriptive action: Review shift coverage for Operations</span>
          </li>
        </ul>
      </div>
    ),
  },
];

export function ProductModulesShowcase() {
  const [activeIndex, setActiveIndex] = useState(0);
  const current = TABS[activeIndex];

  return (
    <div className={styles.showcaseWrap}>
      <div className={styles.showcaseTabs} role="tablist" aria-label="WorkPulse product modules">
        {TABS.map((tab, index) => {
          const selected = index === activeIndex;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              id={`tab-${tab.id}`}
              aria-selected={selected}
              aria-controls={`panel-${tab.id}`}
              className={`${styles.showcaseTab} ${selected ? styles.showcaseTabActive : ''}`}
              onClick={() => setActiveIndex(index)}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <div
        id={`panel-${current.id}`}
        role="tabpanel"
        aria-labelledby={`tab-${current.id}`}
        className={styles.showcasePanel}
      >
        <div className={styles.showcaseCopy}>
          <p className={styles.eyebrow}>{current.eyebrow}</p>
          <h3>{current.headline}</h3>
          <p className={styles.showcaseSummary}>{current.benefitCopy}</p>
          <ul className={styles.showcaseOutcomes}>
            {current.outcomes.map((item) => (
              <li key={item}>
                <CheckCircle2 size={16} aria-hidden="true" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className={styles.showcaseVisual}>{current.preview}</div>
      </div>
    </div>
  );
}
