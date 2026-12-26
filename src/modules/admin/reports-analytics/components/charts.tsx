import { useId } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { ChartSpec, Unit } from '../types';
import { formatValue, shortAxis } from '../utils/format';

// eslint-disable-next-line react-refresh/only-export-components
export const palette = [
  '#2563eb',
  '#16a34a',
  '#d97706',
  '#9333ea',
  '#dc2626',
  '#0891b2',
  '#64748b',
  '#db2777',
];
const tick = { fontSize: 11, fill: 'var(--muted-foreground)' };
const grid = 'var(--border)';
const tooltipStyle = {
  background: 'var(--surface, #fff)',
  border: '1px solid var(--border)',
  borderRadius: 8,
  color: 'var(--foreground, #12213c)',
  fontSize: 12,
};
const tip = (c: ChartSpec) => (v: unknown, _n: unknown, item: { dataKey?: unknown }) => {
  const s = c.series.find((x) => x.key === item.dataKey);
  return v === null || v === undefined
    ? 'Unavailable'
    : formatValue(Number(v), s?.unit ?? 'number');
};
const label = (v: unknown) => String(v ?? '');
const axisUnit = (c: ChartSpec): Unit => c.series[0]?.unit ?? 'number';

/** Bars and lines start at zero, because a cut axis makes small changes look large. */
export function ChartView({ chart, height = 280 }: { chart: ChartSpec; height?: number }) {
  const id = useId();
  const data = chart.data;
  if (!data.length) return <p className="ra-empty">No data in this period.</p>;
  const unit = axisUnit(chart);
  const dense = data.length > 14;
  const x = {
    dataKey: 'name',
    tick,
    minTickGap: 28,
    tickFormatter: (v: string) =>
      /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(5) : v.length > 12 ? v.slice(0, 11) + '…' : v,
  };
  const y = {
    tick,
    width: 62,
    tickFormatter: (v: number) => shortAxis(v, unit),
    domain: [0, 'auto'] as [number, 'auto'],
  };
  const multi = chart.series.length > 1;
  if (chart.type === 'pie' || chart.type === 'donut') {
    const key = chart.series[0].key;
    return (
      <div role="img" aria-label={chart.title} style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey={key}
              nameKey="name"
              innerRadius={chart.type === 'donut' ? '55%' : 0}
              outerRadius="85%"
              paddingAngle={1}
              isAnimationActive={false}
            >
              {data.map((_, i) => (
                <Cell key={i} fill={palette[i % palette.length]} stroke="var(--background)" />
              ))}
            </Pie>
            <Tooltip contentStyle={tooltipStyle} formatter={tip(chart)} />
            <Legend wrapperStyle={{ fontSize: 12 }} />
          </PieChart>
        </ResponsiveContainer>
      </div>
    );
  }
  if (chart.type === 'hbar') {
    return (
      <div
        role="img"
        aria-label={chart.title}
        style={{ height: Math.max(height * 0.8, data.length * 32 + 40) }}
      >
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" margin={{ left: 8, right: 16 }}>
            <CartesianGrid stroke={grid} horizontal={false} />
            <XAxis
              type="number"
              tick={tick}
              tickFormatter={(v: number) => shortAxis(v, unit)}
              domain={[0, 'auto']}
            />
            <YAxis
              type="category"
              dataKey="name"
              tick={tick}
              width={130}
              interval={0}
              tickFormatter={(v: string) => (v.length > 20 ? v.slice(0, 19) + '…' : v)}
            />
            <Tooltip contentStyle={tooltipStyle} formatter={tip(chart)} />
            {multi && <Legend wrapperStyle={{ fontSize: 12 }} />}
            {chart.series.map((s, i) => (
              <Bar
                key={s.key}
                dataKey={s.key}
                name={s.label}
                fill={palette[i % palette.length]}
                radius={[0, 4, 4, 0]}
                isAnimationActive={false}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
    );
  }
  const common = { data, margin: { left: 4, right: 12, top: 8 } };
  const axes = (
    <>
      <CartesianGrid stroke={grid} vertical={false} />
      <XAxis {...x} interval={dense || chart.dated ? 'preserveStartEnd' : 0} />
      <YAxis {...y} />
      <Tooltip contentStyle={tooltipStyle} formatter={tip(chart)} labelFormatter={label} />
      {multi && <Legend wrapperStyle={{ fontSize: 12 }} />}
    </>
  );
  return (
    <div role="img" aria-label={chart.title} style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        {chart.type === 'area' ? (
          <AreaChart {...common}>
            <defs>
              {chart.series.map((s, i) => (
                <linearGradient key={s.key} id={id + s.key} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={palette[i % palette.length]} stopOpacity={0.35} />
                  <stop offset="95%" stopColor={palette[i % palette.length]} stopOpacity={0.02} />
                </linearGradient>
              ))}
            </defs>
            {axes}
            {chart.series.map((s, i) => (
              <Area
                key={s.key}
                type="monotone"
                dataKey={s.key}
                name={s.label}
                stroke={palette[i % palette.length]}
                fill={`url(#${id + s.key})`}
                strokeWidth={2}
                dot={false}
                connectNulls={false}
                isAnimationActive={false}
              />
            ))}
          </AreaChart>
        ) : chart.type === 'line' || chart.type === 'compare' ? (
          <LineChart {...common}>
            {axes}
            {chart.series.map((s, i) => (
              <Line
                key={s.key}
                type="monotone"
                dataKey={s.key}
                name={s.label}
                stroke={palette[i % palette.length]}
                strokeWidth={2}
                strokeDasharray={
                  chart.type === 'compare' && s.key === 'previous' ? '5 4' : undefined
                }
                dot={data.length < 20}
                connectNulls={false}
                isAnimationActive={false}
              />
            ))}
          </LineChart>
        ) : (
          <BarChart {...common}>
            {axes}
            {chart.series.map((s, i) => (
              <Bar
                key={s.key}
                dataKey={s.key}
                name={s.label}
                fill={palette[i % palette.length]}
                stackId={chart.type === 'stacked' ? 'a' : undefined}
                radius={chart.type === 'stacked' ? 0 : [4, 4, 0, 0]}
                isAnimationActive={false}
              />
            ))}
          </BarChart>
        )}
      </ResponsiveContainer>
    </div>
  );
}
/** A small line without axes, for a card. */
export function Sparkline({
  values,
  color = palette[0],
}: {
  values: (number | null)[];
  color?: string;
}) {
  const data = values.map((v, i) => ({ i, v }));
  if (data.filter((d) => d.v !== null).length < 2) return null;
  return (
    <div aria-hidden style={{ height: 36 }}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data}>
          <Line
            type="monotone"
            dataKey="v"
            stroke={color}
            strokeWidth={1.8}
            dot={false}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
