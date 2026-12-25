import { ArrowDown, ArrowDownUp, ArrowUp, ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { StatusBadge } from '@/components/common/StatusBadge';
import { EmptyState } from '@/components/feedback/States';
import { FilterDropdown } from '@/components/forms/FilterDropdown';
import { Button } from '@/components/ui/button';
import { formatDate, formatNumber } from '@/utils/format';
import { BrandActions } from './BrandActions';
import { BrandLogo, BrandName, BrandStatus } from './BrandIdentity';
import type { Brand, BrandAction, BrandList, BrandListRequest, BrandSort } from '../types';

const columns: { label: string; sort?: BrandSort }[] = [
  { label: 'Logo' },
  { label: 'Brand name', sort: 'name' },
  { label: 'Code', sort: 'code' },
  { label: 'Associated categories', sort: 'categoryNames' },
  { label: 'Country of origin', sort: 'country' },
  { label: 'Products', sort: 'totalProducts' },
  { label: 'Featured', sort: 'featured' },
  { label: 'Status', sort: 'active' },
  { label: 'Last updated', sort: 'updatedAt' },
  { label: 'Actions' },
];

function BrandCheckbox({
  checked,
  partial,
  label,
  change,
}: {
  checked: boolean;
  partial?: boolean;
  label: string;
  change: (checked: boolean) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (input.current) input.current.indeterminate = Boolean(partial);
  }, [partial]);
  return (
    <input
      ref={input}
      type="checkbox"
      checked={checked}
      aria-label={label}
      onChange={(event) => change(event.target.checked)}
    />
  );
}

export function BrandDirectory({
  data,
  view,
  request,
  selection,
  change,
  select,
  action,
}: {
  data: BrandList;
  view: 'table' | 'grid';
  request: BrandListRequest;
  selection: Set<string>;
  change: (changes: Partial<BrandListRequest>) => void;
  select: (ids: string[], checked: boolean) => void;
  action: (brand: Brand, action: BrandAction, trigger: HTMLElement | null) => void;
}) {
  if (!data.items.length)
    return <EmptyState title="No brands found" description="Adjust your filters or add a brand." />;
  const ids = data.items.map(({ id }) => id);
  const selected = ids.filter((id) => selection.has(id)).length;
  const pageCheck = (
    <BrandCheckbox
      checked={selected === ids.length}
      partial={selected > 0 && selected < ids.length}
      label="Select all brands on this page"
      change={(checked) => select(ids, checked)}
    />
  );
  const check = (brand: Brand) => (
    <BrandCheckbox
      checked={selection.has(brand.id)}
      label={'Select ' + brand.name}
      change={(checked) => select([brand.id], checked)}
    />
  );
  const menu = (brand: Brand) => (
    <BrandActions
      brand={brand}
      onAction={(operation, trigger) => action(brand, operation, trigger)}
    />
  );
  const offset = (data.page - 1) * data.pageSize;

  return (
    <>
      {view === 'table' ? (
        <div className="table-scroll" role="region" tabIndex={0} aria-label="Brand table">
          <table className="data-table brand-table">
            <thead>
              <tr>
                <th scope="col">{pageCheck}</th>
                {columns.map(({ label, sort }) => {
                  const active = sort && sort === request.sort;
                  const Icon = active
                    ? request.direction === 'asc'
                      ? ArrowUp
                      : ArrowDown
                    : ArrowDownUp;
                  return (
                    <th
                      key={label}
                      scope="col"
                      aria-sort={
                        active
                          ? request.direction === 'asc'
                            ? 'ascending'
                            : 'descending'
                          : undefined
                      }
                    >
                      {sort ? (
                        <button
                          type="button"
                          className="column-sort"
                          onClick={() =>
                            change({
                              sort,
                              page: 1,
                              direction: active && request.direction === 'asc' ? 'desc' : 'asc',
                            })
                          }
                        >
                          {label}
                          <Icon />
                        </button>
                      ) : (
                        label
                      )}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {data.items.map((brand) => (
                <tr key={brand.id}>
                  <td>{check(brand)}</td>
                  <td>
                    <BrandLogo brand={brand} />
                  </td>
                  <td>
                    <BrandName brand={brand} />
                  </td>
                  <td>{brand.code || '—'}</td>
                  <td className="brand-table-categories" title={brand.categoryNames || undefined}>
                    {brand.categoryNames || '—'}
                  </td>
                  <td>{brand.country || '—'}</td>
                  <td>{formatNumber(brand.totalProducts)}</td>
                  <td>{brand.featured ? <StatusBadge status="Featured" /> : '—'}</td>
                  <td>
                    <StatusBadge status={brand.active ? 'Active' : 'Inactive'} />
                  </td>
                  <td>{formatDate(brand.updatedAt)}</td>
                  <td>{menu(brand)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="brand-grid-wrap">
          <label className="brand-page-select">{pageCheck} Select this page</label>
          <ul className="brand-card-grid" aria-label="Brand cards">
            {data.items.map((brand) => (
              <li className="brand-card surface" key={brand.id}>
                <div className="brand-card-top">
                  <BrandLogo brand={brand} className="brand-card-logo" />
                  <div className="brand-card-name">
                    <BrandName brand={brand} />
                    <span className="muted">{brand.country || 'Country unspecified'}</span>
                  </div>
                  {check(brand)}
                  {menu(brand)}
                </div>
                <div className="brand-chips">
                  {brand.categories.length ? (
                    brand.categories.map(({ id, name }) => (
                      <span className="brand-chip" key={id}>
                        {name}
                      </span>
                    ))
                  ) : (
                    <span className="muted">No associated categories</span>
                  )}
                </div>
                <div className="brand-card-footer">
                  <span>
                    {formatNumber(brand.totalProducts)}{' '}
                    {brand.totalProducts === 1 ? 'product' : 'products'}
                  </span>
                  <BrandStatus brand={brand} />
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="table-pagination">
        <span aria-live="polite">
          {formatNumber(offset + 1)}–{formatNumber(offset + data.items.length)} of{' '}
          {formatNumber(data.total)} brands
        </span>
        <div>
          <FilterDropdown
            aria-label="Brands per page"
            value={request.pageSize}
            onChange={(event) => change({ pageSize: Number(event.target.value), page: 1 })}
          >
            {[5, 10, 25].map((size) => (
              <option key={size} value={size}>
                {size} per page
              </option>
            ))}
          </FilterDropdown>
          <Button
            variant="outline"
            size="icon"
            aria-label="Previous brand page"
            disabled={data.page === 1}
            onClick={() => change({ page: data.page - 1 })}
          >
            <ChevronLeft />
          </Button>
          <Button
            variant="outline"
            size="icon"
            aria-label="Next brand page"
            disabled={data.page >= Math.ceil(data.total / data.pageSize)}
            onClick={() => change({ page: data.page + 1 })}
          >
            <ChevronRight />
          </Button>
        </div>
      </div>
    </>
  );
}
