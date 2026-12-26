import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Page, Panel } from '@/modules/admin/customers/shared/UI';
import { ServerList, type ListColumn } from '../../components/ServerList';
import { root } from '../../constants';
import { useAction, useSaved } from '../../hooks/use-analytics';
import { analytics, type ListQuery } from '../../services/analytics-api';
import type { SavedReport } from '../../types';
import { when } from '../../utils/saved';

export default function CustomReports() {
  const [query, setQuery] = useState<ListQuery>({
    type: 'Custom',
    sort: 'updatedAt',
    direction: 'desc',
  });
  const q = useSaved({ ...query, type: 'Custom' });
  const dup = useAction((id: string) => analytics.savedOp(id, 'duplicate'), 'Report duplicated.');
  const columns: ListColumn<SavedReport>[] = [
    {
      key: 'name',
      label: 'Report',
      sort: 'name',
      render: (r) => (
        <Link className="cu-link" to={root + 'custom/' + r.id}>
          {r.name}
        </Link>
      ),
    },
    { key: 'dataset', label: 'Data source', render: (r) => r.dataset },
    { key: 'metrics', label: 'Metrics', render: (r) => r.config?.metrics.length ?? 0 },
    { key: 'viz', label: 'Shown as', render: (r) => r.config?.visualization ?? '' },
    { key: 'updatedAt', label: 'Updated', sort: 'updatedAt', render: (r) => when(r.updatedAt) },
  ];
  return (
    <Page
      title="Custom Reports"
      description="Build a report from the data sources, dimensions and metrics that the platform defines. Reports you save are listed here."
      actions={
        <Button asChild>
          <Link to={root + 'custom/create'}>Create custom report</Link>
        </Button>
      }
    >
      <Panel title="How it works">
        <p>
          Choose a data source, the dimensions to group by, the metrics to count, then filters and a
          chart. Only the metrics and dimensions of the chosen source can be combined, so a report
          cannot ask for something the data cannot give. No code or query is entered.
        </p>
      </Panel>
      <ServerList
        data={q.data}
        error={q.error}
        fetching={q.isFetching}
        refetch={() => void q.refetch()}
        query={query}
        setQuery={setQuery}
        rowKey={(r) => r.id}
        columns={columns}
        placeholder="Report name"
        empty={{
          title: 'No custom reports yet',
          description: 'Create one to see it here.',
          action: (
            <Button asChild>
              <Link to={root + 'custom/create'}>Create custom report</Link>
            </Button>
          ),
        }}
        actions={(r) => ({
          'View report': root + 'custom/' + r.id,
          'Edit report': root + 'custom/' + r.id + '/edit',
          'Duplicate report': () => dup.mutate(r.id),
          'Schedule report': root + 'scheduled/create?report=' + r.id,
        })}
      />
    </Page>
  );
}
