import { useState } from 'react';
import { Link } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { DateRangeFilter } from '../../dashboard/components/DateRangeFilter';
import type { RangePreset } from '../../dashboard/utils/dates';
import { encodeCsv } from '../../customers/shared/csv';
import { Metrics, Page, Panel, Wait } from '../../customers/shared/UI';
import { ChartGrid } from '../../payments/shared/ChartGrid';
import { one, pair, type Chart } from '../../payments/shared/charts';
import { recent } from '../../payments/shared/format';
import { root } from '../shared/domain';
import { useShipping } from '../shared/service';
import { Go } from '../shared/UI';

const panels: Record<string, { list: string; detail: string }> = {
  'Recent shipments': { list: 'shipments', detail: 'shipments/' },
  'Pending pickups': { list: 'reports?report=Pending pickup', detail: 'shipments/' },
  'Unassigned deliveries': { list: 'assignments?state=Unassigned', detail: 'shipments/' },
  'Delayed shipments': { list: 'shipments?delayed=Yes', detail: 'shipments/' },
  'Failed delivery attempts': {
    list: 'failed-deliveries?status=Delivery Failed',
    detail: 'shipments/',
  },
  'Pending RTO receipts': { list: 'rto', detail: 'rto/' },
  'Shipping exceptions': {
    list: '/admin/orders/exceptions',
    detail: '/admin/orders/exceptions/',
  },
};
const charts: Chart[] = [
  { title: 'Shipment volume', series: one },
  { title: 'Shipment status', series: one },
  { title: 'Delivered and failed attempts', series: pair('Delivered', 'Failed attempts') },
  { title: 'Partner performance', series: pair('Partner deliveries', 'Partner failures') },
  { title: 'Shipping cost (INR)', series: one },
  { title: 'Zones', series: one },
  { title: 'Average delivery time (days)', series: one },
  { title: 'RTO rate (%)', series: one },
];
export default function Overview() {
  const [selection, select] = useState({ preset: 'last30' as RangePreset, range: recent() });
  const q = useShipping('overview', selection.range);
  const d = q.data;
  const range = new URLSearchParams(selection.range).toString();
  function download() {
    if (!d) return;
    const link = document.createElement('a');
    link.href = URL.createObjectURL(
      new Blob(['\ufeff', encodeCsv(d.rows)], { type: 'text/csv;charset=utf-8' }),
    );
    link.download = 'shipping-overview.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    toast.success('Shipping overview downloaded');
  }
  return (
    <Page
      title="Shipping overview"
      description="Simulated shipments. No courier is contacted."
      actions={
        <>
          <DateRangeFilter
            preset={selection.preset}
            range={selection.range}
            onChange={(preset, next) => select({ preset, range: next })}
          />
          <Button
            variant="outline"
            size="icon"
            aria-label="Refresh shipping overview"
            disabled={q.isFetching}
            onClick={() => void q.refetch()}
          >
            <RefreshCw className={q.isFetching ? 'spin' : undefined} />
          </Button>
          <Button permission="shipping.export" variant="outline" disabled={!d} onClick={download}>
            Export CSV
          </Button>
          <Go to="shipments/create" variant="default">
            Create shipment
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
            All figures use shipments created in the selected period. The on-time rate is deliveries
            on or before the promised date, divided by deliveries that have both dates. The RTO rate
            is shipments in return to origin divided by shipments created that day. Cost uses the
            actual cost, or the estimate until it is known.
          </p>
          <ChartGrid charts={charts} data={d.charts} />
          <div className="cu-pair">
            {Object.entries(panels).map(([name, to]) => (
              <Panel key={name} title={name}>
                {d.panels[name]?.map((r) => (
                  <div className="cu-line justify-between" key={r.id}>
                    <Link
                      className="underline"
                      to={(to.detail.startsWith('/') ? '' : root) + to.detail + r.id}
                    >
                      {r.values.Record}
                    </Link>
                    <span>{r.values.Detail}</span>
                  </div>
                ))}
                {!d.panels[name]?.length && <p>Nothing needs attention.</p>}
                <Go
                  to={
                    to.list.startsWith('/')
                      ? to.list
                      : to.list + (to.list.includes('?') ? '&' : '?') + range
                  }
                >
                  View all
                </Go>
              </Panel>
            ))}
          </div>
        </>
      )}
    </Page>
  );
}
