import { useId, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ChartCard } from '@/components/charts/ChartCard';
import { FilterDropdown } from '@/components/forms/FilterDropdown';
import { formatCurrency, formatNumber, formatShortCurrency } from '@/utils/format';
import { chartColors, statusColors } from '../constants';
import type { Aggregation, Breakdown, DashboardRequest, RevenuePoint } from '../types';
import { aggregateCustomers, aggregateRevenue } from '../utils/aggregate';
import { dayNumber } from '../utils/dates';
import { DashboardState } from './DashboardState';

const chartTooltip = {
  background: 'var(--card)',
  border: '1px solid var(--border)',
  borderRadius: '8px',
  color: 'var(--foreground)',
  boxShadow: 'var(--shadow)',
};
const tooltipLabel = { color: 'var(--foreground)', fontWeight: 650 };
const axisTick = { fill: 'var(--muted-foreground)', fontSize: 11 };
const grid = 'var(--border)';
const shortDate = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' });
const monthDate = new Intl.DateTimeFormat('en-IN', { month: 'short', year: '2-digit' });
const chartDate = (date: string, mode: Aggregation) =>
  (mode === 'Monthly' ? monthDate : shortDate).format(new Date(date + 'T12:00:00'));

function SeriesKey({ entries }: { entries: { name: string; color: string }[] }) {
  return (
    <ul className="series-legend">
      {entries.map(({ name, color }) => (
        <li key={name}>
          <span style={{ background: color }} />
          {name}
        </li>
      ))}
    </ul>
  );
}

const revenueSeries = [
  { name: 'Gross sales', color: chartColors[0] },
  { name: 'Platform revenue', color: chartColors[1] },
  { name: 'Refunds', color: chartColors[2] },
];

function RevenueChart({ data, mode }: { data: RevenuePoint[]; mode: Aggregation }) {
  const gradient = useId().replaceAll(':', '');
  const points = aggregateRevenue(data, mode);
  return (
    <>
      <SeriesKey entries={revenueSeries} />
      <div className="chart-window revenue-window">
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          <AreaChart data={points} margin={{ top: 9, right: 12, left: 0, bottom: 4 }}>
            <defs>
              <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={chartColors[0]} stopOpacity={0.17} />
                <stop offset="100%" stopColor={chartColors[0]} stopOpacity={0.015} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke={grid} strokeDasharray="3 4" />
            <XAxis
              dataKey="date"
              axisLine={false}
              tickLine={false}
              tick={axisTick}
              tickMargin={10}
              minTickGap={22}
              tickFormatter={(value: string) => chartDate(value, mode)}
            />
            <YAxis
              axisLine={false}
              tickLine={false}
              tick={axisTick}
              width={63}
              tickMargin={8}
              tickFormatter={formatShortCurrency}
            />
            <Tooltip
              contentStyle={chartTooltip}
              labelStyle={tooltipLabel}
              labelFormatter={(value) => chartDate(String(value), mode)}
              formatter={(value) => formatCurrency(Number(value))}
            />
            <Area
              type="monotone"
              dataKey="gross"
              name="Gross sales"
              stroke={chartColors[0]}
              strokeWidth={2.35}
              fill={'url(#' + gradient + ')'}
              isAnimationActive={false}
              dot={points.length === 1}
            />
            <Area
              type="monotone"
              dataKey="revenue"
              name="Platform revenue"
              stroke={chartColors[1]}
              strokeWidth={2}
              fill="none"
              isAnimationActive={false}
              dot={points.length === 1}
            />
            <Area
              type="monotone"
              dataKey="refunds"
              name="Refunds"
              stroke={chartColors[2]}
              strokeWidth={1.8}
              fill="none"
              isAnimationActive={false}
              dot={points.length === 1}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </>
  );
}

