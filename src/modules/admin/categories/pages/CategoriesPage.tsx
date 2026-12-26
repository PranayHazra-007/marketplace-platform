import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  CircleOff,
  Download,
  Folder,
  FolderTree,
  GitBranch,
  Plus,
  RefreshCw,
  Table2,
} from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common/PageHeader';
import { ErrorState, LoadingSkeleton } from '@/components/feedback/States';
import { FilterDropdown } from '@/components/forms/FilterDropdown';
import { SearchInput } from '@/components/forms/SearchInput';
import { Button } from '@/components/ui/button';
import { formatNumber } from '@/utils/format';
import { CategoryActionDialog, type PendingCategoryAction } from '../components/CategoryActions';
import { CategoryTable } from '../components/CategoryTable';
import { CategoryTree } from '../components/CategoryTree';
import { categoriesPath } from '../constants';
import { categoriesKey, queryCategories } from '../hooks/use-categories';
import type { CategoryListRequest } from '../types';
import { exportCategories } from '../utils/export';

const metrics = [
  ['total', 'Total categories', Folder, 'blue'],
  ['roots', 'Root categories', FolderTree, 'violet'],
  ['subcategories', 'Subcategories', GitBranch, 'teal'],
  ['active', 'Active categories', CheckCircle2, 'green'],
  ['inactive', 'Inactive categories', CircleOff, 'amber'],
] as const;

