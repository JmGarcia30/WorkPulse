import { getAnalytics } from '@/features/analytics/queries';
import { AnalyticsFilterError, type AnalyticsFilters } from '@/features/analytics/date-range';
import { getSession } from '@/lib/auth/session';
import { canViewAnalytics } from '@/lib/permissions/rbac';
import { prisma } from '@/lib/db/prisma';
import { fileResponse, pdfDocument } from '@/features/reports/export-utils';
import { localStorageProvider } from '@/lib/storage';
import { formatStatusLabel } from '@/lib/ui/format-status';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function fail(message: string, status: number) {
  return new Response(message, { status, headers: { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' } });
}

export async function GET(request: Request) {
  const user = await getSession();
  if (!user || !canViewAnalytics(user)) return fail('Not authorized to export analytics.', 403);
  const params = new URL(request.url).searchParams;
  const keys = ['preset', 'from', 'to', 'category'] as const;
  const filters: AnalyticsFilters = {};
  for (const key of keys) {
    const value = params.get(key);
    if (value !== null) {
      if (value.length > 30) return fail('Invalid report filter.', 400);
      filters[key] = value;
    }
  }

  try {
    // Reuse the dashboard's tenant-scoped analytics read model and date validation.
    const [data, organization] = await Promise.all([
      getAnalytics(filters),
      prisma.organization.findUniqueOrThrow({ where: { id: user.organizationId }, select: { name: true, branding: { select: { displayName: true, primaryColor: true, accentColor: true, logoStorageKey: true } } } }),
    ]);
    let logo: { bytes: Uint8Array; contentType: string } | null = null;
    if (organization.branding?.logoStorageKey) {
      try {
        const stored = await localStorageProvider.get(organization.branding.logoStorageKey);
        logo = { bytes: new Uint8Array(stored.buffer), contentType: stored.contentType };
      } catch {
        logo = null;
      }
    }
    const rawView = params.get('view');
    const view = rawView === 'descriptive' || rawView === 'predictive' || rawView === 'prescriptive' ? rawView : 'all';
    const { range, workforce, attendance, leave, payroll, employment, recruitment } = data;
    const descriptiveSections = [
      {
        heading: 'Workforce & Department Distribution',
        bars: workforce.departments.slice(0, 6).map(d => ({ label: d.name, value: d.count })),
        lines: [
          'Active: ' + workforce.active + ' | Inactive: ' + workforce.inactive + ' | Separated: ' + workforce.separated,
          'Teaching: ' + workforce.teaching + ' | Non-teaching: ' + workforce.nonTeaching,
          'Probationary: ' + workforce.probationary + ' | Regular: ' + workforce.regular,
          'New conversions in range: ' + workforce.conversions,
        ],
      },
      { heading: 'Attendance', lines: [
        'Recorded days: ' + attendance.recordedDays + ' | Present: ' + attendance.presentDays + ' | Absent: ' + attendance.absentDays,
        'Incomplete days: ' + attendance.incompleteDays + ' | Late occurrences: ' + attendance.lateOccurrences,
        'Attendance rate: ' + (attendance.rate === null ? 'N/A' : attendance.rate.toFixed(1) + '%'),
      ] },
      {
        heading: 'Recruitment & Hiring Pipeline',
        bars: recruitment.stages.slice(0, 6).map(s => ({ label: formatStatusLabel(s.status), value: s.count })),
        lines: [
          'Total applications in range: ' + recruitment.total,
          ...(recruitment.stages.length === 0 ? ['No applications submitted in the selected period.'] : []),
        ],
      },
      { heading: 'Leave', lines: [
        'Requests: ' + leave.requests + ' | Pending: ' + leave.pending + ' | Approved: ' + leave.approved,
        'Rejected: ' + leave.rejected + ' | Withdrawn: ' + leave.withdrawn + ' | Cancelled: ' + leave.cancelled,
        'Approved charge units: ' + leave.approvedUnits,
        ...leave.byType.map(item => item.name + ': ' + item.count),
      ] },
      { heading: 'Finalized Payroll', lines: [
        'Entries: ' + payroll.entries + ' | Finalized entries: ' + payroll.finalizedEntries,
        'Finalized periods: ' + payroll.finalizedPeriods,
        ...payroll.totals.map(item => item.currency + ': gross ' + item.gross + ' | deductions ' + item.deductions + ' | net ' + item.net),
        ...(payroll.unavailableCurrencyEntries ? ['Entries with unavailable currency: ' + payroll.unavailableCurrencyEntries] : []),
        ...(!payroll.totals.length ? ['No finalized monetary totals in this period.'] : []),
      ] },
      { heading: 'Probation and Employment Actions', lines: [
        'Active probation: ' + employment.activeProbationCases,
        'Teaching: ' + employment.teachingCases + ' | Non-teaching: ' + employment.nonTeachingCases,
        'Actions requiring attention: ' + employment.actionCount,
        ...employment.actions.map(item => item.employeeNumber + ' | ' + item.employeeName + ' | ' + item.status + ' | ' + item.date),
      ] },
    ];
    const predictiveSections = [data.forecasts.attendance, data.forecasts.recruitment].map(forecast => ({
      heading: forecast.kind === 'attendance' ? 'Attendance Forecast' : 'Recruitment Application-volume Forecast',
      trend: {
        observed: forecast.history.map(week => ({ label: week.from, value: week.value })),
        forecast: { label: forecast.nextFrom, value: forecast.prediction },
        unit: forecast.kind === 'attendance' ? '%' : '',
      },
      lines: [
        'Forecast week: ' + forecast.nextFrom + ' to ' + forecast.nextTo + ' | ' + data.timeZone,
        'Training history: ' + data.forecasts.historyFrom + ' to ' + data.forecasts.historyTo + '; independent of descriptive date filters.',
        forecast.methodology,
        ...(forecast.status === 'insufficient' ? [forecast.message] : [
          'Estimated weekly ' + (forecast.kind === 'attendance' ? 'attendance rate: ' + forecast.prediction + '%' : 'application volume: ' + forecast.prediction),
          'Prior four-week average: ' + forecast.comparison.previous + ' | Recent four-week average: ' + forecast.comparison.current + ' | Change: ' + forecast.comparison.change + ' ' + forecast.unit,
          forecast.evaluationMethod,
          'MAE: ' + forecast.evaluation.mae + ' ' + forecast.unit + ' | RMSE: ' + forecast.evaluation.rmse + ' | Baseline MAE: ' + forecast.evaluation.baselineMae,
          ...forecast.evaluation.folds.map(fold => fold.from + ': actual ' + fold.actual + ', forecast ' + fold.predicted + ', baseline ' + fold.baseline),
          ...(forecast.evaluation.competitive ? [] : ['Baseline was more accurate; no recommendation is generated from this forecast.']),
        ]),
        'Attendance uses finalized normal present/absent/incomplete records; current employment category applies. Recruitment includes archived applications across the organization and ignores employee category.',
        'Weeks without retained application records remain unknown and prevent forecasting; no completeness ledger establishes zero activity. Deleted/imported records, holidays, seasonality and changing staffing or vacancies may distort forecasts. No calibrated confidence intervals.',
      ],
    }));
    const prescriptiveSections = [
      { heading: 'Suggested HR Responses', lines: [
        ...data.forecasts.recommendations.flatMap(item => [item.action, item.evidence]),
        ...(!data.forecasts.recommendations.length ? ['No verified actionable trend or insufficient evidence.'] : []),
        'Human HR review required. Planning support only; no employee risk scores or automated employment decisions.',
      ] },
    ];
    const notesSection = { heading: 'Notes', lines: [
      'This summary uses stored WorkPulse records and the same calculation rules as the HR Analytics dashboard.',
      'Workforce and probation counts reflect current status; historical date filters apply to events and conversions only.',
      'Monetary totals include finalized payroll only and keep different currencies separate.',
    ] };
    const titles = {
      all: 'HR Analytics Summary',
      descriptive: 'HR Descriptive Analytics Report',
      predictive: 'HR Predictive Analytics Report',
      prescriptive: 'HR Prescriptive Analytics Report',
    };
    const sections = [
      ...(view === 'all' || view === 'descriptive' ? descriptiveSections : []),
      ...(view === 'all' || view === 'predictive' ? predictiveSections : []),
      ...(view === 'all' || view === 'prescriptive' ? prescriptiveSections : []),
      notesSection,
    ];
    const pdf = await pdfDocument({
      title: titles[view],
      organization: organization.branding?.displayName || organization.name,
      brandColor: organization.branding?.primaryColor,
      accentColor: organization.branding?.accentColor,
      logo,
      period: range.from + ' to ' + range.to + ' | ' + data.timeZone + ' | ' + (range.category && range.category !== 'ALL' ? range.category : 'All employee types'),
      sections,
    });
    const suffix = view === 'all' ? '' : '-' + view;
    return fileResponse(pdf, 'workpulse-analytics' + suffix + '-' + range.from + '-to-' + range.to + '.pdf', 'pdf');
  } catch (error) {
    if (error instanceof Error && error.message==='SUBSCRIPTION_FEATURE_UNAVAILABLE') return fail('Full analytics reports need access to their source services under your workspace agreement.',403);
    if (error instanceof AnalyticsFilterError) return fail(error.message, 400);
    return fail('Analytics report could not be generated.', 500);
  }
}
