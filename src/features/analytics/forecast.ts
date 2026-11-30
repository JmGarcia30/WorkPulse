/** Pure aggregate forecasting. No employee identifiers or employment decisions. */
export type WeeklyObservation = { from: string; value: number | null; records: number };
export type Forecast = ReturnType<typeof forecastWeekly>;
const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
const round = (value: number) => Math.round(value * 100) / 100;
export function shiftDate(date: string, days: number) {
  return new Date(new Date(date + 'T00:00:00Z').getTime() + days * 86400000).toISOString().slice(0, 10);
}
export function forecastWeekly(history: WeeklyObservation[], kind: 'attendance' | 'recruitment', nextFrom: string) {
  const unit = kind === 'attendance' ? 'percentage points' : 'applications';
  const base = { kind, unit, history, nextFrom, nextTo: shiftDate(nextFrom, 6),
    methodology: 'Four-week simple moving average. Each week has equal weight. One-week horizon; no seasonal or causal assumptions.',
    evaluationMethod: 'Four rolling-origin, one-week-ahead backtests; each prediction uses only the preceding four weeks. Baseline predicts the last observed week. Evaluation uses current retained record snapshots; original historical versions and ingestion times are not reconstructed.' };
  const recent = history.slice(-12);
  const unavailable = (message: string) => ({ ...base, status: 'insufficient' as const, message,
    prediction: null, comparison: null, evaluation: null });
  if (recent.length < 12 || recent.some((week, i) => week.from !== shiftDate(nextFrom, (i - 12) * 7) ||
    week.value === null || !Number.isFinite(week.value) || week.value < 0 ||
    (kind === 'attendance' && (week.value > 100 || week.records < 10))))
    return unavailable(kind === 'attendance'
      ? 'Insufficient historical data: need 12 consecutive complete weeks, each with at least 10 finalized eligible records across at least 3 dates. Missing weeks are not treated as zero.'
      : 'Insufficient historical data: need 12 consecutive complete weeks after initial recruitment activity. The first activity week and weeks without retained application records are unknown, not zero.');
  if (kind === 'recruitment' && (recent.reduce((sum, week) => sum + week.records, 0) < 12 || recent.filter(week => week.records > 0).length < 6))
    return unavailable('Insufficient recruitment history: need at least 12 applications across at least 6 of the last 12 complete weeks.');
  const values = recent.map(week => week.value!);
  const errors: number[] = [], baselineErrors: number[] = [];
  const folds = values.slice(-4).map((actual, offset) => {
    const index = values.length - 4 + offset;
    const predicted = mean(values.slice(index - 4, index));
    errors.push(actual - predicted);
    baselineErrors.push(actual - values[index - 1]);
    return { from: recent[index].from, actual: round(actual), predicted: round(predicted), baseline: round(values[index - 1]) };
  });
  const mae = mean(errors.map(Math.abs)), baselineMae = mean(baselineErrors.map(Math.abs));
  const previous = mean(values.slice(-8, -4)), current = mean(values.slice(-4));
  return { ...base, status: 'ready' as const, message: null, prediction: round(current),
    comparison: { previous: round(previous), current: round(current), change: round(current - previous),
      previousFrom: recent[4].from, previousTo: shiftDate(recent[7].from, 6),
      currentFrom: recent[8].from, currentTo: shiftDate(recent[11].from, 6) },
    evaluation: { mae: round(mae), rmse: round(Math.sqrt(mean(errors.map(error => error * error)))),
      baselineMae: round(baselineMae), competitive: mae <= baselineMae, folds } };
}
export function recommend(forecasts: Forecast[]) {
  return forecasts.flatMap(forecast => {
    if (forecast.status !== 'ready' || !forecast.evaluation.competitive) return [];
    const { change, previous } = forecast.comparison;
    const threshold = forecast.kind === 'attendance' ? 3 : Math.max(2, previous * 0.2);
    // Forecast and observed direction must agree and exceed observed backtest error.
    const projectedChange = forecast.prediction - previous;
    if (Math.abs(change) < threshold || Math.abs(projectedChange) <= forecast.evaluation.mae || change * projectedChange <= 0) return [];
    if (forecast.kind === 'attendance' && change > 0) return [];
    const action = forecast.kind === 'attendance'
      ? 'Review team schedule coverage and attendance-record completeness with HR; discuss workload and scheduling support before adjusting coverage.'
      : change > 0 ? 'Reserve recruiter screening time and review interview capacity for the forecast week.'
        : 'Review job-posting visibility, application-channel activity and open requisitions before changing recruitment outreach.';
    return [{ kind: forecast.kind, action,
      evidence: `Recent four-week average changed by ${change} ${forecast.unit}; forecast for ${forecast.nextFrom} to ${forecast.nextTo}: ${forecast.prediction}. Backtest MAE ${forecast.evaluation.mae}, baseline MAE ${forecast.evaluation.baselineMae}. Threshold: ${round(threshold)} ${forecast.unit} and change greater than MAE.` }];
  });
}
