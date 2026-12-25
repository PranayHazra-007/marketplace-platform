import {
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type ColumnFiltersState,
  type SortingState,
} from '@tanstack/react-table';
import { ArrowDown, ArrowDownUp, ArrowUp, ChevronLeft, ChevronRight } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { FilterDropdown } from '@/components/forms/FilterDropdown';
import { SearchInput } from '@/components/forms/SearchInput';
import { EmptyState } from '@/components/feedback/States';
import { Button } from '@/components/ui/button';
import { formatNumber } from '@/utils/format';

export function DataTable<T>({
  columns,
  data,
  searchLabel,
  searchPlaceholder = 'Search…',
  filters,
  initialSorting = [],
}: {
  columns: ColumnDef<T>[];
  data: T[];
  searchLabel: string;
  searchPlaceholder?: string;
  initialSorting?: SortingState;
  filters?: (
    filters: ColumnFiltersState,
    setFilters: (value: ColumnFiltersState) => void,
  ) => ReactNode;
}) {
  const [sorting, setSorting] = useState(initialSorting);
  const [globalFilter, setGlobalFilter] = useState('');
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([]);
  const table = useReactTable({
    data,
    columns,
    state: { sorting, globalFilter, columnFilters },
    initialState: { pagination: { pageIndex: 0, pageSize: 5 } },
    onSortingChange: setSorting,
    onGlobalFilterChange: setGlobalFilter,
    onColumnFiltersChange: setColumnFilters,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    globalFilterFn: 'includesString',
  });

  const { pageIndex, pageSize } = table.getState().pagination;
  const total = table.getFilteredRowModel().rows.length;

  return (
    <>
      <div className="table-toolbar">
        <SearchInput
          aria-label={searchLabel}
          placeholder={searchPlaceholder}
          value={globalFilter}
          onChange={(event) => table.setGlobalFilter(event.target.value)}
        />
        <div className="table-filters">{filters?.(columnFilters, setColumnFilters)}</div>
      </div>
      {total ? (
        <div className="table-scroll" tabIndex={0} role="region" aria-label="Scrollable table">
          <table className="data-table">
            <thead>
              {table.getHeaderGroups().map((group) => (
                <tr key={group.id}>
                  {group.headers.map((header) => {
                    const sorted = header.column.getIsSorted();
                    const SortIcon =
                      sorted === 'asc' ? ArrowUp : sorted === 'desc' ? ArrowDown : ArrowDownUp;
                    return (
                      <th
                        key={header.id}
                        scope="col"
                        aria-sort={
                          sorted === 'asc'
                            ? 'ascending'
                            : sorted === 'desc'
                              ? 'descending'
                              : undefined
                        }
                      >
                        {header.isPlaceholder ? null : header.column.getCanSort() ? (
                          <button
                            type="button"
                            className="column-sort"
                            onClick={header.column.getToggleSortingHandler()}
                          >
                            {flexRender(header.column.columnDef.header, header.getContext())}
                            <SortIcon aria-hidden="true" />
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
                    <td key={cell.id}>
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState
          title="No matching results"
          description="Try a different search or adjust your filters."
        />
      )}
      <div className="table-pagination">
        <span aria-live="polite">
          {total
            ? formatNumber(pageIndex * pageSize + 1) +
              '–' +
              formatNumber(Math.min((pageIndex + 1) * pageSize, total)) +
              ' of ' +
              formatNumber(total)
            : '0 results'}
        </span>
        <div>
          <FilterDropdown
            aria-label="Rows per page"
            value={pageSize}
            onChange={(event) => table.setPageSize(Number(event.target.value))}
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
            disabled={!table.getCanPreviousPage()}
            aria-label="Previous page"
            onClick={() => table.previousPage()}
          >
            <ChevronLeft />
          </Button>
          <Button
            variant="outline"
            size="icon"
            disabled={!table.getCanNextPage()}
            aria-label="Next page"
            onClick={() => table.nextPage()}
          >
            <ChevronRight />
          </Button>
        </div>
      </div>
    </>
  );
}
