import Link from 'next/link';
import { Banknote, Users, UserCheck, Briefcase, CalendarCheck } from 'lucide-react';

interface DashboardSummaryCardsProps {
  totalEmployees: number;
  presentToday: number;
  openPositions: number;
  hasHrAccess: boolean;
  hasAttendanceAccess?: boolean;
  hasHiringAccess?: boolean;
  hasPayrollAccess?: boolean;
  totalCandidates?: number;
  scheduledInterviews?: number;
}

export function DashboardSummaryCards({
  totalEmployees,
  presentToday,
  openPositions,
  hasHrAccess,
  hasAttendanceAccess = hasHrAccess,
  hasHiringAccess = true,
  hasPayrollAccess = false,
  totalCandidates = 0,
  scheduledInterviews = 0,
}: DashboardSummaryCardsProps) {
  const cards = hasHrAccess
    ? [
      ...(hasAttendanceAccess ? [{
        title: 'Present Today',
        supportingLabel: 'Employees Checked In',
        value: presentToday,
        icon: UserCheck,
        href: '/dashboard/attendance',
        badgeColor: 'text-[#282934] bg-[rgba(40,41,52,0.08)]',
      }] : []),
      {
        title: 'Total Employees',
        supportingLabel: 'Active Staff',
        value: totalEmployees,
        icon: Users,
        href: '/dashboard/employees',
        badgeColor: 'text-[#282934] bg-[rgba(40,41,52,0.08)]',
      },
      ...(hasHiringAccess ? [{
        title: 'Open Positions',
        supportingLabel: 'Active Job Openings',
        value: openPositions,
        icon: Briefcase,
        href: '/dashboard/hiring/jobs',
        badgeColor: 'text-[#282934] bg-[rgba(40,41,52,0.08)]',
      }] : hasPayrollAccess ? [{
        title: 'Payroll Operations',
        supportingLabel: 'Compensation & Periods',
        value: totalEmployees,
        icon: Banknote,
        href: '/dashboard/payroll',
        badgeColor: 'text-[#282934] bg-[rgba(40,41,52,0.08)]',
      }] : []),
    ]
    : hasHiringAccess
      ? [
        {
          title: 'Open Positions',
          supportingLabel: 'Active Job Openings',
          value: openPositions,
          icon: Briefcase,
          href: '/dashboard/hiring/jobs',
          badgeColor: 'text-[#282934] bg-[rgba(40,41,52,0.08)]',
        },
        {
          title: 'Active Candidates',
          supportingLabel: 'In Pipeline Evaluation',
          value: totalCandidates,
          icon: Users,
          href: '/dashboard/hiring/applicants',
          badgeColor: 'text-[#282934] bg-[rgba(40,41,52,0.08)]',
        },
        {
          title: 'Scheduled Interviews',
          supportingLabel: 'Upcoming Candidate Meetings',
          value: scheduledInterviews,
          icon: CalendarCheck,
          href: '/dashboard/hiring/interviews',
          badgeColor: 'text-[#282934] bg-[rgba(40,41,52,0.08)]',
        },
      ]
      : hasPayrollAccess
        ? [
          {
            title: 'Payroll Periods',
            supportingLabel: 'Manage Compensation & Runs',
            value: 'Open',
            icon: Banknote,
            href: '/dashboard/payroll',
            badgeColor: 'text-[#282934] bg-[rgba(40,41,52,0.08)]',
          },
        ]
        : [];

  if (cards.length === 0) return null;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <Link
            key={card.title}
            href={card.href}
            className="group relative flex flex-col justify-between rounded-2xl bg-white p-5 shadow-[0_3px_16px_rgba(30,35,40,0.06)] transition-all hover:shadow-[0_4px_20px_rgba(30,35,40,0.08)]"
          >
            {/* Top row: Icon Badge and Title */}
            <div className="flex items-center gap-3">
              <span
                className={`flex h-9 w-9 items-center justify-center rounded-xl text-sm transition-transform group-hover:scale-105 ${card.badgeColor}`}
              >
                <Icon className="h-4 w-4" />
              </span>
              <span className="text-sm font-semibold text-[#282934]">
                {card.title}
              </span>
            </div>

            {/* Bottom area: Supporting label and Large numerical statistic */}
            <div className="mt-5 space-y-1">
              <div className="text-xs font-medium text-[#777882]">
                {card.supportingLabel}
              </div>
              <div className="text-2xl sm:text-3xl font-bold tracking-tight text-[#282934] tabular-nums">
                {card.value.toLocaleString()}
              </div>
            </div>
          </Link>
        );
      })}
    </div>
  );
}
