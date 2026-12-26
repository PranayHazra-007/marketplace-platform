import { BarChart, Bar, XAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { getPresetRange, todayKey } from '@/modules/admin/dashboard/utils/dates';
import { root } from '../shared/domain';
import { useRows } from '../shared/service';
import { Page, Panel, Wait, Metrics, Go } from '../shared/UI';
const destinations: Record<string, string> = {
  'Customer groups': 'groups',
  'Recent activity': 'activity',
  'Wallet & rewards': 'wallet-rewards',
  'Top spending': 'purchase-history',
};
export default function Overview() {
  const [range, set] = useState(getPresetRange('last30')),
    q = useRows({ resource: 'customers/analytics', filters: range });
  if (!q.data || q.error) return <Wait query={q} />;
  return (
    <Page
      title="Customer overview"
      description="Registration and purchase trends for the selected period, alongside current account and wallet totals."
      actions={<Go to="list">All customers</Go>}
    >
      <div className="cu-line">
        <label>
          From
          <input
            type="date"
            value={range.from}
            max={range.to}
            onChange={(e) => {
              if (e.target.value && e.target.validity.valid)
                set({ ...range, from: e.target.value });
            }}
          />
        </label>
        <label>
          To
          <input
            type="date"
            value={range.to}
            min={range.from}
            max={todayKey()}
            onChange={(e) => {
              if (e.target.value && e.target.validity.valid) set({ ...range, to: e.target.value });
            }}
          />
        </label>
      </div>
      <Metrics data={q.data.summary} />
      <div className="cu-pair">
        {Object.entries(q.data.charts).map(([title, values]) => (
          <Panel key={title} title={title}>
            {!Object.keys(values).length && <p>No observations.</p>}
            {title.includes(' by ') && Object.keys(values).length ? (
              <div className="h-48 min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={Object.entries(values).map(([period, value]) => ({ period, value }))}
                  >
                    <CartesianGrid vertical={false} stroke="var(--border)" />
                    <XAxis dataKey="period" fontSize={11} tickLine={false} axisLine={false} />
                    <Tooltip
                      contentStyle={{ background: 'var(--card)', borderColor: 'var(--border)' }}
                    />
                    <Bar
                      name={title}
                      dataKey="value"
                      fill="var(--primary)"
                      maxBarSize={46}
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              Object.entries(values).map(([name, value]) => (
                <div key={name}>
                  <div className="cu-line">
                    <span>{name}</span>
                    <strong>{value.toLocaleString('en-IN')}</strong>
                  </div>
                  <progress
                    className="cu-bar"
                    value={value}
                    aria-label={name}
                    max={Math.max(1, ...Object.values(values))}
                  />
                </div>
              ))
            )}
          </Panel>
        ))}
      </div>
      <div className="cu-pair">
        {Object.entries(q.data.panels).map(([title, rows]) => (
          <Panel key={title}>
            <div className="cu-line">
              <h2>{title}</h2>
              <Link to={root + (destinations[title] ?? 'list')}>View all</Link>
            </div>
            {!rows.length && <p>No recent records.</p>}
            {rows.map((r) => (
              <div className="cu-line" key={r.id}>
                <span>
                  <Link to={root + (r.customerId ? 'list/' + r.customerId : 'groups/' + r.id)}>
                    {Object.values(r.values)[0]}
                  </Link>
                </span>
                {Object.values(r.values)[1]}
              </div>
            ))}
          </Panel>
        ))}
      </div>
    </Page>
  );
}
