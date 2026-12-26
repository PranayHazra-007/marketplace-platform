import { useState } from 'react';
import { Link } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { DateRangeFilter } from '../../dashboard/components/DateRangeFilter';
import type { RangePreset } from '../../dashboard/utils/dates';
import { encodeCsv } from '../../customers/shared/csv';
import { Metrics, Page, Panel, Wait } from '../../customers/shared/UI';
import { ChartGrid } from '../shared/ChartGrid';
import { one, pair, type Chart } from '../shared/charts';
import { root } from '../shared/domain';
import { usePayments } from '../shared/service';
import { Go } from '../shared/UI';
import { recent } from '../shared/format';

const panels: Record<string, { list: string; detail: string; dated?: boolean }> = {
  'Recent transactions': { list: 'transactions', detail: 'transactions/', dated: true },
  'Pending payments': { list: 'pending', detail: 'transactions/', dated: true },
  'Recent failed payments': { list: 'failed', detail: 'transactions/', dated: true },
  'Unreconciled transactions': {
    list: 'transactions?reconciliation=Not Reconciled',
    detail: 'transactions/',
    dated: true,
  },
  'Outstanding COD collections': {
    list: 'cod?collection=Awaiting Collection',
    detail: 'cod/',
    dated: true,
  },
  'Open disputes': { list: 'disputes', detail: 'disputes/' },
  'Pending refund requirements': {
    list: 'reports?report=Refund requirements&from=2000-01-01',
    detail: 'transactions/PAY-',
  },
};
const charts: Chart[] = [
  { title: 'Collection (INR)', series: one },
  {
    title: 'Successful and failed attempts',
    series: pair('Successful attempts', 'Failed attempts'),
  },
  { title: 'Payment methods (INR)', series: one },
  { title: 'Online vs COD (INR)', series: one },
  {
    title: 'Provider performance (attempts)',
    series: pair('Provider successes', 'Provider failures'),
  },
  { title: 'Failure reasons', series: one },
  { title: 'Reconciliation', series: one },
  { title: 'COD remittance (INR)', series: one },
];
export default function Overview() {
  const [selection, select] = useState({ preset: 'last30' as RangePreset, range: recent() });
  const q = usePayments('overview', selection.range);
  const d = q.data;
  const range = new URLSearchParams(selection.range).toString();
  function download() {
    if (!d) return;
    const link = document.createElement('a');
    link.href = URL.createObjectURL(
      new Blob(['\ufeff', encodeCsv(d.rows)], { type: 'text/csv;charset=utf-8' }),
    );
    link.download = 'payment-overview.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    toast.success('Payment overview downloaded');
  }
  return (
    <Page
      title="Payment overview"
      description="Simulated customer payments. Collected money is not platform revenue, GMV or seller earnings."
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
            aria-label="Refresh payment overview"
            disabled={q.isFetching}
            onClick={() => void q.refetch()}
          >
            <RefreshCw className={q.isFetching ? 'spin' : undefined} />
          </Button>
          <Button permission="payments.export" disabled={!d} onClick={download}>
            Export CSV
          </Button>
        </>
      }
    >
      {!d || q.error ? (
        <Wait query={q} />
      ) : (
        <>
          <Metrics data={d.summary} />
          <p>
            Totals use transaction dates in the selected period. Outstanding and pending amounts use
            payments created in it. Success rate is successful attempts divided by completed online
            attempts.
          </p>
          <ChartGrid charts={charts} data={d.charts} />
          <div className="cu-pair">
            {Object.entries(panels).map(([name, to]) => (
              <Panel key={name} title={name}>
                {d.panels[name]?.map((r) => (
                  <div className="cu-line justify-between" key={r.id}>
                    <Link
                      className="underline"
                      to={root + to.detail + (to.detail.endsWith('PAY-') ? r.values.Record : r.id)}
                    >
                      {r.values.Record}
                    </Link>
                    <span>{r.values.Detail}</span>
                  </div>
                ))}
                {!d.panels[name]?.length && <p>Nothing needs attention.</p>}
                <Go to={to.list + (to.dated ? (to.list.includes('?') ? '&' : '?') + range : '')}>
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
