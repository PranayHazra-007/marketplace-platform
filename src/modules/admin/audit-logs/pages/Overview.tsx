import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { PageHeader } from '@/components/common/PageHeader';
import type { AuditEvent } from '@/shared/audit/log';
import { Load, Panel, Table, when } from '@/modules/admin/settings/ui';

type Data = { metrics: Record<string, number>; charts: Record<string, { name: string; value: number }[]>; lists: Record<string, AuditEvent[]> };

export default function Overview() {
  return (
    <>
      <PageHeader title="Audit Overview" description="Derived from the audit events you may read. Records marked synthetic are examples." />
      <Load<Data> path="audit/overview">
        {({ metrics, charts, lists }) => (
          <>
            <div className="stat-grid">
              {Object.entries(metrics).map(([label, value]) => (
                <div className="surface sys-panel" key={label}><span className="muted">{label}</span><strong className="sys-number">{value}</strong></div>
              ))}
            </div>
            <div className="sys-cards sys-cards-wide">
              {Object.entries(charts).map(([title, data]) => (
                <Panel key={title} title={title}>
                  {data.length ? (
                    <div role="img" aria-label={title + ': ' + data.map((d) => `${d.name} ${d.value}`).join(', ')}>
                      <ResponsiveContainer width="100%" height={220}>
                        <BarChart data={data}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} />
                          <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                          <YAxis allowDecimals={false} width={32} tick={{ fontSize: 11 }} />
                          <Tooltip />
                          <Bar dataKey="value" name="Events" fill="var(--primary)" />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  ) : <p className="muted">No data.</p>}
                </Panel>
              ))}
              {Object.entries(lists).map(([title, events]) => (
                <Panel key={title} title={title}>
                  <Table columns={['When', 'Event', 'By']} rows={events.map((e) => ({ id: e.id, cells: [when(e.at), <Link to={'/admin/audit-logs/activities/' + e.id}>{e.type}</Link>, e.actor.name] }))} />
                </Panel>
              ))}
            </div>
          </>
        )}
      </Load>
    </>
  );
}
