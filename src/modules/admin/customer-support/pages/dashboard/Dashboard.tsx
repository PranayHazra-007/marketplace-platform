import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import type { Dashboard as Data } from '@/mocks/data/support-query';
import { Metrics, Page, Panel, Wait } from '../../../customers/shared/UI';
import { ChartGrid } from '../../../payments/shared/ChartGrid';
import { one } from '../../../payments/shared/charts';
import { badge, recent, when } from '../../../payments/shared/format';
import { Records } from '../../../payments/shared/UI';
import { Go } from '../../components/ui';
import { root } from '../../constants';
import { useSupport } from '../../hooks/use-support';

const link = (id: string) => (
  <Link className="underline" to={root + 'tickets/' + id}>
    {id}
  </Link>
);
function Tickets({ title, rows }: { title: string; rows: Data['recent'] }) {
  return (
    <Panel title={title}>
      <Records
        columns={['Ticket', 'Subject', 'Priority', 'Status', 'SLA', 'Agent']}
        rows={rows.map((t) => ({
          id: t.id,
          cells: [link(t.id), t.subject, badge(t.priority), badge(t.status), badge(t.sla), t.agent],
        }))}
        empty="Nothing in this period."
      />
    </Panel>
  );
}

export default function Dashboard() {
  const [range, setRange] = useState(recent);
  const q = useSupport<Data>('dashboard', range);
  const d = q.data;
  return (
    <Page
      title="Support Dashboard"
      description="Figures cover tickets created in the chosen period."
      actions={
        <>
          <Go to="tickets/create" primary>
            Create ticket
          </Go>
          <Go to="tickets?agent=Unassigned">Unassigned queue</Go>
          <Go to="escalations">Escalations</Go>
          <Go to="knowledge-base/create">New article</Go>
        </>
      }
    >
      <Panel>
        <div className="cu-line">
          {(['from', 'to'] as const).map((key) => (
            <label key={key}>
              {key === 'from' ? 'From' : 'To'}
              <input
                type="date"
                value={range[key]}
                onChange={(e) => setRange({ ...range, [key]: e.target.value })}
              />
            </label>
          ))}
          <Button variant="outline" onClick={() => setRange(recent())}>
            Last 30 days
          </Button>
          <Button variant="outline" onClick={() => setRange({ from: '', to: '' })}>
            All time
          </Button>
        </div>
      </Panel>
      {!d || q.error ? (
        <Wait query={q} />
      ) : (
        <>
          <Metrics data={d.cards} />
          <ChartGrid
            data={d.charts}
            charts={Object.keys(d.charts).map((title) => ({ title, series: one }))}
          />
          <Tickets title="SLA breach alerts" rows={d.breaches} />
          <Tickets title="Urgent tickets" rows={d.urgent} />
          <Tickets title="Unassigned ticket queue" rows={d.unassigned} />
          <Tickets title="Recent tickets" rows={d.recent} />
          <div className="cu-pair">
            <Panel title="Agent workload">
              <Records
                columns={['Agent', 'Availability', 'Active / capacity']}
                rows={d.workload.map((a) => ({
                  id: a.id,
                  cells: [
                    <Link key="l" className="underline" to={root + 'agents/' + a.id}>
                      {a.name}
                    </Link>,
                    badge(a.availability),
                    a.active + ' / ' + a.capacity,
                  ],
                }))}
              />
            </Panel>
            <Panel title="Recent support activity">
              <Records
                columns={['Date', 'Ticket', 'Event', 'By']}
                rows={d.activity.map((a) => ({
                  id: a.id,
                  cells: [when(a.at), link(a.ticketId), a.type, a.by],
                }))}
                empty="No activity in this period."
              />
            </Panel>
          </div>
        </>
      )}
    </Page>
  );
}
