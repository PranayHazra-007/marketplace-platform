import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, Info } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { TooltipLabel } from '@/components/ui/tooltip';
import { Menu } from '@/modules/admin/customers/shared/UI';
import type { Cell, Column, DataRow } from '../types';
import { formatValue } from '../utils/format';

type Props = {
  columns: Column[];
  rows: DataRow[];
  pageSize?: number;
  empty?: string;
  shade?: boolean;
  actions?: (r: DataRow) => Record<string, string | (() => void) | false | undefined>;
};
const cmp = (a: Cell | undefined, b: Cell | undefined) => {
  if (a === null || a === undefined) return b === null || b === undefined ? 0 : 1;
  if (b === null || b === undefined) return -1;
  return typeof a === 'number' && typeof b === 'number'
    ? a - b
    : String(a).localeCompare(String(b), 'en', { numeric: true });
};
/** Sorting and paging happen here, on the rows of the report. A missing value always sorts last. */
export function DataTable({
  columns,
  rows,
  pageSize = 15,
  empty = 'No records in this period.',
  shade,
  actions,
}: Props) {
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 } | null>(null);
  const [page, setPage] = useState(1);
  const sorted = useMemo(
    () =>
      sort
        ? [...rows].sort((a, b) => {
            const c = cmp(a[sort.key], b[sort.key]);
            const gap = a[sort.key] === null || b[sort.key] === null;
            return gap ? c : c * sort.dir;
          })
        : rows,
    [rows, sort],
  );
  const pages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const at = Math.min(page, pages);
  const view = sorted.slice((at - 1) * pageSize, at * pageSize);
  const hasMenu = rows.some((r) => r._href) || Boolean(actions);
  if (!rows.length) return <p className="ra-empty">{empty}</p>;
  return (
    <>
      <div className="cu-scroll">
        <table>
          <thead>
            <tr>
              {columns.map((c) => {
                const Icon =
                  sort?.key !== c.key ? ArrowUpDown : sort.dir === 1 ? ArrowUp : ArrowDown;
                return (
                  <th
                    key={c.key}
                    aria-sort={
                      sort?.key !== c.key ? 'none' : sort.dir === 1 ? 'ascending' : 'descending'
                    }
                    className={c.unit ? 'ra-num' : undefined}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setSort(
                          sort?.key === c.key
                            ? { key: c.key, dir: sort.dir === 1 ? -1 : 1 }
                            : { key: c.key, dir: c.unit ? -1 : 1 },
                        );
                        setPage(1);
                      }}
                    >
                      {c.label}
                      <Icon size={14} aria-hidden />
                    </button>
                    {c.info && (
                      <TooltipLabel label={c.info}>
                        <button type="button" className="ra-info" aria-label={'About ' + c.label}>
                          <Info size={12} />
                        </button>
                      </TooltipLabel>
                    )}
                  </th>
                );
              })}
              {hasMenu && <th>Actions</th>}
            </tr>
          </thead>
          <tbody>
            {view.map((r, i) => (
              <tr key={String(r.name ?? i) + i}>
                {columns.map((c, ci) => {
                  const v = r[c.key];
                  const text = c.unit
                    ? formatValue(v, c.unit, c.unit === 'percent' ? 1 : undefined)
                    : v === null || v === undefined
                      ? ''
                      : String(v);
                  const alpha =
                    shade && c.unit === 'percent' && typeof v === 'number'
                      ? Math.min(0.55, v / 100 + 0.05)
                      : 0;
                  return (
                    <td
                      key={c.key}
                      className={c.unit ? 'ra-num' : undefined}
                      style={
                        alpha
                          ? {
                              background: `rgba(37, 99, 235, ${alpha})`,
                              color: alpha > 0.35 ? '#fff' : undefined,
                            }
                          : undefined
                      }
                    >
                      {ci === 0 && typeof r._href === 'string' ? (
                        <Link to={r._href} className="cu-link">
                          {text}
                        </Link>
                      ) : (
                        <span
                          className={v === null && c.unit ? 'ra-na' : undefined}
                          style={{ color: 'inherit', fontSize: 'inherit' }}
                        >
                          {text}
                        </span>
                      )}
                    </td>
                  );
                })}
                {hasMenu && (
                  <td>
                    <Menu
                      actions={{
                        ...(typeof r._href === 'string' ? { 'View records': r._href } : {}),
                        ...actions?.(r),
                      }}
                    />
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > pageSize && (
        <div className="cu-line">
          <span>
            {rows.length.toLocaleString('en-IN')} rows · Page {at} of {pages}
          </span>
          <Button variant="outline" size="sm" disabled={at <= 1} onClick={() => setPage(at - 1)}>
            Previous
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={at >= pages}
            onClick={() => setPage(at + 1)}
          >
            Next
          </Button>
        </div>
      )}
    </>
  );
}
