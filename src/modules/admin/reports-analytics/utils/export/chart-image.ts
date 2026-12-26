import type { ChartSpec, ReportResult } from '../../types';
import { formatValue, shortAxis } from '../format';
import { describeParams } from './document';

const palette = [
  '#2563eb',
  '#16a34a',
  '#d97706',
  '#9333ea',
  '#dc2626',
  '#0891b2',
  '#64748b',
  '#db2777',
];
const W = 1200;
const H = 720;
const L = 90;
const R = 40;
const T = 110;
const B = 90;

/** One chart drawn on a canvas as a PNG. The picture is drawn here, so it does not depend on what is on the screen. */
export async function toChartImage(result: ReportResult, chartId?: string): Promise<Blob> {
  const chart = result.charts.find((c) => c.id === chartId) ?? result.charts[0];
  if (!chart) throw new Error('This report has no chart to export.');
  if (!chart.data.length) throw new Error('The chart has no data in this period.');
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d');
  if (!g) throw new Error('The browser cannot draw the image.');
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, W, H);
  g.fillStyle = '#0f172a';
  g.font = 'bold 26px sans-serif';
  g.fillText(result.title + ' - ' + chart.title, L, 44);
  g.font = '14px sans-serif';
  g.fillStyle = '#475569';
  g.fillText(
    describeParams(result).slice(0, 1).join('') +
      '   |   ' +
      describeParams(result).slice(3, 4).join(''),
    L,
    70,
  );
  g.fillText(
    'Generated ' +
      new Date(result.generatedAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) +
      ' (Asia/Kolkata), INR',
    L,
    90,
  );
  draw(g, chart);
  return new Promise((res, rej) =>
    canvas.toBlob(
      (b) => (b ? res(b) : rej(new Error('The image could not be created.'))),
      'image/png',
    ),
  );
}
function legend(g: CanvasRenderingContext2D, chart: ChartSpec) {
  let x = L;
  g.font = '13px sans-serif';
  chart.series.forEach((s, i) => {
    g.fillStyle = palette[i % palette.length];
    g.fillRect(x, H - 36, 14, 14);
    g.fillStyle = '#334155';
    g.fillText(s.label, x + 20, H - 24);
    x += 40 + g.measureText(s.label).width;
  });
}
function draw(g: CanvasRenderingContext2D, chart: ChartSpec) {
  if (chart.type === 'pie' || chart.type === 'donut') return pie(g, chart);
  const horizontal = chart.type === 'hbar';
  const stacked = chart.type === 'stacked';
  const keys = chart.series.map((s) => s.key);
  const unit = chart.series[0]?.unit ?? 'number';
  const vals = chart.data.map((d) => keys.map((k) => Math.max(0, Number(d[k] ?? 0))));
  const max =
    Math.max(1, ...(stacked ? vals.map((v) => v.reduce((a, b) => a + b, 0)) : vals.flat())) * 1.08;
  const pw = W - L - R;
  const ph = H - T - B;
  g.font = '12px sans-serif';
  g.strokeStyle = '#e2e8f0';
  g.fillStyle = '#64748b';
  for (let i = 0; i <= 5; i++) {
    const v = (max / 5) * i;
    if (horizontal) {
      const x = L + (pw / 5) * i;
      g.beginPath();
      g.moveTo(x, T);
      g.lineTo(x, T + ph);
      g.stroke();
      g.textAlign = 'center';
      g.fillText(shortAxis(v, unit), x, T + ph + 18);
    } else {
      const y = T + ph - (ph / 5) * i;
      g.beginPath();
      g.moveTo(L, y);
      g.lineTo(L + pw, y);
      g.stroke();
      g.textAlign = 'right';
      g.fillText(shortAxis(v, unit), L - 8, y + 4);
    }
  }
  g.textAlign = 'left';
  const n = chart.data.length;
  const step = Math.max(1, Math.ceil(n / 14));
  const slot = (horizontal ? ph : pw) / n;
  chart.data.forEach((d, i) => {
    const c = (horizontal ? T : L) + slot * (i + 0.5);
    if (i % step === 0 || horizontal) {
      g.fillStyle = '#64748b';
      const label = String(d.name).slice(0, horizontal ? 22 : 10);
      if (horizontal) {
        g.textAlign = 'right';
        g.fillText(label, L - 8, c + 4);
        g.textAlign = 'left';
      } else {
        g.textAlign = 'center';
        g.fillText(label, c, T + ph + 36);
        g.textAlign = 'left';
      }
    }
  });
  if (chart.type === 'line' || chart.type === 'area' || chart.type === 'compare') {
    keys.forEach((k, s) => {
      g.strokeStyle = g.fillStyle = palette[s % palette.length];
      g.lineWidth = 2.5;
      g.beginPath();
      let first = true;
      let lastX = 0;
      let firstX = 0;
      chart.data.forEach((d, i) => {
        const v = d[k];
        if (v === null || v === undefined) {
          first = true;
          return;
        }
        const x = L + (n === 1 ? pw / 2 : (pw / (n - 1)) * i);
        const y = T + ph - (Number(v) / max) * ph;
        if (first) {
          g.moveTo(x, y);
          firstX = x;
          first = false;
        } else g.lineTo(x, y);
        lastX = x;
      });
      g.stroke();
      if (chart.type === 'area') {
        g.lineTo(lastX, T + ph);
        g.lineTo(firstX, T + ph);
        g.closePath();
        g.globalAlpha = 0.15;
        g.fill();
        g.globalAlpha = 1;
      }
    });
  } else {
    const bw = Math.max(2, (slot * 0.7) / (stacked ? 1 : keys.length));
    vals.forEach((row, i) => {
      let acc = 0;
      row.forEach((v, s) => {
        g.fillStyle = palette[s % palette.length];
        const len = ((horizontal ? pw : ph) * v) / max;
        const c = (horizontal ? T : L) + slot * (i + 0.5);
        const off = stacked ? -bw / 2 : -(bw * keys.length) / 2 + bw * s;
        if (horizontal) g.fillRect(L + acc, c + off, len, bw);
        else g.fillRect(c + off, T + ph - len - acc, bw, len);
        if (stacked) acc += len;
      });
    });
  }
  legend(g, chart);
}
function pie(g: CanvasRenderingContext2D, chart: ChartSpec) {
  const key = chart.series[0].key;
  const total = chart.data.reduce((a, d) => a + Number(d[key] ?? 0), 0) || 1;
  const cx = 330;
  const cy = H / 2 + 20;
  const r = 230;
  let a = -Math.PI / 2;
  chart.data.forEach((d, i) => {
    const part = (Number(d[key] ?? 0) / total) * Math.PI * 2;
    g.fillStyle = palette[i % palette.length];
    g.beginPath();
    g.moveTo(cx, cy);
    g.arc(cx, cy, r, a, a + part);
    g.closePath();
    g.fill();
    a += part;
    g.fillRect(700, 130 + i * 30, 16, 16);
    g.fillStyle = '#334155';
    g.font = '15px sans-serif';
    g.fillText(
      String(d.name) +
        ' - ' +
        formatValue(Number(d[key] ?? 0), chart.series[0].unit) +
        ' (' +
        ((Number(d[key] ?? 0) / total) * 100).toFixed(1) +
        '%)',
      724,
      143 + i * 30,
    );
  });
  if (chart.type === 'donut') {
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.arc(cx, cy, r * 0.55, 0, Math.PI * 2);
    g.fill();
  }
}
