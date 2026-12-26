import { useState } from 'react';
import { Button } from '@/components/ui/button';
import type { Report } from '@/mocks/data/support-query';
import { Metrics, Page, Panel, Select, Table, Wait } from '../../../customers/shared/UI';
import { encodeCsv } from '../../../customers/shared/csv';
import { ChartGrid } from '../../../payments/shared/ChartGrid';
import { one } from '../../../payments/shared/charts';
import { recent } from '../../../payments/shared/format';
import { Records } from '../../../payments/shared/UI';
import { priorities, reportNames, root } from '../../constants';
import { source, useSupport } from '../../hooks/use-support';
import { downloadCsv } from '../../utils/download';

export default function Reports() {
  const start = () => ({
    report: reportNames[0] as string,
    agent: '',
    category: '',
    priority: '',
    ...recent(),
  });
  const [f, set] = useState(start);
  const q = useSupport<Report>('reports', f);
  const d = q.data;
  const columns = Object.keys(d?.rows[0]?.values ?? {});
  return (
    <Page
      title="Support Reports"
      description="Tickets are chosen by creation date. Response time ends at the first staff reply; resolution time ends at resolution."
    >
      <Panel>
        <div className="cu-fields">
          <Select
            title="Report"
            empty=""
            value={f.report}
            set={(report) => set({ ...f, report })}
            options={reportNames}
          />
          {(['from', 'to'] as const).map((key) => (
            <label key={key}>
              {key === 'from' ? 'From' : 'To'}
              <input
                type="date"
                value={f[key]}
                onChange={(e) => set({ ...f, [key]: e.target.value })}
              />
            </label>
          ))}
          <Select
            title="Agent"
            value={f.agent}
            set={(agent) => set({ ...f, agent })}
            options={d?.options.agents ?? []}
          />
          <Select
            title="Category"
            value={f.category}
            set={(category) => set({ ...f, category })}
            options={d?.options.categories ?? []}
          />
          <Select
            title="Priority"
            value={f.priority}
            set={(priority) => set({ ...f, priority })}
            options={priorities}
          />
        </div>
        <div className="cu-line">
          <Button variant="outline" onClick={() => set(start())}>
            Reset
          </Button>
          <Button
            disabled={!d?.rows.length}
            onClick={() => downloadCsv('support-report', encodeCsv(d!.rows))}
          >
            Export CSV
          </Button>
        </div>
      </Panel>
      {!d || q.error ? (
        <Wait query={q} />
      ) : (
        <>
          <Metrics data={d.summary} />
          <ChartGrid
            data={d.charts}
            charts={Object.keys(d.charts).map((title) => ({ title, series: one }))}
          />
          <Panel title={f.report + ' · ' + d.rows.length + ' rows'}>
            {d.rows.length > 100 && <p>Showing the first 100 rows. The CSV has all of them.</p>}
            <Records
              columns={columns}
              rows={d.rows
                .slice(0, 100)
                .map((r) => ({ id: r.id, cells: columns.map((c) => r.values[c]) }))}
              empty="No data for these filters."
            />
          </Panel>
          {f.report === 'Customer satisfaction' && (
            <>
              <h2>Feedback (read only)</h2>
              <Table
                source={source('satisfaction', 'satisfaction', 'Ticket, customer or comment')}
                resource="customers"
                filters={{ rating: 'options', agent: 'options' }}
                to={(r) => root + 'tickets/' + r.context?.ticket}
                stats={false}
              />
            </>
          )}
        </>
      )}
    </Page>
  );
}
