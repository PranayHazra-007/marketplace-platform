import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Badge,
  CheckCircle2,
  CircleOff,
  Download,
  LayoutGrid,
  Package,
  Plus,
  RefreshCw,
  Star,
  Table2,
} from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common/PageHeader';
import { ErrorState, LoadingSkeleton } from '@/components/feedback/States';
import { SearchInput } from '@/components/forms/SearchInput';
import { FilterDropdown } from '@/components/forms/FilterDropdown';
import { Button } from '@/components/ui/button';
import { queryCategories } from '@/modules/admin/categories/hooks/use-categories';
import { usePreferences } from '@/stores/preferences';
import { formatNumber } from '@/utils/format';
import { BrandActionDialog, type PendingBrandAction } from '../components/BrandActions';
import { BrandDirectory } from '../components/BrandDirectory';
import { brandActionLabels, brandActions, brandsPath, brandSorts } from '../constants';
import { brandsKey, queryBrands } from '../hooks/use-brands';
import type { BrandListRequest, BrandSort } from '../types';
import { initialBrandList } from '../utils/brands';
import { exportBrands } from '../utils/export';

const metrics = [
  ['total', 'Total brands', Badge, 'blue'],
  ['active', 'Active brands', CheckCircle2, 'green'],
  ['inactive', 'Inactive brands', CircleOff, 'amber'],
  ['featured', 'Featured brands', Star, 'violet'],
  ['withProducts', 'Brands with products', Package, 'teal'],
] as const;
const sortLabels: Record<BrandSort, string> = {
  name: 'Brand name',
  code: 'Code',
  categoryNames: 'Categories',
  country: 'Country',
  totalProducts: 'Product count',
  displayOrder: 'Display order',
  featured: 'Featured',
  active: 'Status',
  updatedAt: 'Last updated',
};

