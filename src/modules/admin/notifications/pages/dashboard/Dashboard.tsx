import { useState } from 'react';
import { Link } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { DateRangeFilter } from '../../../dashboard/components/DateRangeFilter';
import type { RangePreset } from '../../../dashboard/utils/dates';
import { encodeCsv } from '../../../customers/shared/csv';
import { Metrics, Page, Panel, Select, Wait } from '../../../customers/shared/UI';
import { ChartGrid } from '../../../payments/shared/ChartGrid';
import { one, pair, type Chart } from '../../../payments/shared/charts';
import { recent } from '../../../payments/shared/format';
import { Go } from '../../components/ui';
import { channels, root } from '../../constants';
import { useList, useSend } from '../../hooks/use-notifications';

const target = (id: string) =>
  id.startsWith('ANN-')
    ? 'announcements/' + id
    : id.startsWith('TPL-')
      ? 'templates/' + id
      : id.startsWith('RUL-')
        ? 'automated-rules/' + id
        : id.startsWith('SEG-')
          ? 'audience/' + id
          : id;
const panels: Record<string, { list: string; detail: (id: string) => string }> = {
  'Recent notifications': { list: 'all', detail: (id) => id },
  'Upcoming scheduled': { list: 'scheduled', detail: (id) => id },
  'Failed delivery alerts': { list: 'delivery-logs?status=Failed', detail: (id) => id },
  'Active automated rules': {
    list: 'automated-rules?status=Active',
    detail: (id) => 'automated-rules/' + id,
  },
  'Top-performing templates': { list: 'templates', detail: (id) => 'templates/' + id },
  'Recent notification activity': { list: 'all', detail: target },
};
const charts: Chart[] = [
  { title: 'Notification volume', series: one },
  { title: 'Notifications by channel', series: one },
  { title: 'Notifications by recipient type', series: one },
  { title: 'Delivery success versus failure', series: pair('Delivered', 'Failed') },
  {
    title: 'Open and click rates (%)',
    series: [
      { name: 'Open rate (%)', color: '#5262db' },
      { name: 'Click rate (%)', color: '#e0a23a' },
    ],
  },
  { title: 'Transactional and promotional', series: one },
  { title: 'Automated and manual', series: one },
];
export default function Dashboard() {
  const [selection, select] = useState({ preset: 'last30' as RangePreset, range: recent() });
  const [channel, setChannel] = useState('');
  const filters = { ...selection.range, ...(channel ? { channel } : {}) };
  const q = useList('dashboard', filters);
  const send = useSend();
  const d = q.data;
  const query = new URLSearchParams(filters).toString();
  function download() {
    if (!d) return;
    const rows = Object.entries(d.summary).map(([k, v]) => ({
      id: k,
      values: { Measure: k, Value: v },
    }));
    const link = document.createElement('a');
    link.href = URL.createObjectURL(
      new Blob(['\ufeff', encodeCsv(rows)], { type: 'text/csv;charset=utf-8' }),
    );
    link.download = 'notification-dashboard.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    toast.success('Dashboard figures downloaded');
  }
  return (
    <Page
      title="Notification dashboard"
      description="Everything here is simulated. Deliveries, opens and clicks come from this browser's demonstration records. No real message is sent."
      actions={
        <>
          <DateRangeFilter
            preset={selection.preset}
            range={selection.range}
            onChange={(preset, next) => select({ preset, range: next })}
          />
          <Select title="Channel" value={channel} options={channels} set={setChannel} />
          <Button
            variant="outline"
            size="icon"
            aria-label="Refresh dashboard"
            disabled={q.isFetching}
            onClick={() => void q.refetch()}
          >
            <RefreshCw className={q.isFetching ? 'spin' : undefined} />
          </Button>
          <Button variant="outline" disabled={!d} onClick={download}>
            Export CSV
          </Button>
          <Go to="create" variant="default">
            Create notification
          </Go>
        </>
      }
    >
      {!d || q.error ? (
        <Wait query={q} />
      ) : (
        <>
          <Metrics data={d.summary} />
          <p>
            Rates divide delivered by delivered plus failed, and opens or clicks by deliveries on
            channels that can report them. A rate that a channel cannot report shows as unavailable.
          </p>
          <Panel title="Quick actions">
            <div className="cu-line">
              <Go to="create">Create notification</Go>
              <Go to="announcements/create">New announcement</Go>
              <Go to="templates/create">New template</Go>
              <Go to="automated-rules/create">New rule</Go>
              <Button
                variant="outline"
                disabled={send.isPending}
                onClick={() => send.mutate({ action: 'processDue' })}
              >
                Process due schedules
              </Button>
              <Button
                variant="outline"
                disabled={send.isPending}
                onClick={() => send.mutate({ action: 'processEvents' })}
              >
                Process business events
              </Button>
              <Go to="automated-rules?tab=simulator">Event simulator</Go>
            </div>
          </Panel>
          <ChartGrid charts={charts} data={d.charts} />
          <div className="cu-pair">
            {Object.entries(panels).map(([name, to]) => (
              <Panel key={name} title={name}>
                {d.panels[name]?.map((r) => (
                  <div className="cu-line justify-between" key={r.id + String(r.values.Detail)}>
                    <Link className="underline" to={root + to.detail(r.id)}>
                      {r.values.Record}
                    </Link>
                    <span>{r.values.Detail}</span>
                  </div>
                ))}
                {!d.panels[name]?.length && <p>Nothing here yet.</p>}
                <Go to={to.list + (to.list.includes('?') ? '&' : '?') + query}>View all</Go>
              </Panel>
            ))}
          </div>
        </>
      )}
    </Page>
  );
}