export default function CategoriesPage() {
  const client = useQueryClient();
  const [view, setView] = useState<'table' | 'tree'>('table');
  const [request, setRequest] = useState<CategoryListRequest>({
    search: '',
    status: 'all',
    parent: '',
    featured: 'all',
    page: 1,
    pageSize: 10,
    sort: 'displayOrder',
    direction: 'asc',
  });
  const [selection, setSelection] = useState<Set<string>>(new Set());
  const [pending, setPending] = useState<PendingCategoryAction | null>(null);
  const [exporting, setExporting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const summary = useQuery(queryCategories.summary());
  const tree = useQuery(queryCategories.tree());
  const list = useQuery({ ...queryCategories.list(request), enabled: view === 'table' });

  function update(changes: Partial<CategoryListRequest>, clear = false) {
    setRequest((old) => ({ ...old, ...changes }));
    if (clear) setSelection(new Set());
  }

  async function refresh() {
    setRefreshing(true);
    try {
      await client.refetchQueries(
        { queryKey: categoriesKey, type: 'active' },
        { throwOnError: true },
      );
      setSelection(new Set());
      toast.success('Categories refreshed');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to refresh categories.');
    } finally {
      setRefreshing(false);
    }
  }

  async function exportCsv() {
    setExporting(true);
    try {
      await exportCategories(request);
      toast.success('Category report downloaded');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to export categories.');
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="category-page">
      <PageHeader
        title="Categories"
        description="Organize the marketplace catalog and manage category visibility."
      >
        <Button
          variant="outline"
          size="icon"
          aria-label="Refresh categories"
          disabled={refreshing}
          onClick={() => void refresh()}
        >
          <RefreshCw className={refreshing ? 'spin' : undefined} />
        </Button>
        <Button permission="catalog.categories.export" variant="outline" disabled={exporting} onClick={() => void exportCsv()}>
          <Download /> {exporting ? 'Exporting…' : 'Export CSV'}
        </Button>
        <Button asChild>
          <Link to={categoriesPath + '/create'}>
            <Plus /> Create category
          </Link>
        </Button>
      </PageHeader>
      {summary.isError ? (
        <div className="surface">
          <ErrorState message={summary.error.message} onRetry={() => void summary.refetch()} />
        </div>
      ) : (
        <section className="category-metrics" aria-label="Category summary">
          {metrics.map(([key, label, Icon, tone]) =>
            summary.data ? (
              <article className="surface stat-card" key={key}>
                <div className="stat-top">
                  <span className={'stat-icon tone-' + tone}>
                    <Icon />
                  </span>
                  <h2>{label}</h2>
                </div>
                <div className="stat-value">{formatNumber(summary.data[key])}</div>
              </article>
            ) : (
              <LoadingSkeleton
                key={key}
                className="surface category-stat-loading"
                label={'Loading ' + label.toLowerCase()}
              />
            ),
          )}
        </section>
      )}
      <section className="surface dashboard-panel" aria-labelledby="category-directory">
        <div className="panel-heading category-directory-heading">
          <div>
            <h2 id="category-directory">Category directory</h2>
            <p>Browse, filter, and update your catalog hierarchy.</p>
          </div>
          <div className="category-view-controls" aria-label="Category view" role="group">
            <Button
              size="sm"
              variant={view === 'table' ? 'default' : 'outline'}
              aria-pressed={view === 'table'}
              onClick={() => setView('table')}
            >
              <Table2 /> Table view
            </Button>
            <Button
              size="sm"
              variant={view === 'tree' ? 'default' : 'outline'}
              aria-pressed={view === 'tree'}
              onClick={() => setView('tree')}
            >
              <FolderTree /> Tree view
            </Button>
          </div>
        </div>
        <div className="table-toolbar category-filters">
          <SearchInput
            aria-label="Search categories"
            placeholder="Search name or slug…"
            value={request.search}
            maxLength={120}
            onChange={(event) => update({ search: event.target.value, page: 1 }, true)}
          />
          <div className="table-filters">
            <FilterDropdown
              aria-label="Filter category status"
              value={request.status}
              onChange={(event) =>
                update(
                  { status: event.target.value as CategoryListRequest['status'], page: 1 },
                  true,
                )
              }
            >
              <option value="all">All statuses</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </FilterDropdown>
            <FilterDropdown
              aria-label="Filter parent category"
              value={request.parent}
              disabled={tree.isPending || tree.isError}
              onChange={(event) => update({ parent: event.target.value, page: 1 }, true)}
            >
              <option value="">All parents</option>
              <option value=":root">Root categories</option>
              {tree.data?.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.path.map(({ name }) => name).join(' / ')}
                </option>
              ))}
            </FilterDropdown>
            <FilterDropdown
              aria-label="Filter featured categories"
              value={request.featured}
              onChange={(event) =>
                update(
                  { featured: event.target.value as CategoryListRequest['featured'], page: 1 },
                  true,
                )
              }
            >
              <option value="all">All categories</option>
              <option value="yes">Featured</option>
              <option value="no">Not featured</option>
            </FilterDropdown>
          </div>
        </div>
        {view === 'table' && selection.size > 0 && (
          <div className="category-bulk">
            <strong>{selection.size} selected</strong>
            {(['activate', 'deactivate', 'delete'] as const).map((action) => (
              <Button
                key={action}
                variant={action === 'delete' ? 'destructive' : 'outline'}
                size="sm"
                onClick={(event) =>
                  setPending({
                    action,
                    ids: [...selection],
                    label: selection.size + ' selected categories',
                    trigger: event.currentTarget,
                  })
                }
              >
                {action === 'delete'
                  ? 'Delete selected'
                  : action === 'activate'
                    ? 'Activate selected'
                    : 'Deactivate selected'}
              </Button>
            ))}
            <Button size="sm" variant="ghost" onClick={() => setSelection(new Set())}>
              Clear selection
            </Button>
          </div>
        )}
        {view === 'table' ? (
          list.isPending ? (
            <LoadingSkeleton label="Loading category table" className="table-loading" />
          ) : list.isError ? (
            <ErrorState message={list.error.message} onRetry={() => void list.refetch()} />
          ) : (
            <CategoryTable
              data={list.data}
              request={request}
              selection={selection}
              onChange={update}
              onSelect={(ids, checked) =>
                setSelection((old) => {
                  const next = new Set(old);
                  ids.forEach((id) => {
                    if (checked) next.add(id);
                    else next.delete(id);
                  });
                  return next;
                })
              }
              onAction={(item, action, trigger) =>
                setPending({ ids: [item.id], action, label: item.name, trigger })
              }
            />
          )
        ) : tree.isPending ? (
          <LoadingSkeleton label="Loading category tree" />
        ) : tree.isError ? (
          <ErrorState message={tree.error.message} onRetry={() => void tree.refetch()} />
        ) : (
          <CategoryTree items={tree.data} filters={request} />
        )}
        {view === 'table' && tree.isError && (
          <ErrorState message={tree.error.message} onRetry={() => void tree.refetch()} />
        )}
      </section>
      <CategoryActionDialog
        pending={pending}
        onClose={() => setPending(null)}
        onSuccess={() => setSelection(new Set())}
      />
    </div>
  );
}
