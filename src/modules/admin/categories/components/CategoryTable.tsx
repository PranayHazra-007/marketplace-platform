import { useId, useEffect, useRef } from 'react';
import { flexRender, getCoreRowModel, useReactTable, type ColumnDef } from '@tanstack/react-table';
import { ArrowDown, ArrowDownUp, ArrowUp, ChevronLeft, ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { StatusBadge } from '@/components/common/StatusBadge';
import { EmptyState } from '@/components/feedback/States';
import { FilterDropdown } from '@/components/forms/FilterDropdown';
import { Button } from '@/components/ui/button';
import { formatDate, formatNumber } from '@/utils/format';
import { categoriesPath, categoryPageSizes, categorySorts } from '../constants';
import type {
  Category,
  CategoryAction,
  CategoryList,
  CategoryListRequest,
  CategorySort,
} from '../types';
import { CategoryActions } from './CategoryActions';
import { CategoryMedia } from './CategoryMedia';

function SelectRows({
  checked,
  partial,
  label,
  onChange,
}: {
  checked: boolean;
  partial?: boolean;
  label: string;
  onChange: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (input.current) input.current.indeterminate = Boolean(partial);
  }, [partial]);
  return (
    <input ref={input} type="checkbox" aria-label={label} checked={checked} onChange={onChange} />
  );
}

function isSortable(value: string): value is CategorySort {
  return categorySorts.some((item) => item === value);
}

export function CategoryTable({
  data,
  request,
  selection,
  onSelect,
  onChange,
  onAction,
}: {
  data: CategoryList;
  request: CategoryListRequest;
  selection: Set<string>;
  onSelect: (ids: string[], checked: boolean) => void;
  onChange: (changes: Partial<CategoryListRequest>) => void;
  onAction: (item: Category, action: CategoryAction, trigger: HTMLElement | null) => void;
}) {
  const regionId = useId();
  const pageIds = data.items.map(({ id }) => id);
  const selected = pageIds.filter((id) => selection.has(id)).length;
  const columns: ColumnDef<Category>[] = [
    {
      id: 'selection',
      header: () => (
        <SelectRows
          checked={selected === pageIds.length && !!selected}
          partial={selected > 0 && selected < pageIds.length}
          label="Select all categories on this page"
          onChange={() => onSelect(pageIds, selected !== pageIds.length)}
        />
      ),
      cell: ({ row }) => (
        <SelectRows
          checked={selection.has(row.original.id)}
          label={'Select ' + row.original.name}
          onChange={() => onSelect([row.original.id], !selection.has(row.original.id))}
        />
      ),
    },
    {
      id: 'image',
      header: 'Image',
      cell: ({ row }) => <CategoryMedia image={row.original.image} icon={row.original.icon} />,
    },
    {
      accessorKey: 'name',
      header: 'Category name',
      cell: ({ row }) => (
        <Link className="category-link" to={categoriesPath + '/' + row.original.id}>
          {row.original.name}
        </Link>
      ),
    },
    {
      accessorKey: 'slug',
      header: 'Slug',
      cell: ({ row }) => <span className="muted">{row.original.slug}</span>,
    },
    {
      accessorKey: 'parentName',
      header: 'Parent category',
      cell: ({ row }) => row.original.parentName || '—',
    },
    { accessorKey: 'childCount', header: 'Subcategories' },
    { accessorKey: 'productCount', header: 'Products' },
    { accessorKey: 'displayOrder', header: 'Display order' },
    {
      accessorKey: 'featured',
      header: 'Featured',
      cell: ({ row }) => (row.original.featured ? <StatusBadge status="Featured" /> : '—'),
    },
    {
      accessorKey: 'active',
      header: 'Status',
      cell: ({ row }) => <StatusBadge status={row.original.active ? 'Active' : 'Inactive'} />,
    },
    {
      accessorKey: 'updatedAt',
      header: 'Last updated',
      cell: ({ row }) => formatDate(row.original.updatedAt),
    },
    {
      id: 'actions',
      header: 'Actions',
      cell: ({ row }) => (
        <CategoryActions
          item={row.original}
          onAction={(action, trigger) => onAction(row.original, action, trigger)}
        />
      ),
    },
  ];
  const table = useReactTable({
    data: data.items,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getRowId: (row) => row.id,
  });
  if (!data.items.length)
    return (
      <EmptyState
        title="No categories found"
        description="Adjust the filters or create a category."
      />
    );
  const pageCount = Math.ceil(data.total / data.pageSize);
  const offset = (data.page - 1) * data.pageSize;

  return (
    <>
      <div
        className="table-scroll"
        id={regionId}
        tabIndex={0}
        role="region"
        aria-label="Category table"
      >
        <table className="data-table category-table">
          <thead>
            {table.getHeaderGroups().map((group) => (
              <tr key={group.id}>
                {group.headers.map((header) => {
                  const id = header.column.id;
                  const sorted = id === request.sort;
                  const Icon = sorted
                    ? request.direction === 'asc'
                      ? ArrowUp
                      : ArrowDown
                    : ArrowDownUp;
                  return (
                    <th
                      key={id}
                      scope="col"
                      aria-sort={
                        sorted
                          ? request.direction === 'asc'
                            ? 'ascending'
                            : 'descending'
                          : undefined
                      }
                    >
                      {isSortable(id) ? (
                        <button
                          className="column-sort"
                          type="button"
                          onClick={() =>
                            onChange({
                              sort: id,
                              direction: sorted && request.direction === 'asc' ? 'desc' : 'asc',
                              page: 1,
                            })
                          }
                        >
                          {flexRender(header.column.columnDef.header, header.getContext())}
                          <Icon />
                        </button>
                      ) : (
                        flexRender(header.column.columnDef.header, header.getContext())
                      )}
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody>
            {table.getRowModel().rows.map((row) => (
              <tr key={row.id}>
                {row.getVisibleCells().map((cell) => (
                  <td key={cell.id}>{flexRender(cell.column.columnDef.cell, cell.getContext())}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="table-pagination">
        <span aria-live="polite">
          {formatNumber(offset + 1)}–{formatNumber(offset + data.items.length)} of{' '}
          {formatNumber(data.total)} categories
        </span>
        <div>
          <FilterDropdown
            aria-label="Categories per page"
            value={request.pageSize}
            onChange={(event) => onChange({ pageSize: Number(event.target.value), page: 1 })}
          >
            {categoryPageSizes.map((size) => (
              <option key={size} value={size}>
                {size} per page
              </option>
            ))}
          </FilterDropdown>
          <Button
            variant="outline"
            size="icon"
            aria-label="Previous category page"
            aria-controls={regionId}
            disabled={data.page <= 1}
            onClick={() => onChange({ page: data.page - 1 })}
          >
            <ChevronLeft />
          </Button>
          <Button
            variant="outline"
            size="icon"
            aria-label="Next category page"
            aria-controls={regionId}
            disabled={data.page >= pageCount}
            onClick={() => onChange({ page: data.page + 1 })}
          >
            <ChevronRight />
          </Button>
        </div>
      </div>
    </>
  );
}
