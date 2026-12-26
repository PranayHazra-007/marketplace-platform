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
import { kindOf, root } from '../shared/domain';
import { useReviews } from '../shared/service';
import { Go } from '../shared/UI';
import { pathOf } from '../shared/use-ask';

type Target = { list: string; detail: (id: string) => string };
const byKind = (id: string) => pathOf(kindOf(id) ?? 'product') + id;
const panels: Record<string, Target> = {
  'Recent product reviews': { list: 'products', detail: byKind },
  'Recent seller feedback': { list: 'sellers', detail: byKind },
  'Pending moderation': { list: 'moderation?view=Waiting', detail: byKind },
  'Reported reviews': { list: 'reported?waiting=Yes', detail: (id) => 'reported/' + id },
  'Unanswered reviews': { list: 'replies?unanswered=Yes', detail: byKind },
  'Products with low ratings': {
    list: 'reports?report=Low-rated Products Report',
    detail: (id) => 'products?productId=' + id,
  },
  'Top-rated products': {
    list: 'reports?report=Product Rating Distribution Report',
    detail: (id) => 'products?productId=' + id,
  },
  'Recent review activities': { list: 'moderation', detail: byKind },
};
const charts: Chart[] = [
  'Review submissions',
  'Rating distribution',
  'Product rating trend',
  'Category average rating',
  'Seller rating distribution',
  'Delivery partner feedback',
  'Moderation status',
  'Report reasons',
].map((title) => ({ title, series: one }));

export default function Overview() {
  const [selection, select] = useState({ preset: 'last30' as RangePreset, range: recent() });
  const q = useReviews('overview', selection.range);
  const d = q.data;
  const range = new URLSearchParams(selection.range).toString();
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
    link.download = 'reviews-overview.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    toast.success('Reviews overview downloaded');
  }
  return (
    <Page
      title="Reviews & ratings overview"
      description="Customer feedback from this browser's demonstration records. Public figures use approved and published reviews only."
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
            aria-label="Refresh reviews overview"
            disabled={q.isFetching}
            onClick={() => void q.refetch()}
          >
            <RefreshCw className={q.isFetching ? 'spin' : undefined} />
          </Button>
          <Button permission="reviews.export" variant="outline" disabled={!d} onClick={download}>
            Export CSV
          </Button>
          <Go to="products/create" variant="default">
            Mock review submission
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
            Submissions, reports and activity use their own dates in the selected period. An average
            needs published ratings. Where there are none, the card says so instead of showing a
            number.
          </p>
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
                <Go to={to.list + (to.list.includes('?') ? '&' : '?') + range}>View all</Go>
              </Panel>
            ))}
          </div>
        </>
      )}
    </Page>
  );
}
