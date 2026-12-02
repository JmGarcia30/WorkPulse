import { TenantLink } from '@/components/ui/TenantLink';
import type { AnalyticsViewModel } from './read-model';
import { ForecastTrendChart } from './AnalyticsCharts';

type ForecastsData = AnalyticsViewModel['forecasts'];
type ForecastItem = ForecastsData['attendance'];

function latestObserved(forecast: ForecastItem) {
  for (let i = forecast.history.length - 1; i >= 0; i--) {
    const val = forecast.history[i].value;
    if (val !== null) return { from: forecast.history[i].from, value: val };
  }
  return null;
}

function ForecastCard({ forecast }: { forecast: ForecastItem }) {
  const latest = latestObserved(forecast);
  const unitLabel = forecast.kind === 'attendance' ? '%' : ' applications';
  const title = forecast.kind === 'attendance' ? 'Attendance forecast' : 'Recruitment application-volume forecast';

  let interpretation = '';
  if (forecast.status === 'insufficient') {
    interpretation = forecast.message;
  } else {
    const dir = forecast.comparison.change > 0 ? 'increased' : forecast.comparison.change < 0 ? 'decreased' : 'remained steady';
    interpretation = `Recent four-week average ${dir} by ${Math.abs(forecast.comparison.change)} ${forecast.unit} compared with the prior four-week window. Based on this four-week moving average, next week is projected at ${forecast.prediction}${unitLabel}.`;
  }

  return (
    <div className="rounded-2xl border border-[var(--wp-border)] bg-[var(--wp-surface,#FFFFFF)] p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-base font-bold text-[var(--wp-text)]">{title}</h3>
          <p className="text-xs text-[var(--wp-text-muted)]">
            Forecast horizon: {forecast.nextFrom} to {forecast.nextTo} (Monday–Sunday)
          </p>
        </div>
        <span
          className="rounded-full px-2.5 py-1 text-[11px] font-semibold"
          style={{
            backgroundColor: 'color-mix(in srgb, var(--tenant-primary, #7A1C2E) 12%, transparent)',
            color: 'var(--tenant-primary, #7A1C2E)',
          }}
        >
          {forecast.status === 'ready' ? '4-week SMA forecast' : 'Insufficient history'}
        </span>
      </div>

      <div className="grid grid-cols-3 gap-3 rounded-xl border border-[var(--wp-border)] bg-[var(--wp-surface-muted,#F9FAFB)] p-3">
        <div>
          <p className="text-[11px] font-medium text-[var(--wp-text-muted)]">Latest observed</p>
          <p className="mt-0.5 text-lg font-bold tabular-nums text-[var(--wp-text)]">
            {latest ? `${latest.value.toFixed(forecast.kind === 'attendance' ? 1 : 0)}${forecast.kind === 'attendance' ? '%' : ''}` : 'N/A'}
          </p>
          {latest && <p className="text-[10px] text-[var(--wp-text-muted)]">{latest.from}</p>}
        </div>
        <div>
          <p className="text-[11px] font-medium text-[var(--wp-text-muted)]">Forecast value</p>
          <p className="mt-0.5 text-lg font-bold tabular-nums" style={{ color: 'var(--tenant-primary, #7A1C2E)' }}>
            {forecast.prediction !== null ? `${forecast.prediction}${forecast.kind === 'attendance' ? '%' : ''}` : 'Unavailable'}
          </p>
          <p className="text-[10px] text-[var(--wp-text-muted)]">
            {forecast.kind === 'attendance' ? 'Estimated weekly attendance rate' : 'Estimated weekly application volume'}
          </p>
        </div>
        <div>
          <p className="text-[11px] font-medium text-[var(--wp-text-muted)]">Backtest MAE</p>
          <p className="mt-0.5 text-lg font-bold tabular-nums text-[var(--wp-text)]">
            {forecast.status === 'ready' ? `${forecast.evaluation.mae}` : 'N/A'}
          </p>
          <p className="text-[10px] text-[var(--wp-text-muted)]">
            {forecast.status === 'ready' ? `Baseline ${forecast.evaluation.baselineMae}` : 'Needs 12 wks'}
          </p>
        </div>
      </div>

      <ForecastTrendChart forecast={forecast} />

      <div className="rounded-xl border border-[var(--wp-border)] bg-[var(--wp-surface-muted,#F9FAFB)] p-3 text-xs text-[var(--wp-text)]">
        <p className="font-semibold">Interpretation</p>
        <p className="mt-1 text-[var(--wp-text-muted)]">{interpretation}</p>
      </div>

      {forecast.status === 'ready' && (
        <div className="space-y-1 text-xs text-[var(--wp-text-muted)]">
          <p className="font-medium text-[var(--wp-text)]">
            {forecast.evaluation.competitive
              ? 'Model matches or improves on the naive last-week baseline in rolling backtests.'
              : 'Baseline was more accurate in rolling backtests; no prescriptive recommendation is generated.'}
          </p>
          <details className="pt-1">
            <summary className="cursor-pointer font-medium text-[var(--wp-text)]">Backtest results (4 rolling-origin folds)</summary>
            <ul className="mt-2 space-y-1 pl-2">
              {forecast.evaluation.folds.map(fold => (
                <li key={fold.from} className="tabular-nums">
                  {fold.from}: actual {fold.actual}, forecast {fold.predicted}, baseline {fold.baseline}
                </li>
              ))}
            </ul>
            <p className="mt-2">MAE: {forecast.evaluation.mae} {forecast.unit} · RMSE: {forecast.evaluation.rmse}</p>
          </details>
        </div>
      )}

      <details className="text-xs text-[var(--wp-text-muted)]">
        <summary className="cursor-pointer font-medium text-[var(--wp-text)]">Method and available history</summary>
        <p className="mt-2">{forecast.methodology}</p>
        <p className="mt-1">{forecast.evaluationMethod}</p>
        <ul className="mt-2 space-y-1 pl-2 tabular-nums">
          {forecast.history.map(week => (
            <li key={week.from}>
              {week.from}: {week.value === null ? 'insufficient / unknown' : `${week.value.toFixed(1)}${forecast.kind === 'attendance' ? '%' : ''}`} ({week.records} records)
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}

export function ForecastPanel({ forecasts }: { forecasts: ForecastsData }) {
  return (
    <section className="space-y-4">
      <div className="wp-card space-y-4 p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--tenant-primary, #7A1C2E)' }}>
              Predictive Analytics
            </p>
            <h2 className="mt-0.5 text-lg font-bold text-[var(--wp-text)]">Attendance and recruitment forecasts</h2>
            <p className="mt-1 text-xs text-[var(--wp-text-muted)]">
              Historical observations: {forecasts.historyFrom} to {forecasts.historyTo} ({forecasts.timeZone}). Forecasts use completed weeks independently of descriptive date filters.
            </p>
          </div>
          <span className="rounded-lg border border-[var(--wp-border)] px-3 py-1.5 text-xs text-[var(--wp-text-muted)]">
            Horizon: 1 week ahead
          </span>
        </div>

        <div className="grid gap-5 lg:grid-cols-2">
          <ForecastCard forecast={forecasts.attendance} />
          <ForecastCard forecast={forecasts.recruitment} />
        </div>

        <p className="text-xs text-[var(--wp-text-muted)]">
          Attendance uses finalized present / (present + absent + incomplete) normal workday records, with at least 10 records across 3 dates each week. Recruitment counts retained applications across the organization. Weeks without retained application records remain unknown. Neither forecast models seasonality, holidays, future schedules, or staffing changes.
        </p>
      </div>
    </section>
  );
}

export function RecommendationPanel({ forecasts }: { forecasts: ForecastsData }) {
  const { recommendations } = forecasts;
  return (
    <section className="wp-card space-y-5 p-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--tenant-primary, #7A1C2E)' }}>
          Prescriptive Analytics
        </p>
        <h2 className="mt-0.5 text-lg font-bold text-[var(--wp-text)]">Suggested HR responses</h2>
        <p className="mt-1 text-xs text-[var(--wp-text-muted)]">
          Actionable planning guidance triggered only when a forecast passes rolling-origin backtest accuracy and change thresholds. HR reviews context and makes all employment decisions.
        </p>
      </div>

      {recommendations.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--wp-border)] bg-[var(--wp-surface-muted,#F9FAFB)] p-6 text-center">
          <p className="text-sm font-semibold text-[var(--wp-text)]">No verified actionable trend right now</p>
          <p className="mt-1 text-xs text-[var(--wp-text-muted)]">
            No forecast currently meets both the backtest accuracy benchmark and minimum change threshold. Switch to Predictive Analytics to inspect available historical series.
          </p>
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          {recommendations.map(item => {
            const forecast = item.kind === 'attendance' ? forecasts.attendance : forecasts.recruitment;
            const comparison = forecast.status === 'ready' ? forecast.comparison : null;
            const maxBar = comparison ? Math.max(1, comparison.previous, comparison.current, forecast.prediction ?? 0) : 1;
            const categoryLabel = item.kind === 'attendance' ? 'Attendance & Scheduling' : 'Recruitment & Screening';
            const moduleHref = item.kind === 'attendance' ? '/dashboard/attendance' : '/dashboard/hiring/pipeline';
            const moduleLabel = item.kind === 'attendance' ? 'Open Attendance module' : 'Open Recruitment Pipeline';

            return (
              <div key={item.kind + item.action} className="flex flex-col justify-between rounded-2xl border border-[var(--wp-border)] bg-[var(--wp-surface,#FFFFFF)] p-5 space-y-4">
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="rounded-full px-3 py-1 text-xs font-semibold"
                      style={{
                        backgroundColor: 'color-mix(in srgb, var(--tenant-primary, #7A1C2E) 12%, transparent)',
                        color: 'var(--tenant-primary, #7A1C2E)',
                      }}
                    >
                      {categoryLabel}
                    </span>
                    <span className="text-[11px] font-medium text-[var(--wp-text-muted)]">Planning support only</span>
                  </div>

                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-[var(--wp-text-muted)]">Recommended action</p>
                    <p className="mt-1 text-sm font-bold text-[var(--wp-text)]">{item.action}</p>
                  </div>

                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-[var(--wp-text-muted)]">Supporting finding &amp; reason</p>
                    <p className="mt-1 text-xs text-[var(--wp-text-muted)]">{item.evidence}</p>
                  </div>

                  {comparison && (
                    <div className="rounded-xl border border-[var(--wp-border)] bg-[var(--wp-surface-muted,#F9FAFB)] p-3.5 space-y-2">
                      <p className="text-[11px] font-semibold text-[var(--wp-text)]">Observed vs. Forecast Comparison</p>
                      {[
                        { label: 'Prior 4-wk avg', val: comparison.previous, color: '#94A3B8' },
                        { label: 'Recent 4-wk avg', val: comparison.current, color: '#475569' },
                        { label: 'Forecast next wk', val: forecast.prediction ?? comparison.current, color: 'var(--tenant-primary, #7A1C2E)' },
                      ].map(bar => (
                        <div key={bar.label} className="space-y-1 text-xs">
                          <div className="flex justify-between">
                            <span className="text-[var(--wp-text-muted)]">{bar.label}</span>
                            <span className="font-semibold tabular-nums text-[var(--wp-text)]">
                              {bar.val}{item.kind === 'attendance' ? '%' : ''}
                            </span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-white">
                            <div className="h-full rounded-full" style={{ width: `${Math.max(4, Math.round((bar.val / maxBar) * 100))}%`, backgroundColor: bar.color }} />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between border-t border-[var(--wp-border)] pt-3">
                  <span className="text-xs text-[var(--wp-text-muted)]">Related module</span>
                  <TenantLink
                    href={moduleHref}
                    className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-opacity hover:opacity-90"
                    style={{
                      backgroundColor: 'var(--tenant-primary, #7A1C2E)',
                      color: 'var(--tenant-primary-foreground, #FFFFFF)',
                    }}
                  >
                    {moduleLabel}
                  </TenantLink>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <p className="text-xs text-[var(--wp-text-muted)]">
        Use these findings for planning. HR reviews the context and makes all employment decisions; no employee risk scores or automated employment actions are generated.
      </p>
    </section>
  );
}
