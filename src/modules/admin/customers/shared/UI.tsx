import {useQuery,keepPreviousData} from '@tanstack/react-query'
import { encodeCsv } from './csv';
import { useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { canExport, canRunMenu, useAccessStore } from '@/shared/access-control/hooks/store';
import * as Dropdown from '@radix-ui/react-dropdown-menu';
import { Ellipsis, ArrowUpDown, ArrowDown, ArrowUp, RefreshCw, Download } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { MenuContent, MenuItem } from '@/components/ui/menu';
import { DialogPanel } from '@/components/ui/dialog';
import { StatusBadge } from '@/components/common/StatusBadge';
import { PageHeader } from '@/components/common/PageHeader';
import { LoadingSkeleton, ErrorState, EmptyState } from '@/components/feedback/States';
import { ProductImage } from '@/modules/admin/products/components/ProductImage';
import '@/modules/admin/products/products.css';
import '../customers.css';
import { request } from './service';
import type { Cell, Row, Query, Filters, Dataset,Result } from './contracts';
import { label, root, type Segment } from './domain';
export function Page({
  title,
  description,
  actions,
  children,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="cu">
      <PageHeader title={title} description={description}>
        {actions}
      </PageHeader>
      {children}
    </div>
  );
}
export function Panel({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section className="surface cu-panel">
      {title && <h2>{title}</h2>}
      {children}
    </section>
  );
}
export function Metrics({ data }: { data: Record<string, Cell> }) {
  return (
    <div className="cu-metrics">
      {Object.entries(data).map(([k, v]) => (
        <div className="surface" key={k}>
          <span>{label(k)}</span>
          <strong>{v?.toLocaleString('en-IN') ?? 'Unavailable'}</strong>
        </div>
      ))}
    </div>
  );
}
export function Facts({ data }: { data: Record<string, Cell | boolean> }) {
  return (
    <dl className="cu-fields">
      {Object.entries(data).map(([k, v]) => (
        <div key={k}>
          <dt>{label(k)}</dt>
          <dd>
            {typeof v === 'boolean' ? (v ? 'Yes' : 'No') : (v ?? 'Unavailable')}
            {v === '' ? '—' : ''}
          </dd>
        </div>
      ))}
    </dl>
  );
}
export function Go({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Button variant="outline" asChild>
      <Link to={root + to}>{children}</Link>
    </Button>
  );
}
export function Wait({ query }: { query: { error: Error | null; refetch: () => unknown } }) {
  return query.error ? (
    <ErrorState message={query.error.message} onRetry={() => query.refetch()} />
  ) : (
    <LoadingSkeleton className="surface stat-skeleton" />
  );
}
export function Photo({ row, large = false }: { row: Row; large?: boolean }) {
  const [open, set] = useState(false),
    name = String(row.values.Product ?? row.values.Customer);
  const img = (big: boolean) =>
    row.index !== undefined ? (
      <ProductImage
        src={row.image}
        spriteIndex={row.index}
        alt={name}
        className={big ? 'cu-big' : 'cu-pic'}
      />
    ) : row.image ? (
      <img src={row.image} alt={name} className={big ? 'cu-big' : 'cu-pic cu-round'} />
    ) : (
      <span className="cu-pic cu-round">
        {name
          .split(' ')
          .map((w) => w[0])
          .slice(0, 2)
          .join('')}
      </span>
    );
  return !row.image && row.index === undefined ? (
    img(false)
  ) : (
    <>
      <button
        type="button"
        className={large ? 'cu-large' : ''}
        onClick={() => set(true)}
        aria-label={'Enlarge ' + name}
      >
        {img(false)}
      </button>
      <DialogPanel open={open} onOpenChange={set} title={name}>
        {img(true)}
      </DialogPanel>
    </>
  );
}
export type Actions = Record<string, string | (() => void) | false | undefined>;
export function Menu({ actions }: { actions: Actions }) {
  const { pathname } = useLocation();
  const me = useAccessStore((s) => s.me);
  return (
    <Dropdown.Root>
      <Dropdown.Trigger asChild>
        <Button aria-label="Actions" variant="ghost" size="icon">
          <Ellipsis />
        </Button>
      </Dropdown.Trigger>
      <MenuContent className="cu-menu">
        {Object.entries(actions).map(
          ([k, v]) =>
            v &&
            (typeof v === 'string' || canRunMenu(me, pathname, k)) &&
            (typeof v === 'string' ? (
              <MenuItem key={k} asChild>
                <Link to={v.startsWith('/')?v:root + v}>{k}</Link>
              </MenuItem>
            ) : (
              <MenuItem key={k} onSelect={() => v()}>
                {k}
              </MenuItem>
            )),
        )}
      </MenuContent>
    </Dropdown.Root>
  );
}
export function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  return (
    <DialogPanel
      open
      title={title}
      onOpenChange={(v) => {
        if (!v) close();
      }}
      className="cu-modal"
    >
      <div className="cu">{children}</div>
    </DialogPanel>
  );
}
export function Select({
  title,
  value,
  set,
  options,
  empty = 'All',
}: {
  title: string;
  value?: string;
  set: (s: string) => void;
  options: readonly (string | { id: string; name: string })[];
  empty?: string;
}) {
  return (
    <label>
      {title}
      <select value={value ?? ''} onChange={(e) => set(e.target.value)}>
        {empty && <option value="">{empty}</option>}
        {options.map((o) =>
          typeof o === 'string' ? (
            <option key={o}>{o}</option>
          ) : (
            <option key={o.id} value={o.id}>
              {o.name}
            </option>
          ),
        )}
      </select>
    </label>
  );
}
export function Fields<T extends object>({
  data,
  set,
  keys,
  choices = {},
}: {
  data: T;
  set: (t: T) => void;
  keys: (keyof T & string)[];
  choices?: Record<string, readonly string[]>;
}) {
  return (
    <div className="cu-fields">
      {keys.map((k) => {
        const v = data[k],
          update = (x: unknown) => set({ ...data, [k]: x });
        return typeof v === 'boolean' ? (
          <label className="cu-check" key={k}>
            <input type="checkbox" checked={v} onChange={(e) => update(e.target.checked)} />
            {label(k)}
          </label>
        ) : choices[k] ? (
          <Select
            key={k}
            title={label(k)}
            options={choices[k]}
            empty=""
            value={String(v)}
            set={update}
          />
        ) : (
          <label key={k}>
            {label(k)}
            <input
              type={
                typeof v === 'number'
                  ? 'number'
                  : k === 'color'
                    ? 'color'
                    : ['review', 'effective', 'expires', 'birth', 'date', 'expected', 'from', 'to'].includes(k)
                      ? 'date'
                      : 'text'
              }
              min={0}
              step="any"
              required={typeof v === 'number'}
              value={Number.isNaN(v) ? '' : String(v)}
              onChange={(e) =>
                update(typeof v === 'number' ? e.target.valueAsNumber : e.target.value)
              }
            />
          </label>
        );
      })}
    </div>
  );
}
export type FilterSpec = Record<
  string,
  string | readonly (string | { id: string; name: string })[]