export default function BrandsPage() {
  const client = useQueryClient();
  const view = usePreferences((store) => store.brandView);
  const setView = usePreferences((store) => store.setBrandView);
  const [request, setRequest] = useState(initialBrandList);
  const [selection, setSelection] = useState<Set<string>>(new Set());
  const [pending, setPending] = useState<PendingBrandAction | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [exporting, setExporting] = useState(false);
  const summary = useQuery(queryBrands.summary());
  const list = useQuery(queryBrands.list(request));
  const categories = useQuery(queryCategories.tree());

  function update(changes: Partial<BrandListRequest>, filter = false) {
    setRequest((value) => ({ ...value, ...changes, ...(filter ? { page: 1 } : {}) }));
    if (filter) setSelection(new Set());
  }

  async function refresh() {
    setRefreshing(true);
    try {
      await Promise.all([
        client.refetchQueries({ queryKey: brandsKey, type: 'active' }, { throwOnError: true }),
        categories.refetch({ throwOnError: true }),
      ]);
      setSelection(new Set());
      toast.success('Brands refreshed');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to refresh brands.');
    } finally {
      setRefreshing(false);
    }
  }

  async function download() {
    setExporting(true);
    try {
      await exportBrands(request);
      toast.success('Brand report downloaded');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to export brands.');
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="brand-page">
      <PageHeader
        title="Brands"
        description="Manage brand profiles, category associations, and storefront placement."
      >
        <Button
          variant="outline"
          size="icon"
          aria-label="Refresh brands"
          disabled={refreshing}
          onClick={() => void refresh()}
        >
          <RefreshCw className={refreshing ? 'spin' : undefined} />
        </Button>
        <Button permission="catalog.brands.export" variant="outline" disabled={exporting} onClick={() => void download()}>
          <Download /> {exporting ? 'Exporting…' : 'Export CSV'}
        </Button>
        <Button asChild>
          <Link to={brandsPath + '/create'}>
            <Plus /> Add brand
          </Link>
        </Button>
      </PageHeader>
      {summary.isError ? (
        <div className="surface">
          <ErrorState message={summary.error.message} onRetry={() => void summary.refetch()} />
        </div>
      ) : (
        <section className="brand-metrics" aria-label="Brand summary">
          {metrics.map(([id, label, Icon, tone]) =>
            summary.data ? (
              <article key={id} className="surface stat-card">
                <div className="stat-top">
                  <span className={'stat-icon tone-' + tone}>
                    <Icon />
                  </span>
                  <h2>{label}</h2>
                </div>
                <div className="stat-value">{formatNumber(summary.data[id])}</div>
              </article>
            ) : (
              <LoadingSkeleton
                key={id}
                className="surface"
                label={'Loading ' + label.toLowerCase()}
              />
            ),
          )}
        </section>
      )}
      <section className="surface dashboard-panel" aria-labelledby="brand-directory">
        <div className="panel-heading brand-directory-heading">
          <div>
            <h2 id="brand-directory">Brand directory</h2>
            <p>Browse and update marketplace brands.</p>
          </div>
          <div className="brand-inline" role="group" aria-label="Brand view">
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
              variant={view === 'grid' ? 'default' : 'outline'}
              aria-pressed={view === 'grid'}
              onClick={() => setView('grid')}
            >
              <LayoutGrid /> Grid view
            </Button>
          </div>
        </div>
        <div className="table-toolbar brand-filters">
          <SearchInput
            aria-label="Search brands"
            placeholder="Search name, code, or slug…"
            maxLength={120}
            value={request.search}
            onChange={(event) => update({ search: event.target.value }, true)}
          />
          <div className="table-filters">
            <FilterDropdown
              aria-label="Filter brand status"
              value={request.status}
              onChange={(event) =>
                update({ status: event.target.value as BrandListRequest['status'] }, true)
              }
            >
              <option value="all">All statuses</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </FilterDropdown>
            <FilterDropdown
              aria-label="Filter brand category"
              value={request.category}
              disabled={!categories.data}
              onChange={(event) => update({ category: event.target.value }, true)}
            >
              <option value="">All categories</option>
              {categories.data?.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.path.map(({ name }) => name).join(' / ')}
                </option>
              ))}
            </FilterDropdown>
            <FilterDropdown
              aria-label="Filter featured brands"
              value={request.featured}
              onChange={(event) =>
                update({ featured: event.target.value as BrandListRequest['featured'] }, true)
              }
            >
              <option value="all">Featured status</option>
              <option value="yes">Featured</option>
              <option value="no">Not featured</option>
            </FilterDropdown>
            <FilterDropdown
              aria-label="Filter country of origin"
              value={request.country}
              disabled={!summary.data}
              onChange={(event) => update({ country: event.target.value }, true)}
            >
              <option value="">All countries</option>
              {summary.data?.countries.map((country) => (
                <option key={country} value={country}>
                  {country}
                </option>
              ))}
              {request.country && !summary.data?.countries.includes(request.country) && (
                <option value={request.country}>{request.country}</option>
              )}
            </FilterDropdown>
            <FilterDropdown
              aria-label="Sort brands"
              value={request.sort}
              onChange={(event) => update({ sort: event.target.value as BrandSort, page: 1 })}
            >
              {brandSorts.map((sort) => (
                <option key={sort} value={sort}>
                  {sortLabels[sort]}
                </option>
              ))}
            </FilterDropdown>
            <FilterDropdown
              aria-label="Brand sort direction"
              value={request.direction}
              onChange={(event) =>
                update({ direction: event.target.value === 'asc' ? 'asc' : 'desc', page: 1 })
              }
            >
              <option value="asc">Ascending</option>
              <option value="desc">Descending</option>
            </FilterDropdown>
          </div>
        </div>
        {categories.isError && (
          <ErrorState
            message={categories.error.message}
            onRetry={() => void categories.refetch()}
          />
        )}
        {selection.size > 0 && (
          <div className="brand-bulk">
            <strong>{selection.size} selected</strong>
            {brandActions.map((action) => (
              <Button
                key={action}
                size="sm"
                variant={action === 'delete' ? 'destructive' : 'outline'}
                onClick={(event) =>
                  setPending({
                    action,
                    ids: [...selection],
                    label: selection.size + ' selected brands',
                    trigger: event.currentTarget,
                  })
                }
              >
                {action === 'delete' ? 'Delete selected' : brandActionLabels[action]}
              </Button>
            ))}
            <Button size="sm" variant="ghost" onClick={() => setSelection(new Set())}>
              Clear selection
            </Button>
          </div>
        )}
        {list.isPending ? (
          <LoadingSkeleton label="Loading brand directory" className="table-loading" />
        ) : list.isError ? (
          <ErrorState message={list.error.message} onRetry={() => void list.refetch()} />
        ) : (
          <BrandDirectory
            data={list.data}
            request={request}
            view={view}
            selection={selection}
            change={update}
            select={(ids, checked) =>
              setSelection((prior) => {
                const next = new Set(prior);
                ids.forEach((id) => {
                  if (checked) next.add(id);
                  else next.delete(id);
                });
                return next;
              })
            }
            action={(brand, action, trigger) =>
              setPending({ label: brand.name, ids: [brand.id], action, trigger })
            }
          />
        )}
      </section>
      <BrandActionDialog
        pending={pending}
        onClose={() => setPending(null)}
        onSuccess={() => setSelection(new Set())}
      />
    </div>
  );
}
