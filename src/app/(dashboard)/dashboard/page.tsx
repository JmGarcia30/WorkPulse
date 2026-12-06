import { isSagaOrganizationSlug } from '@/lib/tenant/saga';
import { redirect } from 'next/navigation';
import { Role } from '@prisma/client';
import { prisma } from '@/lib/db/prisma';
import { requestWorkspacePath } from '@/lib/tenant/server';
import { getBackOfficeReadContext } from '@/lib/auth/guards';
import { readDashboardData } from '@/features/dashboard/read-model';
import { DashboardHeader } from '@/components/dashboard/DashboardHeader';
import { DashboardSummaryCards } from '@/components/dashboard/DashboardSummaryCards';
import { AttendanceTrackerDonut } from '@/components/dashboard/AttendanceTrackerDonut';
import { WeeklyAttendanceTrend } from '@/components/dashboard/WeeklyAttendanceTrend';
import { HrSchedulePanel } from '@/components/dashboard/HrSchedulePanel';
import { HiringPipelineWidget } from '@/components/dashboard/HiringPipelineWidget';
import { RequiresAttentionWidget } from '@/components/dashboard/RequiresAttentionWidget';
import { TenantLink } from '@/components/ui/TenantLink';

export default async function DashboardPage() {
  const user = await getBackOfficeReadContext();

  // Only newly registered workspaces need first-time setup. SAGA retains its
  // established institutional branding and existing HR dashboard flow.
  if (user.role === Role.HR_ADMIN || user.role === Role.ORGANIZATION_ADMIN) {
    const [organization, branding] = await Promise.all([
      prisma.organization.findUnique({ where: { id: user.organizationId }, select: { slug: true } }),
      prisma.organizationBranding.findUnique({
        where: { organizationId: user.organizationId },
        select: { displayName: true, primaryColor: true, accentColor: true },
      }),
    ]);
    if (organization && !isSagaOrganizationSlug(organization.slug) &&
        (!branding?.displayName || !branding?.primaryColor || !branding?.accentColor)) {
      redirect(await requestWorkspacePath('/dashboard/organization/setup'));
    }
  }

  const data = await readDashboardData(user);

  if (!data) {
    redirect('/login');
  }

  const showOnboardingActions =
    data.enabledServices.length > 0 &&
    data.summaryCards.totalEmployees === 0 &&
    data.summaryCards.openPositions === 0;

  return (
    <div className="space-y-6">
      {/* Top Header: Welcome on Left, 3 Compact Stats on Right */}
      <DashboardHeader
        userName={data.user.firstName}
        newHires={data.headerStats.newHires}
        attendanceRate={data.permissions.hasAttendanceAccess ? data.headerStats.attendanceRate : null}
        pendingActionsCount={data.headerStats.pendingActionsCount}
        asOfFormatted={data.asOfFormatted}
      />

      {showOnboardingActions && (
        <section aria-label="Workspace quick actions" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_3px_16px_rgba(30,35,40,0.05)]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-[#282934]">Get started with your workspace</h2>
              <p className="mt-0.5 text-xs text-[#62636B]">
                Add your team and finish configuring the services enabled for your organization.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {data.permissions.hasHrAccess && (
                <TenantLink href="/dashboard/employees/new" className="wp-button-primary px-3.5 py-2 text-xs">
                  Add employee
                </TenantLink>
              )}
              {data.permissions.hasAttendanceAccess && (
                <TenantLink href="/dashboard/attendance/schedules" className="wp-button-secondary px-3.5 py-2 text-xs">
                  Work schedules
                </TenantLink>
              )}
              {data.permissions.hasHiringAccess && (
                <TenantLink href="/dashboard/hiring/jobs/new" className="wp-button-secondary px-3.5 py-2 text-xs">
                  Post job opening
                </TenantLink>
              )}
              {data.permissions.hasPayrollAccess && (
                <TenantLink href="/dashboard/payroll" className="wp-button-secondary px-3.5 py-2 text-xs">
                  Open payroll
                </TenantLink>
              )}
              {(user.role === Role.ORGANIZATION_ADMIN || user.role === Role.HR_ADMIN) && (
                <TenantLink href="/dashboard/organization/services" className="wp-button-secondary px-3.5 py-2 text-xs">
                  Workspace services
                </TenantLink>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Main & Middle Area: CSS Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        {/* Left Side: First Row (Metric Cards) + Middle Row (Donut & Trend / Pipeline) */}
        <div className="xl:col-span-8 flex flex-col gap-5">
          {/* First Row — Modular Summary Cards */}
          <DashboardSummaryCards
            totalEmployees={data.summaryCards.totalEmployees}
            presentToday={data.summaryCards.presentToday}
            openPositions={data.summaryCards.openPositions}
            hasHrAccess={data.permissions.hasHrAccess}
            hasAttendanceAccess={data.permissions.hasAttendanceAccess}
            hasHiringAccess={data.permissions.hasHiringAccess}
            hasPayrollAccess={data.permissions.hasPayrollAccess}
            totalCandidates={data.pipeline.totalActiveCandidates}
            scheduledInterviews={
              data.schedule.events.filter((e) => e.type === 'INTERVIEW').length
            }
          />

          {/* Middle Row — Attendance Tracker & Weekly Attendance Trend (when Attendance enabled & authorized) */}
          {data.permissions.hasAttendanceAccess ? (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-5 flex-1 items-stretch">
              <div className="md:col-span-5 h-full">
                <AttendanceTrackerDonut
                  present={data.attendanceDonut.present}
                  absent={data.attendanceDonut.absent}
                  incomplete={data.attendanceDonut.incomplete}
                  approvedLeave={data.attendanceDonut.approvedLeave}
                  totalRecorded={data.attendanceDonut.totalRecorded}
                  rate={data.attendanceDonut.rate}
                />
              </div>
              <div className="md:col-span-7 h-full">
                <WeeklyAttendanceTrend
                  weekRangeLabel={data.weeklyTrend.weekRangeLabel}
                  days={data.weeklyTrend.days}
                  totalPresentThisWeek={data.weeklyTrend.totalPresentThisWeek}
                  avgDailyPresent={data.weeklyTrend.avgDailyPresent}
                />
              </div>
            </div>
          ) : data.permissions.hasHiringAccess ? (
            <div className="flex-1">
              <HiringPipelineWidget
                totalActiveCandidates={data.pipeline.totalActiveCandidates}
                stages={data.pipeline.stages}
              />
            </div>
          ) : null}
        </div>

        {/* Right Side — Schedule Panel (Calendar & Timeline) */}
        <div className="xl:col-span-4 h-full">
          <HrSchedulePanel
            currentDateStr={data.schedule.currentDateStr}
            days={data.schedule.days}
            events={data.schedule.events}
            timeZone={data.branding.timeZone}
          />
        </div>
      </div>

      {/* Bottom Area: Recruitment Pipeline (if HR + Attendance + Hiring) and Action Queue */}
      {data.permissions.hasAttendanceAccess && data.permissions.hasHiringAccess ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          <div className="lg:col-span-4 h-full">
            <HiringPipelineWidget
              totalActiveCandidates={data.pipeline.totalActiveCandidates}
              stages={data.pipeline.stages}
            />
          </div>
          <div className="lg:col-span-8 h-full">
            <RequiresAttentionWidget items={data.attentionQueue} />
          </div>
        </div>
      ) : (
        <div className="w-full">
          <RequiresAttentionWidget items={data.attentionQueue} />
        </div>
      )}
    </div>
  );
}
