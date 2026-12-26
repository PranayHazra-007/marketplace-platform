import type { ReactNode } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/components/feedback/States';
import { Menu, Modal, Panel, type Actions } from '@/modules/admin/customers/shared/UI';
import type { ListQuery, Page } from '../services/analytics-api';
import '../reports.css';

export type ListColumn<T> = {
  key: string;
  label: string;
  sort?: string;
  render: (row: T) => ReactNode;
};
type Props<T> = {
  data?: Page<T>;
  error: Error | null;
  fetching: boolean;
  refetch: () => void;
  columns: ListColumn<T>[];
  rowKey: (r: T) => string;
  query: ListQuery;
  setQuery: (q: ListQuery) => void;
  actions: (r: T) => Actions;
  filters?: ReactNode;
  placeholder?: string;
  empty: { title: string; description: string; action?: ReactNode };
};
/** A list whose search, sort and page are decided by the (mock) server. */
export function ServerList<T>({
  data,
  error,
  fetching,
  refetch,
  columns,
  rowKey,
  query,
  setQuery,
  actions,
  filters,
  placeholder = 'Search',
  empty,
}: Props<T>) {
  const page = Number(query.page || 1);
  const sort = String(query.sort ?? '');
  const asc = query.direction === 'asc';
  const change = (patch: ListQuery) => setQuery({ ...query, page: 1, ...patch });
  return (
    <Panel>
      <div className="cu-line">
        <label className="cu-search">
          Search
          <input
            type="search"
            placeholder={placeholder}
            value={String(query.search ?? '')}
            onChange={(e) => change({ search: e.target.value })}
          />
        </label>
        {filters}
        <Button variant="outline" size="icon" aria-label="Refresh" onClick={refetch}>
          <RefreshCw className={fetching ? 'ra-spin' : undefined} />
        </Button>
        {(query.search || filters) &&
          Object.keys(query).some(
            (k) =>
              !['page', 'sort', 'direction', 'pageSize'].includes(k) &&
              query[k] !== undefined &&
              query[k] !== '' &&
              query[k] !== 'all' &&
              query[k] !== false,
          ) && (
            <Button variant="ghost" onClick={() => setQuery({})}>
              Reset
            </Button>
          )}
      </div>
      {error && !data ? (
        <ErrorState message={error.message} onRetry={refetch} />
      ) : !data ? (
        <LoadingSkeleton className="surface stat-skeleton" />
      ) : !data.items.length ? (
        <>
          <EmptyState title={empty.title} description={empty.description} />
          {empty.action}
        </>
      ) : (
        <>
          <div className="cu-scroll" aria-busy={fetching}>
            <table>
              <thead>
                <tr>
                  {columns.map((c) => {
                    const Icon =
                      !c.sort || sort !== c.sort ? ArrowUpDown : asc ? ArrowUp : ArrowDown;
                    return (
                      <th
                        key={c.key}
                        aria-sort={
                          c.sort && sort === c.sort ? (asc ? 'ascending' : 'descending') : 'none'
                        }
                      >
                        {c.sort ? (
                          <button
                            type="button"
                            onClick={() =>
                              change({
                                sort: c.sort,
                                direction:
                                  sort === c.sort && !asc
                                    ? 'asc'
                                    : sort === c.sort
                                      ? 'desc'
                                      : 'asc',
                              })
                            }
                          >
                            {c.label}
                            <Icon size={14} aria-hidden />
                          </button>
                        ) : (
                          c.label
                        )}
                      </th>
                    );
                  })}
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((r) => (
                  <tr key={rowKey(r)}>
                    {columns.map((c) => (
                      <td key={c.key}>{c.render(r)}</td>
                    ))}
                    <td>
                      <Menu actions={actions(r)} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="cu-line">
            <span>
              {data.total.toLocaleString('en-IN')} records · Page {page} of{' '}
              {Math.max(1, Math.ceil(data.total / data.pageSize))}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setQuery({ ...query, page: page - 1 })}
            >
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page * data.pageSize >= data.total}
              onClick={() => setQuery({ ...query, page: page + 1 })}
            >
              Next
            </Button>
          </div>
        </>
      )}
    </Panel>
  );
}
/** A question before something that cannot be undone. */
export function Confirm({
  title,
  text,
  label,
  pending,
  onConfirm,
  close,
}: {
  title: string;
  text: string;
  label: string;
  pending?: boolean;
  onConfirm: () => void;
  close: () => void;
}) {
  return (
    <Modal title={title} close={close}>
      <p style={{ whiteSpace: 'pre-line' }}>{text}</p>
      <div className="cu-line">
        <Button variant="outline" onClick={close}>
          Cancel
        </Button>
        <Button variant="destructive" disabled={pending} onClick={onConfirm}>
          {pending ? 'Working…' : label}
        </Button>
      </div>
    </Modal>
  );
}