function BreakdownChart({
  data,
  colors,
  totalLabel,
}: {
  data: Breakdown[];
  colors: string[];
  totalLabel: string;
}) {
  const total = data.reduce((sum, item) => sum + item.value, 0);
  return (
    <div className="breakdown">
      <div className="breakdown-ring">
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          <PieChart>
            <Pie
              data={data}
              dataKey="value"
              nameKey="name"
              innerRadius="73%"
              outerRadius="95%"
              startAngle={90}
              endAngle={-270}
              paddingAngle={2}
              stroke="none"
              isAnimationActive={false}
            >
              {data.map(({ name }, index) => (
                <Cell key={name} fill={colors[index % colors.length]} />
              ))}
            </Pie>
            <Tooltip
              contentStyle={chartTooltip}
              labelStyle={tooltipLabel}
              formatter={(value) => formatNumber(Number(value))}
            />
          </PieChart>
        </ResponsiveContainer>
        <div className="donut-total">
          <strong>{formatNumber(total)}</strong>
          <span>{totalLabel}</span>
        </div>
      </div>
      <ul className="breakdown-list">
        {data.map(({ name, value }, index) => (
          <li key={name}>
            <span className="breakdown-name">
              <span style={{ background: colors[index % colors.length] }} />
              {name}
            </span>
            <strong>{formatNumber(value)}</strong>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function RevenueAndOrders({ request }: { request: DashboardRequest }) {
  const [aggregation, setAggregation] = useState<Aggregation | null>(null);
  const mode =
    aggregation ?? (dayNumber(request.to) - dayNumber(request.from) > 65 ? 'Monthly' : 'Daily');
  return (
    <div className="dashboard-split">
      <ChartCard
        title="Revenue and sales"
        description="Gross sales, platform earnings, and refunds"
        actions={
          <FilterDropdown
            aria-label="Revenue aggregation"
            value={mode}
            onChange={(event) => setAggregation(event.target.value as Aggregation)}
          >
            {(['Daily', 'Weekly', 'Monthly'] as const).map((option) => (
              <option key={option}>{option}</option>
            ))}
          </FilterDropdown>
        }
      >
        <DashboardState section="revenue" request={request} className="chart-loading">
          {(data) => <RevenueChart data={data} mode={mode} />}
        </DashboardState>
      </ChartCard>
      <ChartCard title="Order status" description="Fulfilment across the marketplace">
        <DashboardState section="order-status" request={request} className="chart-loading">
          {(data) => <BreakdownChart data={data} colors={statusColors} totalLabel="Total orders" />}
        </DashboardState>
      </ChartCard>
    </div>
  );
}

export function SupportingCharts({ request }: { request: DashboardRequest }) {
  const mode: Aggregation =
    dayNumber(request.to) - dayNumber(request.from) > 65 ? 'Monthly' : 'Daily';
  return (
    <div className="dashboard-chart-grid">
      <ChartCard title="Sales by category" description="Gross sales by product category">
        <DashboardState section="category-sales" request={request} className="chart-loading">
          {(data) => {
            const maximum = Math.max(1, ...data.map((item) => item.value));
            return (
              <ul className="category-bars">
                {data.map(({ name, value }) => (
                  <li key={name}>
                    <div>
                      <span>{name}</span>
                      <strong>{formatShortCurrency(value)}</strong>
                    </div>
                    <meter
                      min={0}
                      max={maximum}
                      value={value}
                      aria-label={name + ': ' + formatCurrency(value)}
                    />
                  </li>
                ))}
              </ul>
            );
          }}
        </DashboardState>
      </ChartCard>
      <ChartCard title="Customer growth" description="New and returning shoppers">
        <DashboardState section="customer-growth" request={request} className="chart-loading">
          {(data) => (
            <>
              <SeriesKey
                entries={[
                  { name: 'New customers', color: chartColors[0] },
                  { name: 'Returning customers', color: chartColors[1] },
                ]}
              />
              <div className="chart-window customer-window">
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <LineChart
                    data={aggregateCustomers(data, mode)}
                    margin={{ top: 8, right: 12, bottom: 4, left: 0 }}
                  >
                    <CartesianGrid vertical={false} stroke={grid} strokeDasharray="3 4" />
                    <XAxis
                      dataKey="date"
                      axisLine={false}
                      tickLine={false}
                      tick={axisTick}
                      tickMargin={10}
                      minTickGap={24}
                      tickFormatter={(value: string) => chartDate(value, mode)}
                    />
                    <YAxis
                      axisLine={false}
                      tickLine={false}
                      tick={axisTick}
                      width={42}
                      tickMargin={7}
                    />
                    <Tooltip
                      contentStyle={chartTooltip}
                      labelStyle={tooltipLabel}
                      labelFormatter={(value) => chartDate(String(value), mode)}
                      formatter={(value) => formatNumber(Number(value))}
                    />
                    <Line
                      name="New customers"
                      dataKey="newCustomers"
                      stroke={chartColors[0]}
                      strokeWidth={2}
                      type="monotone"
                      dot={data.length === 1}
                      isAnimationActive={false}
                    />
                    <Line
                      name="Returning customers"
                      dataKey="returningCustomers"
                      stroke={chartColors[1]}
                      strokeWidth={2}
                      type="monotone"
                      dot={data.length === 1}
                      isAnimationActive={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </>
          )}
        </DashboardState>
      </ChartCard>
      <ChartCard title="Payment methods" description="How customers paid or chose to pay">
        <DashboardState section="payment-methods" request={request} className="chart-loading">
          {(data) => <BreakdownChart data={data} colors={chartColors} totalLabel="Orders" />}
        </DashboardState>
      </ChartCard>
    </div>
  );
}
