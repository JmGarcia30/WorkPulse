import { NextResponse } from 'next/server';
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFImage, type PDFPage } from 'pdf-lib';

export const MAX_CSV_ROWS = 10000;
export const MAX_PDF_ROWS = 1000;

export function csvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replaceAll('"', '""')}"`;
}

export function csvDocument(headers: string[], rows: unknown[][]): string {
  const lines = [headers.map(csvCell).join(',')];
  for (const row of rows) lines.push(row.map(csvCell).join(','));
  return '\uFEFF' + lines.join('\r\n') + '\r\n';
}

export function fileResponse(body: string | Uint8Array, fileName: string, format: 'csv' | 'pdf') {
  const safeName = fileName.replace(/[^A-Za-z0-9._-]/g, '-');
  const contentType = format === 'csv' ? 'text/csv; charset=utf-8' : 'application/pdf';
  const payload = typeof body === 'string' ? body : new Uint8Array(body);
  return new NextResponse(payload, {
    status: 200,
    headers: {
      'Content-Type': contentType,
      'Content-Disposition': `attachment; filename="${safeName}"`,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

type PdfTrend = {
  observed: Array<{ label: string; value: number | null }>;
  forecast: { label: string; value: number | null };
  unit: string;
};
type PdfBar = { label: string; value: number; displayValue?: string };
export type PdfSection = { heading: string; lines: string[]; trend?: PdfTrend; bars?: PdfBar[] };
export type PdfReport = {
  title: string;
  organization: string;
  period: string;
  sections: PdfSection[];
  brandColor?: string | null;
  accentColor?: string | null;
  logo?: { bytes: Uint8Array; contentType: string } | null;
};

function pdfText(value: string): string {
  // Built-in Helvetica cannot render arbitrary Unicode, so sanitize unsupported glyphs.
  return value.replace(/\r?\n+/g, ' ').replace(/[^\x20-\x7E]/g, '?');
}

function parseHexColor(value: string | null | undefined, fallback: ReturnType<typeof rgb>) {
  const hex = value?.match(/^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i);
  if (!hex) return fallback;
  return rgb(parseInt(hex[1], 16) / 255, parseInt(hex[2], 16) / 255, parseInt(hex[3], 16) / 255);
}

export async function pdfDocument(report: PdfReport): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  let embeddedLogo: PDFImage | null = null;
  if (report.logo) {
    try {
      const ct = report.logo.contentType.toLowerCase();
      if (ct.includes('png')) embeddedLogo = await doc.embedPng(report.logo.bytes);
      else if (ct.includes('jpeg') || ct.includes('jpg')) embeddedLogo = await doc.embedJpg(report.logo.bytes);
    } catch {
      embeddedLogo = null;
    }
  }

  const width = 595.28;
  const height = 841.89;
  const left = 46;
  const right = 46;
  const usableWidth = width - left - right;
  const headerColor = parseHexColor(report.brandColor, rgb(0.48, 0.11, 0.18));
  const accentColor = parseHexColor(report.accentColor, rgb(0.78, 0.65, 0.35));
  let page: PDFPage;
  let y = height - 44;
  let pageNumber = 0;

  function newPage() {
    page = doc.addPage([width, height]);
    pageNumber += 1;
    y = height - 44;
    let textX = left;
    if (pageNumber === 1 && embeddedLogo) {
      const dims = embeddedLogo.scaleToFit(24, 24);
      page.drawImage(embeddedLogo, { x: left, y: y - 7, width: dims.width, height: dims.height });
      textX = left + dims.width + 8;
    }
    page.drawText('WORKPULSE  /  HR REPORT', { x: textX, y, size: 9, font: bold, color: headerColor });
    page.drawLine({ start: { x: left, y: y - 13 }, end: { x: width - right, y: y - 13 }, thickness: 1, color: headerColor });
    page.drawText('Page ' + pageNumber, { x: width - right - 50, y: 28, size: 9, font: regular, color: rgb(0.4, 0.45, 0.52) });
    y -= 36;
  }

  function wrap(line: string, font: PDFFont, size: number) {
    const words = pdfText(line).split(/\s+/).filter(Boolean);
    if (!words.length) return [''];
    const lines: string[] = [];
    let current = words[0];
    for (const word of words.slice(1)) {
      const next = current + ' ' + word;
      if (font.widthOfTextAtSize(next, size) <= usableWidth) current = next;
      else { lines.push(current); current = word; }
    }
    lines.push(current);
    return lines;
  }

  function write(line: string, opts: { bold?: boolean; size?: number; color?: ReturnType<typeof rgb>; gap?: number } = {}) {
    const size = opts.size ?? 10;
    const font = opts.bold ? bold : regular;
    const lineHeight = size + 4;
    for (const row of wrap(line, font, size)) {
      if (y < 54) newPage();
      page.drawText(row, { x: left, y, size, font, color: opts.color ?? rgb(0.11, 0.14, 0.19) });
      y -= lineHeight;
    }
    y -= opts.gap ?? 2;
  }

  function drawBars(bars: PdfBar[]) {
    if (!bars.length) return;
    const maxVal = Math.max(1, ...bars.map(b => b.value));
    const labelW = 140;
    const valW = 55;
    const barMaxW = usableWidth - labelW - valW - 12;
    for (let i = 0; i < bars.length; i++) {
      if (y < 64) newPage();
      const bar = bars[i];
      const barColor = i % 2 === 0 ? headerColor : accentColor;
      const barW = Math.max(2, (bar.value / maxVal) * barMaxW);
      page.drawText(pdfText(bar.label).slice(0, 26), { x: left, y, size: 8.5, font: regular, color: rgb(0.18, 0.22, 0.28) });
      page.drawRectangle({ x: left + labelW, y: y - 1, width: barMaxW, height: 8, color: rgb(0.94, 0.95, 0.96) });
      page.drawRectangle({ x: left + labelW, y: y - 1, width: barW, height: 8, color: barColor });
      page.drawText(pdfText(bar.displayValue ?? String(bar.value)), {
        x: left + labelW + barMaxW + 8,
        y,
        size: 8.5,
        font: bold,
        color: rgb(0.18, 0.22, 0.28),
      });
      y -= 15;
    }
    y -= 6;
  }

  function drawTrend(trend: PdfTrend) {
    const points = [...trend.observed, trend.forecast];
    const values = points.flatMap(point => point.value === null ? [] : [point.value]);
    if (!values.length) return;
    const maximum = trend.unit === '%' ? 100 : Math.max(1, ...values);
    const top = y - 18;
    const bottom = top - 92;
    const historyColor = rgb(0.39, 0.45, 0.55); // neutral gray for historical observations
    const forecastColor = headerColor; // organization primary color for forecast
    const x = (index: number) => left + 37 + index * (usableWidth - 51) / Math.max(1, points.length - 1);
    const vertical = (value: number) => bottom + value / maximum * 92;
    page.drawText('Observed weeks (solid)', { x: left + 37, y, size: 8, font: bold, color: historyColor });
    page.drawText('Forecast week (dashed)', { x: width - right - 102, y, size: 8, font: bold, color: forecastColor });
    for (const mark of [0, maximum / 2, maximum]) {
      const level = vertical(mark);
      page.drawLine({ start: { x: x(0), y: level }, end: { x: width - right, y: level }, color: rgb(0.83, 0.85, 0.88), thickness: 0.5 });
      const label = Number.isInteger(mark) ? String(mark) : mark.toFixed(1);
      page.drawText(label + trend.unit, { x: left, y: level - 2, size: 8, font: regular });
    }
    let lastObsIdx: number | null = null;
    trend.observed.forEach((point, index) => {
      if (point.value === null) return;
      const previous = trend.observed[index - 1]?.value;
      const position = { x: x(index), y: vertical(point.value) };
      if (previous !== null && previous !== undefined) {
        page.drawLine({
          start: { x: x(index - 1), y: vertical(previous) }, end: position, thickness: 1.25, color: historyColor,
        });
      }
      page.drawCircle({ ...position, size: 2, color: historyColor });
      lastObsIdx = index;
    });
    if (trend.forecast.value !== null) {
      const fPos = { x: x(points.length - 1), y: vertical(trend.forecast.value) };
      if (lastObsIdx !== null && trend.observed[lastObsIdx].value !== null) {
        page.drawLine({
          start: { x: x(lastObsIdx), y: vertical(trend.observed[lastObsIdx].value!) },
          end: fPos,
          thickness: 1.4,
          color: forecastColor,
          dashArray: [4, 3],
        });
      }
      page.drawRectangle({ x: fPos.x - 3, y: fPos.y - 3, width: 6, height: 6, color: forecastColor });
    }
    page.drawText(pdfText(trend.observed[0]?.label ?? ''), { x: x(0), y: bottom - 12, size: 8, font: regular });
    page.drawText(pdfText(trend.forecast.label), { x: width - right - 50, y: bottom - 12, size: 8, font: bold, color: forecastColor });
    y = bottom - 24;
  }

  newPage();
  write(report.title, { bold: true, size: 18, gap: 9, color: rgb(0.09, 0.12, 0.16) });
  write('Organization: ' + report.organization, { size: 10 });
  write('Period: ' + report.period, { size: 10 });
  write('Generated: ' + new Date().toISOString(), { size: 9, gap: 16, color: rgb(0.4, 0.45, 0.52) });
  for (const section of report.sections) {
    const remainingLines = section.lines.reduce((count, line) => count + wrap(line, regular, 9).length, 0);
    const barsHeight = section.bars ? section.bars.length * 15 + 10 : 0;
    const minimum = section.trend ? 248 : Math.min(260, 96 + barsHeight + remainingLines * 14);
    if (y < minimum) newPage();
    write(section.heading, { bold: true, size: 12, gap: 7, color: headerColor });
    if (section.trend) drawTrend(section.trend);
    if (section.bars) drawBars(section.bars);
    for (const line of section.lines) write(line, { size: 9, gap: 2 });
    y -= 10;
  }
  return doc.save({ useObjectStreams: false });
}
