'use client';

import { useState } from 'react';
import { formatStatusLabel } from '@/lib/ui/format-status';
import type { Forecast } from './forecast';

const PALETTE = [
  'var(--tenant-primary, #7A1C2E)',
  'var(--tenant-accent, #C7A759)',
  'color-mix(in srgb, var(--tenant-primary, #7A1C2E) 68%, white)',
  'color-mix(in srgb, var(--tenant-accent, #C7A759) 68%, white)',
  'color-mix(in srgb, var(--tenant-primary, #7A1C2E) 45%, #334155)',
  'color-mix(in srgb, var(--tenant-primary, #7A1C2E) 35%, white)',
];

function ChartEmpty({ title, message }: { title: string; message: string }) {
  return (
    <div className="flex min-h-[210px] flex-col items-center justify-center rounded-xl border border-dashed border-[var(--wp-border)] bg-[var(--wp-surface-muted,#F9FAFB)] p-6 text-center">
      <p className="text-sm font-semibold text-[var(--wp-text)]">{title}</p>
      <p className="mt-1 max-w-md text-xs text-[var(--wp-text-muted)]">{message}</p>
    </div>
  );
}

export function AttendanceTrendChart({
  data,
}: {
  data: Array<{ date: string; present: number; absent: number; incomplete: number; late: number; rate: number | null }>;
}) {
  const [hovered, setHovered] = useState<number | null>(null);
  const points = data.filter(d => d.rate !== null);
  if (points.length === 0) {
    return (
      <ChartEmpty
        title="No finalized attendance trend in this range"
        message="Finalized normal workday records (present, absent, or incomplete) will appear here once recorded."
      />
    );
  }

  const w = 520;
  const h = 210;
  const padL = 40;
  const padR = 16;
  const padT = 16;
  const padB = 30;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;
  const xAt = (i: number) => padL + (points.length === 1 ? plotW / 2 : (i / (points.length - 1)) * plotW);
  const yAt = (val: number) => padT + plotH - (Math.max(0, Math.min(100, val)) / 100) * plotH;

  const linePath = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yAt(p.rate!).toFixed(1)}`).join(' ');
  const areaPath = points.length > 1
    ? `${linePath} L ${xAt(points.length - 1).toFixed(1)} ${(padT + plotH).toFixed(1)} L ${xAt(0).toFixed(1)} ${(padT + plotH).toFixed(1)} Z`
    : '';
  const active = hovered !== null ? points[hovered] : null;

  return (
    <div className="space-y-3">
      <div className="relative">
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full overflow-visible" role="img" aria-label="Attendance rate trend line chart">
          {[0, 50, 100].map(mark => {
            const y = yAt(mark);
            return (
              <g key={mark}>
                <line x1={padL} y1={y} x2={w - padR} y2={y} stroke="var(--wp-border, #E5E7EB)" strokeWidth="1" />
                <text x={padL - 8} y={y + 3} textAnchor="end" fontSize="10" fill="var(--wp-text-muted, #6B7280)">{mark}%</text>
              </g>
            );
          })}
          {areaPath && <path d={areaPath} fill="var(--tenant-primary, #7A1C2E)" fillOpacity="0.1" />}
          {points.length > 1 && (
            <path d={linePath} fill="none" stroke="var(--tenant-primary, #7A1C2E)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          )}
          {points.map((p, i) => {
            const cx = xAt(i);
            const cy = yAt(p.rate!);
            const isHovered = hovered === i;
            return (
              <g key={p.date}>
                {isHovered && <line x1={cx} y1={padT} x2={cx} y2={padT + plotH} stroke="var(--tenant-primary, #7A1C2E)" strokeOpacity="0.3" strokeDasharray="3 3" />}
                <circle
                  cx={cx}
                  cy={cy}
                  r={isHovered ? 5.5 : 3.5}
                  fill={isHovered ? 'var(--tenant-primary, #7A1C2E)' : '#FFFFFF'}
                  stroke="var(--tenant-primary, #7A1C2E)"
                  strokeWidth="2"
                />
                <circle
                  cx={cx}
                  cy={cy}
                  r={12}
                  fill="transparent"
                  className="cursor-pointer"
                  onMouseEnter={() => setHovered(i)}
                  onMouseLeave={() => setHovered(null)}
                />
              </g>
            );
          })}
          <text x={padL} y={h - 6} fontSize="10" fill="var(--wp-text-muted, #6B7280)">{points[0].date}</text>
          {points.length > 1 && (
            <text x={w - padR} y={h - 6} textAnchor="end" fontSize="10" fill="var(--wp-text-muted, #6B7280)">{points[points.length - 1].date}</text>
          )}
        </svg>
        {active && hovered !== null && (
          <div className="pointer-events-none absolute right-2 top-2 rounded-lg border border-[var(--wp-border)] bg-[var(--wp-surface,#FFFFFF)] px-3 py-2 text-xs shadow-md">
            <p className="font-semibold text-[var(--wp-text)]">{active.date}</p>
            <p className="font-medium" style={{ color: 'var(--tenant-primary, #7A1C2E)' }}>Rate: {active.rate?.toFixed(1)}%</p>
            <p className="text-[var(--wp-text-muted)]">Present {active.present} · Absent {active.absent} · Incomplete {active.incomplete} · Late {active.late}</p>
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--wp-text-muted)]">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: 'var(--tenant-primary, #7A1C2E)' }} />
          Finalized attendance rate (%)
        </span>
        <span>{points.length} workday{points.length === 1 ? '' : 's'} with finalized records</span>
      </div>
    </div>
  );
}

export function DepartmentDonutChart({ data }: { data: Array<{ name: string; count: number }> }) {
  const [hovered, setHovered] = useState<number | null>(null);
  const total = data.reduce((sum, d) => sum + d.count, 0);
  if (total === 0) {
    return (
      <ChartEmpty
        title="No active employees in this cohort"
        message="Department distribution appears once active employees have current employment records."
      />
    );
  }

  const slices = data.slice(0, 5);
  if (data.length > 5) {
    slices.push({ name: 'Other departments', count: data.slice(5).reduce((sum, d) => sum + d.count, 0) });
  }

  const size = 180;
  const cx = size / 2;
  const cy = size / 2;
  const r = 64;
  const strokeW = 24;
  const circ = 2 * Math.PI * r;
  const segments = slices.reduce<Array<{ name: string; count: number; dash: number; offset: number }>>((acc, slice) => {
    const prev = acc[acc.length - 1];
    const currentOffset = prev ? prev.offset + prev.dash : 0;
    const dash = (slice.count / total) * circ;
    acc.push({ ...slice, dash, offset: currentOffset });
    return acc;
  }, []);

  return (
    <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-center">
      <div className="relative shrink-0">
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label="Employee department distribution donut chart">
          {segments.map((slice, idx) => {
            const isHovered = hovered === idx;
            return (
              <circle
                key={slice.name}
                cx={cx}
                cy={cy}
                r={r}
                fill="none"
                stroke={PALETTE[idx % PALETTE.length]}
                strokeWidth={isHovered ? strokeW + 4 : strokeW}
                strokeDasharray={`${Math.max(0, slice.dash - 1.5)} ${circ}`}
                strokeDashoffset={-slice.offset}
                transform={`rotate(-90 ${cx} ${cy})`}
                className="cursor-pointer transition-all duration-150"
                onMouseEnter={() => setHovered(idx)}
                onMouseLeave={() => setHovered(null)}
              />
            );
          })}
          <text x={cx} y={cy - 4} textAnchor="middle" fontSize="22" fontWeight="700" fill="var(--wp-text, #111827)">
            {hovered !== null ? slices[hovered].count : total}
          </text>
          <text x={cx} y={cy + 14} textAnchor="middle" fontSize="10" fill="var(--wp-text-muted, #6B7280)">
            {hovered !== null ? `${Math.round((slices[hovered].count / total) * 100)}%` : 'Active'}
          </text>
        </svg>
      </div>
      <ul className="w-full space-y-2 text-xs">
        {slices.map((slice, idx) => {
          const pct = Math.round((slice.count / total) * 100);
          return (
            <li
              key={slice.name}
              onMouseEnter={() => setHovered(idx)}
              onMouseLeave={() => setHovered(null)}
              className={`flex items-center justify-between rounded-lg px-2.5 py-1.5 transition-colors ${hovered === idx ? 'bg-[var(--wp-surface-muted,#F3F4F6)]' : ''}`}
            >
              <span className="flex items-center gap-2 truncate pr-2 font-medium text-[var(--wp-text)]">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: PALETTE[idx % PALETTE.length] }} />
                <span className="truncate">{slice.name}</span>
              </span>
              <span className="shrink-0 tabular-nums text-[var(--wp-text-muted)]">{slice.count} ({pct}%)</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function RecruitmentPipelineChart({ stages, total }: { stages: Array<{ status: string; count: number }>; total: number }) {
  if (total === 0 || stages.length === 0) {
    return (
      <ChartEmpty
        title="No applications recorded in this range"
        message="Recruitment pipeline stage counts will appear here when applications are submitted within the selected period."
      />
    );
  }
  const max = Math.max(1, ...stages.map(s => s.count));
  return (
    <div className="space-y-3">
      {stages.map((stage, idx) => {
        const pct = Math.round((stage.count / total) * 100);
        const widthPct = Math.max(4, Math.round((stage.count / max) * 100));
        return (
          <div key={stage.status} className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-[var(--wp-text)]">{formatStatusLabel(stage.status)}</span>
              <span className="tabular-nums text-[var(--wp-text-muted)]">{stage.count} ({pct}%)</span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--wp-surface-muted,#F3F4F6)]">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{ width: `${widthPct}%`, backgroundColor: PALETTE[idx % PALETTE.length] }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function PayrollBarChart({
  periods,
}: {
  periods: Array<{
    id: string;
    name: string;
    payDate: string;
    totals: Array<{ currency: string; gross: string; deductions: string; net: string }>;
  }>;
}) {
  const [hovered, setHovered] = useState<number | null>(null);
  const chronological = [...periods].reverse().filter(p => p.totals.length > 0);
  if (chronological.length === 0) {
    return (
      <ChartEmpty
        title="No finalized payroll totals in this range"
        message="Finalized payroll period bars (gross, net, and deductions) appear once payroll periods are finalized."
      />
    );
  }
  const primaryCurrency = chronological[0].totals[0].currency;
  const rows = chronological.map(p => {
    const t = p.totals.find(item => item.currency === primaryCurrency) ?? p.totals[0];
    return {
      name: p.name,
      payDate: p.payDate,
      currency: t.currency,
      gross: Number(t.gross),
      net: Number(t.net),
      deductions: Number(t.deductions),
    };
  });
  const maxVal = Math.max(1, ...rows.map(r => r.gross));

  return (
    <div className="space-y-3">
      <div className="relative flex h-[195px] items-end gap-3 border-b border-[var(--wp-border)] px-2 pb-2 pt-8">
        {rows.map((row, idx) => {
          const grossH = Math.max(4, Math.round((row.gross / maxVal) * 145));
          const netH = Math.max(4, Math.round((row.net / maxVal) * 145));
          return (
            <div
              key={row.name + row.payDate}
              className="group relative flex flex-1 flex-col items-center justify-end gap-1.5"
              onMouseEnter={() => setHovered(idx)}
              onMouseLeave={() => setHovered(null)}
            >
              <div className="flex w-full max-w-[56px] items-end justify-center gap-1">
                <div
                  className="w-1/2 rounded-t transition-opacity group-hover:opacity-90"
                  style={{ height: `${grossH}px`, backgroundColor: 'var(--tenant-primary, #7A1C2E)' }}
                  title={`Gross: ${row.currency} ${row.gross.toLocaleString()}`}
                />
                <div
                  className="w-1/2 rounded-t transition-opacity group-hover:opacity-90"
                  style={{ height: `${netH}px`, backgroundColor: 'var(--tenant-accent, #C7A759)' }}
                  title={`Net: ${row.currency} ${row.net.toLocaleString()}`}
                />
              </div>
              <span className="max-w-full truncate text-[10px] text-[var(--wp-text-muted)]">{row.payDate}</span>
            </div>
          );
        })}
        {hovered !== null && rows[hovered] && (
          <div className="pointer-events-none absolute right-2 top-0 rounded-lg border border-[var(--wp-border)] bg-[var(--wp-surface,#FFFFFF)] px-3 py-2 text-xs shadow-md">
            <p className="font-semibold text-[var(--wp-text)]">{rows[hovered].name} ({rows[hovered].payDate})</p>
            <p style={{ color: 'var(--tenant-primary, #7A1C2E)' }}>Gross: {rows[hovered].currency} {rows[hovered].gross.toLocaleString()}</p>
            <p style={{ color: 'var(--tenant-accent, #C7A759)' }}>Net: {rows[hovered].currency} {rows[hovered].net.toLocaleString()}</p>
            <p className="text-[var(--wp-text-muted)]">Deductions: {rows[hovered].currency} {rows[hovered].deductions.toLocaleString()}</p>
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--wp-text-muted)]">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: 'var(--tenant-primary, #7A1C2E)' }} />
          Gross ({primaryCurrency})
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: 'var(--tenant-accent, #C7A759)' }} />
          Net ({primaryCurrency})
        </span>
      </div>
    </div>
  );
}

export function ForecastTrendChart({ forecast }: { forecast: Forecast }) {
  const [hovered, setHovered] = useState<number | null>(null);
  const unit = forecast.kind === 'attendance' ? '%' : '';
  const allPoints = [
    ...forecast.history.map(w => ({ label: w.from, value: w.value, kind: 'observed' as const })),
    { label: forecast.nextFrom, value: forecast.prediction, kind: 'forecast' as const },
  ];
  const numericValues = allPoints.flatMap(p => (p.value === null ? [] : [p.value]));
  if (numericValues.length === 0) {
    return (
      <ChartEmpty
        title="No complete historical weeks yet"
        message={forecast.message ?? 'Insufficient historical observations to plot a forecast curve.'}
      />
    );
  }

  const mae = forecast.status === 'ready' ? forecast.evaluation.mae : null;
  const rawMax = Math.max(...numericValues, ...(mae !== null && forecast.prediction !== null ? [forecast.prediction + mae] : [0]));
  const maxVal = forecast.kind === 'attendance' ? 100 : Math.max(1, Math.ceil(rawMax * 1.15));

  const w = 520;
  const h = 215;
  const padL = 42;
  const padR = 20;
  const padT = 18;
  const padB = 32;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;
  const xAt = (i: number) => padL + (i / Math.max(1, allPoints.length - 1)) * plotW;
  const yAt = (val: number) => padT + plotH - (Math.max(0, val) / maxVal) * plotH;

  const observedSegs: string[] = [];
  let inSeg = false;
  let lastObservedIndex: number | null = null;
  forecast.history.forEach((pt, i) => {
    if (pt.value === null) {
      inSeg = false;
      return;
    }
    observedSegs.push(`${inSeg ? 'L' : 'M'} ${xAt(i).toFixed(1)} ${yAt(pt.value).toFixed(1)}`);
    inSeg = true;
    lastObservedIndex = i;
  });

  const forecastIdx = allPoints.length - 1;
  const forecastRegionX = xAt(Math.max(0, forecastIdx - 1));
  const forecastRegionW = w - padR - forecastRegionX + 8;
  const active = hovered !== null ? allPoints[hovered] : null;

  return (
    <div className="space-y-3">
      <div className="relative">
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full overflow-visible" role="img" aria-label={`${forecast.kind} forecast chart`}>
          <rect
            x={forecastRegionX}
            y={padT}
            width={Math.max(28, forecastRegionW)}
            height={plotH}
            rx="4"
            fill="var(--tenant-primary, #7A1C2E)"
            fillOpacity="0.06"
          />
          <text x={w - padR} y={padT + 12} textAnchor="end" fontSize="9" fontWeight="600" fill="var(--tenant-primary, #7A1C2E)">
            Forecast region
          </text>
          {[0, maxVal / 2, maxVal].map(mark => {
            const y = yAt(mark);
            const label = Number.isInteger(mark) ? String(mark) : mark.toFixed(1);
            return (
              <g key={mark}>
                <line x1={padL} y1={y} x2={w - padR} y2={y} stroke="var(--wp-border, #E5E7EB)" strokeWidth="1" />
                <text x={padL - 8} y={y + 3} textAnchor="end" fontSize="10" fill="var(--wp-text-muted, #6B7280)">{label}{unit}</text>
              </g>
            );
          })}
          {mae !== null && forecast.prediction !== null && lastObservedIndex !== null && (
            <polygon
              points={[
                `${xAt(lastObservedIndex).toFixed(1)},${yAt(forecast.history[lastObservedIndex].value!).toFixed(1)}`,
                `${xAt(forecastIdx).toFixed(1)},${yAt(Math.min(maxVal, forecast.prediction + mae)).toFixed(1)}`,
                `${xAt(forecastIdx).toFixed(1)},${yAt(Math.max(0, forecast.prediction - mae)).toFixed(1)}`,
              ].join(' ')}
              fill="var(--tenant-primary, #7A1C2E)"
              fillOpacity="0.16"
            />
          )}
          {observedSegs.length > 0 && (
            <path d={observedSegs.join(' ')} fill="none" stroke="#64748B" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          )}
          {forecast.prediction !== null && lastObservedIndex !== null && (
            <line
              x1={xAt(lastObservedIndex)}
              y1={yAt(forecast.history[lastObservedIndex].value!)}
              x2={xAt(forecastIdx)}
              y2={yAt(forecast.prediction)}
              stroke="var(--tenant-primary, #7A1C2E)"
              strokeWidth="2.4"
              strokeDasharray="6 4"
            />
          )}
          {allPoints.map((pt, i) => {
            if (pt.value === null) return null;
            const cx = xAt(i);
            const cy = yAt(pt.value);
            const isForecast = pt.kind === 'forecast';
            return (
              <g key={pt.label + pt.kind}>
                <circle
                  cx={cx}
                  cy={cy}
                  r={hovered === i ? 5.5 : isForecast ? 4.5 : 3}
                  fill={isForecast ? 'var(--tenant-primary, #7A1C2E)' : '#64748B'}
                  stroke="#FFFFFF"
                  strokeWidth="1.5"
                />
                <circle
                  cx={cx}
                  cy={cy}
                  r={11}
                  fill="transparent"
                  className="cursor-pointer"
                  onMouseEnter={() => setHovered(i)}
                  onMouseLeave={() => setHovered(null)}
                />
              </g>
            );
          })}
          <text x={padL} y={h - 6} fontSize="10" fill="var(--wp-text-muted, #6B7280)">{allPoints[0].label}</text>
          <text x={w - padR} y={h - 6} textAnchor="end" fontSize="10" fontWeight="600" fill="var(--tenant-primary, #7A1C2E)">{forecast.nextFrom}</text>
        </svg>
        {active && active.value !== null && (
          <div className="pointer-events-none absolute left-12 top-2 rounded-lg border border-[var(--wp-border)] bg-[var(--wp-surface,#FFFFFF)] px-3 py-1.5 text-xs shadow-md">
            <p className="font-semibold text-[var(--wp-text)]">
              {active.kind === 'forecast' ? `Forecast week (${active.label})` : `Week of ${active.label}`}
            </p>
            <p style={{ color: active.kind === 'forecast' ? 'var(--tenant-primary, #7A1C2E)' : '#475569' }}>
              {forecast.kind === 'attendance' ? `Attendance rate: ${active.value.toFixed(1)}%` : `Applications: ${active.value}`}
            </p>
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--wp-text-muted)]">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-0.5 w-4 bg-[#64748B]" />
          Historical observed
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-0.5 w-4 border-t-2 border-dashed" style={{ borderColor: 'var(--tenant-primary, #7A1C2E)' }} />
          Predicted next week
        </span>
        {mae !== null && (
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: 'color-mix(in srgb, var(--tenant-primary, #7A1C2E) 25%, transparent)' }} />
            ± Backtest MAE ({mae}) — not a calibrated CI
          </span>
        )}
      </div>
    </div>
  );
}
