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
import { Go } from '../shared/components/Go';
import { useCmsList } from '../shared/services/cms-service';
import { root } from '../shared/types/domain';

const links: Record<string, string> = {
  'Homepage Configuration Summary': 'homepage',
  'Recently Updated Content': 'pages',
  'Active Promotional Banners': 'banners',
  'Upcoming Publishing Schedules': 'publishing',
  'Expiring Promotional Content': 'banners',
  'Recent Media Uploads': 'media',
  'Content With Missing References': 'publishing?tab=Content%20checks',
  'SEO Issues': 'seo',
  'Recent CMS Activities': 'publishing?tab=Activity',
};
const charts: Chart[] = [
  'Content publishing trends',
  'Content status distribution',
  'Media type distribution',
  'Content by module',
].map((title) => ({ title, series: one }));
const target = (path: string, id: string) =>
  path === 'homepage' || path === 'footer'
    ? path
    : path === 'publishing'
      ? 'publishing/' + id
      : path === 'media'
        ? 'media/' + id
        : path === 'seo' || path === 'activity'
          ? path
          : path + '/' + id + (['banners', 'pages', 'blogs'].includes(path) ? '' : '/edit');
export default function Overview() {
  const [selection, select] = useState({ preset: 'last30' as RangePreset, range: recent() });
  const q = useCmsList('analytics', selection.range);
  const d = q.data;
  function download() {
    if (!d) return;
    const link = document.createElement('a');
    link.href = URL.createObjectURL(
      new Blob(['\ufeff', encodeCsv(d.rows)], { type: 'text/csv;charset=utf-8' }),
    );
    link.download = 'cms-overview.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    toast.success('CMS overview downloaded');
  }
  return (
    <Page
      title="Banners & CMS overview"
      description="Content for the future Customer Website. Impressions, clicks and conversions are not shown, because no storefront exists yet."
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
            aria-label="Refresh CMS overview"
            disabled={q.isFetching}
            onClick={() => void q.refetch()}
          >
            <RefreshCw className={q.isFetching ? 'spin' : undefined} />
          </Button>
          <Button variant="outline" disabled={!d} onClick={download}>
            Export CSV
          </Button>
          <Go to="homepage" variant="default">
            Homepage builder
          </Go>
        </>
      }
    >
      {!d || q.error ? (
        <Wait query={q} />
      ) : (
        <>
          <Metrics data={d.summary} />
          <ChartGrid charts={charts} data={d.charts} />
          <div className="cu-pair">
            {Object.entries(links).map(([name, to]) => (
              <Panel key={name} title={name}>
                {d.panels[name]?.map((r) => (
                  <div className="cu-line justify-between" key={r.id}>
                    <Link
                      className="underline"
                      to={root + target(String(r.context?.path ?? ''), r.id)}
                    >
                      {r.values.Record}
                    </Link>
                    <span>{r.values.Detail}</span>
                  </div>
                ))}
                {!d.panels[name]?.length && <p>Nothing to show.</p>}
                <Go to={to}>View all</Go>
              </Panel>
            ))}
          </div>
        </>
      )}
    </Page>
  );
}