>;
async function download(query: Query, source?:TableSource) {
  try {
    const filters={...query.filters, export:'1'};const {rows}=await (source?source.load(filters):request({...query,filters}));
    if (!rows.length) return toast.error('No matching rows');
    const csv = encodeCsv(rows);
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' }));
    link.download =
      (source?(source.scope??'orders')+'-':'customers-') + (query.filters.report||source?.key || query.resource.replaceAll('/', '-')) + '.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  } catch (e) {
    toast.error(String(e));
  }
}
type TableSource={key:string;scope?:string;placeholder?:string;load:(filters:Filters)=>Promise<Result>}
export function Table({
  source,
  resource,
  initial = {},
  filters = {},
  fixed = {},
  preview,
  actions,
  to,
  bulk,
  stats = true,
  search = true,
  columns = false,
}: {
  source?:TableSource; resource: Dataset;
  initial?: Filters;
  filters?: FilterSpec;
  fixed?: Filters;
  preview?: Segment;
  actions?: (r: Row) => Actions;
  to?: (r: Row) => string;
  bulk?: (ids: string[], clear: () => void) => ReactNode;
  stats?: boolean;
  search?: boolean;
  columns?: boolean;
}) {
  const [f, set] = useState<Filters>(initial),
    [hidden, hide] = useState<string[]>([]),
    [ids, pick] = useState<string[]>([]),
    [view, show] = useState<Row>();
  const query = { resource, filters: { ...f, ...fixed }, preview },
    q=useQuery({queryKey:source?['admin',source.scope??'orders',source.key,query.filters]:['admin','customers',query],queryFn:()=>source?source.load(query.filters):request(query),placeholderData:keepPreviousData}),
    data = q.data,
    nav = useNavigate();
  const { pathname } = useLocation();
  const mayExport = useAccessStore((s) => canExport(s.me, pathname));
  const page = Number(f.page || 1);
  function update(next: Filters) {
    set({ ...f, page: '1', ...next });
    if (!next.page) pick([]);
  }
  const keys = Object.keys(data?.rows[0]?.values ?? {}),
    visible = keys.filter((k) => !hidden.includes(k)),
    sort = f.sort || (keys.includes('Registered') ? 'Registered' : 'Date');
  const clear = () => pick([]);
  function open(r: Row) {
    if (to) nav(to(r).startsWith('/')?to(r):(source?'/admin/orders/':root)+to(r));
    else show(r);
  }
  return (
    <>
      {data && stats && Object.keys(data.summary).length > 0 && <Metrics data={data.summary} />}
      <Panel>
        <div className="cu-line">
          {search && (
            <label className="cu-search">
              Search
              <input
                type="search"
                placeholder={
                  source?source.placeholder??'Order, customer, product or SKU':resource === 'customers'
                    ? 'Name, code, email or phone'
                    : resource === 'customers/purchase-history'
                      ? 'Order reference'
                      : 'Search records'
                }
                value={f.search || ''}
                onChange={(e) => update({ search: e.target.value })}
              />
            </label>
          )}
          <Button variant="outline" size="icon" aria-label="Refresh" onClick={() => q.refetch()}>
            <RefreshCw />
          </Button>
          {mayExport && (
            <Button variant="outline" onClick={() => download(query,source)}>
              <Download /> Export CSV
            </Button>
          )}
          {Object.keys(f).length > 0 && (
            <Button
              variant="ghost"
              onClick={() => {
                set(source?{}:initial);
                clear();
              }}
            >
              Reset
            </Button>
          )}
        </div>
        {Object.keys(filters).length > 0 && (
          <details>
            <summary>Filters · {Object.keys(filters).filter((k) => f[k]).length} applied</summary>
            <div className="cu-fields">
              {Object.entries(filters).map(([k, v]) =>
                typeof v === 'string' && v !== 'options' ? (
                  <label key={k}>
                    {k === 'min'
                      ? source?'Minimum value (INR)':'Minimum spending (INR)'
                      : k === 'max'
                        ? source?'Maximum value (INR)':'Maximum spending (INR)'
                        : k === 'orders'
                          ? 'Exact order count'
                          : label(k)}
                    <input
                      type={v}
                      min={v === 'number' ? 0 : undefined}
                      step="any"
                      value={f[k] || ''}
                      onChange={(e) => update({ [k]: e.target.value })}
                    />
                  </label>
                ) : (
                  <Select
                    key={k}
                    title={label(k)}
                    value={f[k]}
                    options={typeof v === 'string' ? (data?.options[k] ?? []) : v}
                    set={(s) => update({ [k]: s })}
                  />
                ),
              )}
            </div>
          </details>
        )}
        {columns && (
          <details>
            <summary>Columns</summary>
            <div className="cu-line">
              {keys.map((k) => (
                <label key={k} className="cu-check">
                  <input
                    type="checkbox"
                    checked={!hidden.includes(k)}
                    disabled={source?k===keys[0]:k === 'Customer'}
                    onChange={() =>
                      hide(hidden.includes(k) ? hidden.filter((x) => x !== k) : [...hidden, k])
                    }
                  />
                  {k}
                </label>
              ))}
            </div>
          </details>
        )}
        {bulk && !!ids.length && (
          <div className="cu-line">
            {ids.length} selected {bulk(ids, clear)}
            {mayExport && (
              <Button
                variant="outline"
                onClick={() => download({ resource, filters: { selected: ids.join(',') } },source)}
              >
                Export selected
              </Button>
            )}
            <Button variant="ghost" onClick={clear}>
              Clear
            </Button>
          </div>
        )}
        {!data || q.error ? (
          <Wait query={q} />
        ) : (
          <>
            {!data.rows.length ? (
              <EmptyState
                title="No matching records"
                description="Check your selection or adjust filters."
              />
            ) : (
              <div className="cu-scroll" aria-busy={q.isFetching}>
                <table>
                  <thead>
                    <tr>
                      {bulk && (
                        <th>
                          <input
                            type="checkbox"
                            aria-label="Select page"
                            checked={data.rows.every((r) => ids.includes(r.id))}
                            onChange={(e) =>
                              pick([
                                ...ids.filter((id) => !data.rows.some((r) => r.id === id)),
                                ...(e.target.checked ? data.rows.map((r) => r.id) : []),
                              ])
                            }
                          />
                        </th>
                      )}
                      {visible.map((k) => {
                        const asc = f.dir === 'asc',
                          Icon = k !== sort ? ArrowUpDown : asc ? ArrowUp : ArrowDown;
                        return (
                          <th
                            key={k}
                            aria-sort={k !== sort ? 'none' : asc ? 'ascending' : 'descending'}
                          >
                            <button
                              onClick={() =>
                                update({ sort: k, dir: k === sort && asc ? 'desc' : 'asc' })
                              }
                            >
                              {k}
                              <Icon size={14} />
                            </button>
                          </th>
                        );
                      })}
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.rows.map((r) => (
                      <tr
                        key={r.id}
                        onClick={(e) => {
                          if (
                            !(e.target as HTMLElement).closest('button,input,a,[role=menuitem]') &&
                            e.currentTarget.contains(e.target as Node)
                          )
                            open(r);
                        }}
                      >
                        {bulk && (
                          <td>
                            <input
                              aria-label={'Select ' + r.id}
                              type="checkbox"
                              checked={ids.includes(r.id)}
                              onChange={(e) =>
                                pick(
                                  e.target.checked ? [...ids, r.id] : ids.filter((x) => x !== r.id),
                                )
                              }
                            />
                          </td>
                        )}
                        {visible.map((k, i) => {
                          const raw = r.values[k] ?? 'Unavailable';
                          const v = source?.scope === 'reviews' && typeof raw === 'number' && /rating$/i.test(k) ? '★'.repeat(raw) + '☆'.repeat(5 - raw) + ' ' + raw : source?.scope && typeof raw === 'number' && k.endsWith('(INR)') ? raw.toLocaleString('en-IN', { style: 'currency', currency: 'INR' }) : raw;
                          return (
                            <td key={k}>
                              <div className="cu-cell">
                                {((k === 'Product' && r.index !== undefined) ||
                                  (k === 'Customer' && (resource === 'customers'||source))) && (
                                  <Photo row={r} />
                                )}{' '}
                                {i === 0 ? (
                                  <button className="cu-link" onClick={() => open(r)}>
                                    {v}
                                  </button>
                                ) : [
                                    'Status','Account status','Assignment status','Outcome','Effect',
                                    'Email check',
                                    'Phone check',
                                    'Payment',
                                    ...(source?.scope?['Attempt status','Reconciliation','Remittance','Attempt','Pickup status','Assignment status','Shipping','Approval','Inspection','Refund status','Severity','Priority','SLA','Availability','Assignment','Moderation','Visibility','Report status','Reply status','Media status','Verified','Delivery status','Priority','Execution','Delivery state','Announcement status']:['Wallet']),'Fulfillment','Order status',
                                  ].includes(k) ? (
                                  <StatusBadge status={String(v)} />
                                ) : (
                                  v
                                )}
                              </div>
                            </td>
                          );
                        })}
                        <td>
                          <Menu actions={{ View: () => open(r), ...actions?.(r) }} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <div className="cu-line">
              <span>
                {data.total.toLocaleString()} records · Page {page} of{' '}
                {Math.max(1, Math.ceil(data.total / 15))}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => update({ page: String(page - 1) })}
              >
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page * 15 >= data.total}
                onClick={() => update({ page: String(page + 1) })}
              >
                Next
              </Button>
            </div>
          </>
        )}
        {view && (
          <Modal title="Record details" close={() => show(undefined)}>
            {view.index !== undefined && <Photo row={view} large />}
            <Facts data={{ ...view.values, ...view.details }} />
            {view.customerId && <Go to={'list/' + view.customerId}>Customer profile</Go>}
          </Modal>
        )}
      </Panel>
    </>
  );
}
