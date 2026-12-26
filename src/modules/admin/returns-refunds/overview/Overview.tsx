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
import { one, type Chart } from '../../payments/shared/charts';
import { recent } from '../../payments/shared/format';
import { root } from '../shared/domain';
import { useReturns } from '../shared/service';
import { Go } from '../shared/UI';

const panels: Record<string, { list: string; detail: string }> = {
  'Recent return requests': { list: 'requests', detail: 'requests/' },
  'Pending approvals': { list: 'approvals?waiting=Yes', detail: 'approvals/' },
  'Pending reverse pickups': { list: 'requests?waiting=Pickup', detail: 'requests/' },
  'Awaiting inspection': { list: 'inspections?waiting=Yes', detail: 'inspections/' },
  'Pending replacements': { list: 'replacements?waiting=Yes', detail: 'replacements/' },
  'Pending refund requirements': { list: 'refund-requests?open=Yes', detail: 'refund-requests/' },
  'Failed refund attempts': {
    list: 'refund-transactions?status=Failed',
    detail: 'refund-transactions/',
  },
  'Critical disputes': { list: 'disputes?severity=Critical', detail: 'disputes/' },
};
const charts: Chart[] = [
  'Return requests',
  'Return status',
  'Return reasons',
  'Resolutions',
  'Category return rate (%)',
  'Seller return rate (%)',
  'Refund amount (INR)',
  'Refund methods (INR)',
  'Inspection outcomes',
].map((title) => ({ title, series: one }));
export default function Overview() {
  const [selection, select] = useState({ preset: 'last30' as RangePreset, range: recent() });
  const q = useReturns('overview', selection.range);
  const d = q.data;
  const range = new URLSearchParams(selection.range).toString();
  function download() {
    if (!d) return;
    const link = document.createElement('a');
    link.href = URL.createObjectURL(
      new Blob(['\ufeff', encodeCsv(d.rows)], { type: 'text/csv;charset=utf-8' }),
    );
    link.download = 'returns-overview.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    toast.success('Returns overview downloaded');
  }
  return (
    <Page
      title="Returns & refunds overview"
      description="Simulated returns and refunds. No bank or courier is contacted."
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
            aria-label="Refresh returns overview"
            disabled={q.isFetching}
            onClick={() => void q.refetch()}
          >
            <RefreshCw className={q.isFetching ? 'spin' : undefined} />
          </Button>
          <Button permission="returns.export" variant="outline" disabled={!d} onClick={download}>
            Export CSV
          </Button>
          <Go to="requests/create" variant="default">
            Create mock return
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
            Requests, refunds and disputes use their own dates in the selected period. The return
            rate is returned units divided by delivered units, for orders placed in the period.
            Processing time runs from the refund request to its last successful transaction.
          </p>
          <ChartGrid charts={charts} data={d.charts} />
          <div className="cu-pair">
            {Object.entries(panels).map(([name, to]) => (
              <Panel key={name} title={name}>
                {d.panels[name]?.map((r) => (
                  <div className="cu-line justify-between" key={r.id}>
                    <Link className="underline" to={root + to.detail + r.id}>
                      {r.values.Record}
                    </Link>
                    <span>{r.values.Detail}</span>
                  </div>
                ))}
                {!d.panels[name]?.length && <p>Nothing needs attention.</p>}
                <Go to={to.list + (to.list.includes('?') ? '&' : '?') + range}>View all</Go>
              </Panel>
            ))}
          </div>
        </>
      )}
    </Page>
  );
}
