import { TenantLink } from '@/components/ui/TenantLink';
import type { readForecasts } from './forecast-read-model';
import type { Forecast } from './forecast';

function ForecastCard({ title, forecast }: { title: string; forecast: Forecast }) {
  const value = (number: number) => forecast.kind === 'attendance' ? `${number.toFixed(1)}%` : `${number.toFixed(1)} applications`;
  return <article className="min-w-0 space-y-4 rounded-xl border border-[var(--tenant-border)] p-4">
    <h3 className="font-bold">{title}</h3>
    <p className="text-sm">Forecast period: {forecast.nextFrom} to {forecast.nextTo} (Monday–Sunday).</p>
    {forecast.status === 'insufficient' ? <p role="status" className="text-sm text-[var(--wp-text-muted)]">{forecast.message}</p> : <>
      <p className="text-2xl font-bold tabular-nums">{value(forecast.prediction)}<span className="block text-xs font-normal text-[var(--wp-text-muted)]">Estimated weekly {forecast.kind === 'attendance' ? 'attendance rate' : 'application volume'}</span></p>
      <p className="text-sm">Previous four weeks ({forecast.comparison.previousFrom} to {forecast.comparison.previousTo}): {value(forecast.comparison.previous)}. Latest four ({forecast.comparison.currentFrom} to {forecast.comparison.currentTo}): {value(forecast.comparison.current)}. Change: {forecast.comparison.change > 0 ? '+' : ''}{forecast.comparison.change} {forecast.unit}.</p>
      <p className="text-sm">Backtest mean absolute error (MAE): {forecast.evaluation.mae} {forecast.unit}; root mean squared error (RMSE): {forecast.evaluation.rmse}. Last-week baseline MAE: {forecast.evaluation.baselineMae}. {forecast.evaluation.competitive ? 'Model matches or improves on the baseline in these backtests.' : 'Baseline was more accurate; treat this forecast cautiously. No action recommendation is generated from it.'}</p>
      <details className="text-sm"><summary className="cursor-pointer font-semibold">Backtest results</summary><p className="my-2">{forecast.evaluationMethod}</p><div className="wp-table-wrap"><table className="wp-table"><caption className="sr-only">{title} one-week backtests</caption><thead><tr><th>Week starting</th><th>Actual</th><th>Forecast</th><th>Baseline</th></tr></thead><tbody>{forecast.evaluation.folds.map(fold => <tr key={fold.from}><td>{fold.from}</td><td>{value(fold.actual)}</td><td>{value(fold.predicted)}</td><td>{value(fold.baseline)}</td></tr>)}</tbody></table></div></details>
    </>}
    <details className="text-sm"><summary className="cursor-pointer font-semibold">Method and available history</summary><p className="my-2">{forecast.methodology} Minimum: 12 consecutive eligible weeks; 4 backtests. Estimates are not guarantees. No calibrated confidence interval is available.</p><div className="wp-table-wrap"><table className="wp-table"><caption className="sr-only">{title} weekly history</caption><thead><tr><th>Week starting</th><th>Observed</th><th>Records</th></tr></thead><tbody>{forecast.history.map(week => <tr key={week.from}><td>{week.from}</td><td>{week.value === null ? 'Insufficient / unobserved' : value(week.value)}</td><td>{week.records}</td></tr>)}</tbody></table></div></details>
  </article>;
}
export function ForecastPanel({ data }: { data: Awaited<ReturnType<typeof readForecasts>> }) {
  return <section className="wp-card space-y-5 p-5" aria-label="Predictive analytics">
    <header><h2 className="text-lg font-bold">Attendance and recruitment forecasts</h2><p className="mt-1 text-xs leading-relaxed text-[var(--wp-text-muted)]">Historical observations: {data.historyFrom} to {data.historyTo}; timezone: {data.timeZone}. Generated {data.generatedAt}. Forecasts use the latest completed weeks independently of the descriptive date filter. The forecast week starts this Monday; any current-week observations are excluded.</p></header>
    <div className="grid min-w-0 grid-cols-1 gap-4 xl:grid-cols-2"><ForecastCard title="Attendance forecast" forecast={data.attendance} /><ForecastCard title="Recruitment application-volume forecast" forecast={data.recruitment} /></div>
    <p className="text-xs text-[var(--wp-text-muted)]">Attendance uses finalized present / (present + absent + incomplete) normal workday records, with at least 10 records across 3 dates each week. Leave, rest days, open and missing records are excluded. Employee type uses the current employment cohort. Recruitment counts all retained applications, including archived applications, across this organization regardless of employee type. Weeks without retained application records remain unknown and prevent forecasting because recording completeness cannot be verified. Deleted or imported history can distort results. Neither forecast models seasonality, holidays, future schedules, job openings or staffing changes.</p>
  </section>;
}

export function RecommendationPanel({ data }: { data: Awaited<ReturnType<typeof readForecasts>> }) {
  return <section className="wp-card space-y-4 p-5" aria-labelledby="recommended-actions">
    <h2 id="recommended-actions" className="text-lg font-bold">Suggested HR responses</h2>
    {data.recommendations.length ? <ul className="divide-y divide-[var(--tenant-border)]">
      {data.recommendations.map(item => <li key={item.kind} className="space-y-2 py-3">
        <h3 className="font-semibold">{item.action}</h3>
        <p className="text-sm">{item.evidence}</p>
        <TenantLink className="text-sm font-semibold underline" href={item.kind === 'attendance' ? '/dashboard/attendance' : '/dashboard/hiring/applicants'}>
          {item.kind === 'attendance' ? 'Review attendance' : 'Review recruitment pipeline'}
        </TenantLink>
      </li>)}
    </ul> : <p role="status" className="text-sm">No supported recommendation for the current history. A recommendation needs sufficient observations, a meaningful change, and a forecast that performs at least as well as the recent baseline.</p>}
    <p className="text-xs">Use these findings for planning. HR reviews the context and makes all employment decisions.</p>
  </section>;
}