import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Star } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Page, Select } from '@/modules/admin/customers/shared/UI';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Confirm, ServerList, type ListColumn } from '../../components/ServerList';
import { root } from '../../constants';
import { useAction, useSaved } from '../../hooks/use-analytics';
import { analytics, downloadExport, type ListQuery } from '../../services/analytics-api';
import type { SavedReport } from '../../types';
import { paramsOfSaved, pathOfSaved, when } from '../../utils/saved';
import { toast } from 'sonner';

export default function SavedReports() {
  const [query, setQuery] = useState<ListQuery>({ sort: 'updatedAt', direction: 'desc' });
  const [ask, setAsk] = useState<SavedReport | null>(null);
  const q = useSaved(query);
  const nav = useNavigate();
  const op = useAction(
    ({ id, op }: { id: string; op: string }) => analytics.savedOp(id, op),
    'Saved report updated.',
  );
  const del = useAction(
    (id: string) => analytics.savedDelete(id),
    'Saved report deleted.',
    () => setAsk(null),
  );
  async function exportOne(r: SavedReport, format: 'CSV' | 'Excel' | 'PDF') {
    try {
      const e = await analytics.createExport({
        reportId: r.id,
        name: r.name,
        kind: r.kind,
        format,
        params: paramsOfSaved(r),
        config: r.config,
      });
      if (e.status !== 'Completed') throw new Error(e.error || 'The export failed.');
      await downloadExport(e);
      toast.success(format + ' file is ready.');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'The export failed.');
    }
  }
  const archived = query.archived === true;
  const columns: ListColumn<SavedReport>[] = [
    {
      key: 'name',
      label: 'Report',
      sort: 'name',
      render: (r) => (
        <span className="cu-cell">
          {r.favorite && <Star size={14} aria-label="Favorite" fill="currentColor" />}
          <Link className="cu-link" to={pathOfSaved(r)}>
            {r.name}
          </Link>
        </span>
      ),
    },
    { key: 'type', label: 'Type', sort: 'type', render: (r) => <StatusBadge status={r.type} /> },
    { key: 'source', label: 'Source', render: (r) => r.dataset },
    { key: 'schedules', label: 'Active schedules', render: (r) => q.data?.scheduled[r.id] ?? 0 },
    { key: 'lastRunAt', label: 'Last run', sort: 'lastRunAt', render: (r) => when(r.lastRunAt) },
    { key: 'updatedAt', label: 'Updated', sort: 'updatedAt', render: (r) => when(r.updatedAt) },
  ];
  return (
    <Page
      title="Saved Reports"
      description="Reports whose settings you saved. The figures are calculated again each time you open one."
      actions={
        <Button asChild>
          <Link to={root + 'custom/create'}>Create custom report</Link>
        </Button>
      }
    >
      <ServerList
        data={q.data}
        error={q.error}
        fetching={q.isFetching}
        refetch={() => void q.refetch()}
        query={query}
        setQuery={setQuery}
        rowKey={(r) => r.id}
        columns={columns}
        placeholder="Name, description or type"
        filters={
          <>
            <Select
              title="Type"
              value={String(query.type ?? '')}
              options={['Standard', 'Custom']}
              set={(v) => setQuery({ ...query, type: v, page: 1 })}
            />
            <label className="cu-check">
              <input
                type="checkbox"
                checked={query.favorite === true}
                onChange={(e) =>
                  setQuery({ ...query, favorite: e.target.checked || undefined, page: 1 })
                }
              />
              Favorites only
            </label>
            <label className="cu-check">
              <input
                type="checkbox"
                checked={archived}
                onChange={(e) =>
                  setQuery({ ...query, archived: e.target.checked || undefined, page: 1 })
                }
              />
              Archived
            </label>
          </>
        }
        empty={{
          title: archived ? 'No archived reports' : 'No saved reports',
          description: 'Open a report, choose the filters you need and select Save report.',
        }}
        actions={(r) => ({
          'View report': pathOfSaved(r),
          'Run report': () => nav(pathOfSaved(r)),
          ...(r.archived
            ? {}
            : {
                'Edit report':
                  r.type === 'Custom' ? root + 'custom/' + r.id + '/edit' : pathOfSaved(r),
              }),
          'Duplicate report': () => op.mutate({ id: r.id, op: 'duplicate' }),
          'Export as CSV': () => void exportOne(r, 'CSV'),
          'Export as Excel': () => void exportOne(r, 'Excel'),
          'Export as PDF': () => void exportOne(r, 'PDF'),
          ...(r.archived ? {} : { 'Schedule report': root + 'scheduled/create?report=' + r.id }),
          [r.favorite ? 'Remove from favorites' : 'Add to favorites']: () =>
            op.mutate({ id: r.id, op: r.favorite ? 'unfavorite' : 'favorite' }),
          [r.archived ? 'Restore report' : 'Archive report']: () =>
            op.mutate({ id: r.id, op: r.archived ? 'restore' : 'archive' }),
          'Delete report': () => setAsk(r),
        })}
      />
      {ask && (
        <Confirm
          title="Delete saved report?"
          text={
            '"' +
            ask.name +
            '" will be deleted. Files already exported stay in Export History. This cannot be undone.'
          }
          label="Delete"
          pending={del.isPending}
          close={() => setAsk(null)}
          onConfirm={() => del.mutate(ask.id)}
        />
      )}
    </Page>
  );
}
