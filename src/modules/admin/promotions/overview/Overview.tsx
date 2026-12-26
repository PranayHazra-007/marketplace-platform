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
import { usePromotions } from '../shared/service';
import { Go } from '../shared/UI';

const panels: Record<string, string> = {
  'Active Promotions': 'promotions?status=Active',
  'Upcoming Campaigns': 'campaigns?tab=List',
  'Expiring Coupons': 'coupons?status=Active',
  'Running Flash Sales': 'flash-sales?status=Active',
  'High-performing Coupons': 'reports?report=Coupon usage',
  'Nearly Exhausted Usage Limits': 'promotions?near=Usage',
  'Promotions Near Budget Limits': 'promotions?near=Budget',
  'Recent Redemption Activity': 'usage-history',
};
const charts: Chart[] = [
  'Coupon redemption trend',
  'Discount expense trend (INR)',
  'Promotion type distribution',
  'Campaign discount (INR)',
  'Category discount (INR)',
  'Seller discount (INR)',
  'Customer group redemptions',
  'Budget used (%)',
].map((title) => ({ title, series: one }));
export default function Overview() {
  const [selection, select] = useState({ preset: 'last30' as RangePreset, range: recent() });
  const q = usePromotions('overview', selection.range);
  const d = q.data;
  const range = new URLSearchParams(selection.range).toString();
  function download() {
    if (!d) return;
    const link = document.createElement('a');
    link.href = URL.createObjectURL(
      new Blob(['\ufeff', encodeCsv(d.rows)], { type: 'text/csv;charset=utf-8' }),
    );
    link.download = 'promotions-overview.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    toast.success('Promotion overview downloaded');
  }
  return (
    <Page
      title="Coupons & discounts overview"
      description="Simulated promotions. Assisted order value is the value of orders that used a promotion, not extra revenue."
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
            aria-label="Refresh promotion overview"
            disabled={q.isFetching}
            onClick={() => void q.refetch()}
          >
            <RefreshCw className={q.isFetching ? 'spin' : undefined} />
          </Button>
          <Button permission="promotions.export" variant="outline" disabled={!d} onClick={download}>
            Export CSV
          </Button>
          <Go to="overview/simulator" variant="default">
            Promotion simulator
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
            Figures use the period for redemptions, and the current time for status, budgets and
            limits.
          </p>
          <ChartGrid charts={charts} data={d.charts} />
          <div className="cu-pair">
            {Object.entries(panels).map(([name, to]) => (
              <Panel key={name} title={name}>
                {d.panels[name]?.map((r) => (
                  <div className="cu-line justify-between" key={r.id}>
                    <Link
                      className="underline"
                      to={
                        root +
                        (r.context?.view ? r.context.view + '/' + r.id : 'usage-history/' + r.id)
                      }
                    >
                      {r.values.Record}
                    </Link>
                    <span>{r.values.Detail}</span>
                  </div>
                ))}
                {!d.panels[name]?.length && <p>Nothing to show.</p>}
                <Go to={to + (to.includes('?') ? '&' : '?') + range}>View all</Go>
              </Panel>
            ))}
          </div>
        </>
      )}
    </Page>
  );
}
