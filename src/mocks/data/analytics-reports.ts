import {
  defOf,
  reportDefs,
  type ChartDef,
  type TableDef,
} from '@/modules/admin/reports-analytics/constants/reports';
import {
  datasetOf,
  datasets,
  metricOf,
  type Dataset,
} from '@/modules/admin/reports-analytics/constants/registry';
import {
  filterLabels,
  timeZone,
  type FilterKey,
} from '@/modules/admin/reports-analytics/constants';
import type {
  ChartSpec,
  Column,
  CustomReportConfig,
  DataRow,
  MetricDefinition,
  MetricValue,
  ReportParams,
  ReportResult,
  TableSpec,
} from '@/modules/admin/reports-analytics/types';
import {
  aggregate,
  evaluateMetric,
  groupBy,
  growth,
  metricValue,
} from '@/modules/admin/reports-analytics/utils/engine';
import {
  bucketOf,
  buckets,
  compareRange,
  resolveRange,
  validRange,
} from '@/modules/admin/reports-analytics/utils/dates';
import { conditionTest, validateConfig } from '@/modules/admin/reports-analytics/utils/custom';
import { todayKey } from '@/modules/admin/dashboard/utils/dates';
import { customerRows, rowsOf, signature } from './analytics-datasets';

const missing = 'Not recorded';
export const today = () => todayKey();
const simulated = 'Mock data kept in this browser. Time zone ' + timeZone + '. Amounts in INR.';

/** The records of a data set for a period, with the global filters that the data set can answer. */
function scope(ds: Dataset, p: ReportParams, range: { from: string; to: string } | null) {
  const all = rowsOf[ds.id]();
  const tests: ((r: DataRow) => boolean)[] = [];
  const applied: FilterKey[] = [];
  for (const [k, v] of Object.entries(p.filters) as [FilterKey, string][]) {
    const field = ds.filterMap[k];
    if (!v || !field) continue;
    applied.push(k);
    tests.push((r) => String(r[field] ?? '') === v);
  }
  const rows = all.filter((r) => {
    if (range && !ds.snapshot) {
      const d = r[ds.dateField];
      if (typeof d !== 'string' || d < range.from || d > range.to) return false;
    }
    return tests.every((t) => t(r));
  });
  return { rows, applied };
}
const defs = (ds: Dataset, ids: string[]) =>
  ids.map((i) => metricOf(ds, i)).filter((m): m is MetricDefinition => Boolean(m));

function timeLabels(
  ds: Dataset,
  rows: DataRow[],
  range: { from: string; to: string },
  p: ReportParams,
) {
  if (p.grouping === 'hour')
    return [
      ...new Set(
        rows
          .filter((r) => ds.hourField && r[ds.hourField] !== null)
          .map((r) => bucketOf(String(r[ds.dateField]), 'hour', Number(r[ds.hourField!]))),
      ),
    ].sort();
  return buckets(range, p.grouping);
}
function timeGroups(ds: Dataset, rows: DataRow[], p: ReportParams) {
  return groupBy(rows, (r) => {
    const d = r[ds.dateField];
    if (typeof d !== 'string') return null;
    if (p.grouping === 'hour')
      return ds.hourField && r[ds.hourField] !== null
        ? bucketOf(d, 'hour', Number(r[ds.hourField]))
        : null;
    return bucketOf(d, p.grouping);
  });
}
function chart(
  def: ChartDef,
  p: ReportParams,
  range: { from: string; to: string },
  prevRange: { from: string; to: string } | null,
): ChartSpec {
  const ds = datasetOf(def.ds)!;
  const { rows } = scope(ds, p, range);
  const src = def.where ? rows.filter(def.where) : rows;
  const ms = defs(ds, def.metrics);
  const series = ms.map((m) => ({ key: m.id, label: m.label, unit: m.unit }));
  if (def.by === 'time') {
    const groups = timeGroups(ds, src, p);
    const labels = timeLabels(ds, src, range, p);
    const at = (g: DataRow[] | undefined, m: MetricDefinition) =>
      g?.length
        ? evaluateMetric(m, g).value
        : m.agg.kind === 'ratio' || m.agg.kind === 'avg'
          ? null
          : 0;
    if (def.type === 'compare') {
      const prev = prevRange ? scope(ds, p, prevRange) : null;
      const pg = prev
        ? timeGroups(ds, def.where ? prev.rows.filter(def.where) : prev.rows, p)
        : null;
      const pl = prev && prevRange ? timeLabels(ds, prev.rows, prevRange, p) : [];
      const m = ms[0];
      return {
        id: def.id,
        title: def.title,
        type: 'compare',
        description: def.description,
        dated: true,
        series: [
          { key: 'current', label: 'This period', unit: m.unit },
          ...(pg ? [{ key: 'previous', label: 'Comparison period', unit: m.unit }] : []),
        ],
        data: labels.map((l, i) => ({
          name: l,
          current: at(groups.get(l), m),
          ...(pg ? { previous: at(pg.get(pl[i] ?? ''), m) } : {}),
        })),
      };
    }
    return {
      id: def.id,
      title: def.title,
      type: def.type,
      description: def.description,
      dated: true,
      series,
      data: labels.map((l) => ({
        name: l,
        ...Object.fromEntries(ms.map((m) => [m.id, at(groups.get(l), m)])),
      })),
    };
  }
  const groups = groupBy(src, (r) =>
    r[def.by] === null || r[def.by] === '' ? missing : String(r[def.by]),
  );
  let data = [...groups].map(([name, g]) => ({
    name,
    ...Object.fromEntries(ms.map((m) => [m.id, evaluateMetric(m, g).value])),
  })) as ChartSpec['data'];
  const key = def.top ?? ms[0].id;
  if (def.top || def.limit)
    data.sort((a, b) => Number(b[key] ?? -Infinity) - Number(a[key] ?? -Infinity));
  if (def.limit && data.length > def.limit) {
    const rest = data.slice(def.limit);
    data = data.slice(0, def.limit);
    if (def.type === 'pie' || def.type === 'donut') {
      const names = new Set(rest.map((r) => r.name));
      const g = src.filter((r) =>
        names.has(r[def.by] === null || r[def.by] === '' ? missing : String(r[def.by])),
      );
      data.push({
        name: 'Others',
        ...Object.fromEntries(ms.map((m) => [m.id, evaluateMetric(m, g).value])),
      });
    }
  }
  if ((def.type === 'pie' || def.type === 'donut') && ms.length === 1)
    data = data.filter((d) => Number(d[ms[0].id] ?? 0) > 0);
  return {
    id: def.id,
    title: def.title,
    type: def.type,
    description: def.description,
    dated: false,
    series,
    data,
  };
}
function table(
  def: TableDef,
  p: ReportParams,
  range: { from: string; to: string },
  prevRange: { from: string; to: string } | null,
): TableSpec {
  const ds = datasetOf(def.ds)!;
  const ms = defs(ds, def.metrics);
  const { rows } = scope(ds, p, range);
  const src = def.where ? rows.filter(def.where) : rows;
  const link = def.link ? ds.links?.[def.link] : undefined;
  const groups = groupBy(src, (r) =>
    r[def.by] === null || r[def.by] === '' ? missing : String(r[def.by]),
  );
  const gm = def.growth ? metricOf(ds, def.growth) : undefined;
  const prev =
    def.growth && prevRange
      ? groupBy(scope(ds, p, prevRange).rows.filter(def.where ?? (() => true)), (r) =>
          r[def.by] === null ? missing : String(r[def.by]),
        )
      : null;
  let out = [...groups].map(([name, g]) => {
    const row: DataRow = { name };
    for (const m of ms) row[m.id] = evaluateMetric(m, g).value;
    if (gm) {
      const was = prev?.get(name);
      row.previous = was ? evaluateMetric(gm, was).value : null;
      row.change = growth(
        Number(evaluateMetric(gm, g).value),
        row.previous === null ? null : Number(row.previous),
      );
    }
    if (def.link) row._id = String(g[0][def.link] ?? '');
    if (link) row._href = link;
    return row;
  });
  if (gm) out = out.filter((r) => r.change !== null);
  if (def.id === 'under') out = out.filter((r) => Number(r.units) > 0);
  const key = def.sort ?? ms[0]?.id ?? 'name';
  const dir = def.dir === 'asc' ? 1 : -1;
  out.sort((a, b) => {
    const x = a[key];
    const y = b[key];
    if (x === null && y === null) return 0;
    if (x === null) return 1;
    if (y === null) return -1;
    return typeof x === 'number' && typeof y === 'number'
      ? (x - y) * dir
      : String(x).localeCompare(String(y)) * dir;
  });
  if (def.limit) out = out.slice(0, def.limit);
  const columns: Column[] = [
    { key: 'name', label: def.byLabel, link: Boolean(link) },
    ...ms.map((m) => ({ key: m.id, label: m.label, unit: m.unit, info: m.formula })),
  ];
  if (gm)
    columns.push(
      { key: 'previous', label: 'Comparison period', unit: gm.unit },
      { key: 'change', label: 'Change', unit: 'percent' },
    );
  return { id: def.id, title: def.title, columns, rows: out, linkKey: link, note: def.note };
}
export function filterOptions(kind: string) {
  const def = defOf(kind);
  const ds = datasetOf(def?.primary ?? 'sales')!;
  const rows = rowsOf[ds.id]();
  const opts: Partial<Record<FilterKey, string[]>> = {};
  for (const [k, f] of Object.entries(ds.filterMap) as [FilterKey, string][]) {
    const s = new Set<string>();
    for (const r of rows)
      if (r[f] !== null && r[f] !== '' && r[f] !== undefined) s.add(String(r[f]));
    opts[k] = [...s].sort((a, b) => a.localeCompare(b)).slice(0, 600);
  }
  return { keys: Object.keys(ds.filterMap) as FilterKey[], opts };
}
const cache = new Map<string, ReportResult>();
export function validateParams(p: ReportParams): string | null {
  if (!validRange(p.range))
    return 'The date range is not valid. The start date must not be after the end date.';
  if (
    p.compare.mode === 'custom' &&
    !(p.compare.from && p.compare.to && validRange({ from: p.compare.from, to: p.compare.to }))
  )
    return 'The comparison range is not valid.';
  return null;
}
export function runReport(kind: string, p: ReportParams): ReportResult {
  const def = defOf(kind);
  if (!def) throw new Error('This report does not exist.');
  const ck = kind + '|' + JSON.stringify(p) + '|' + signature();
  const hit = cache.get(ck);
  if (hit) return hit;
  const prevRange = compareRange(p.range, p.compare);
  const metrics: MetricValue[] = [];
  const notes = [...def.notes];
  const appliedAll = new Set<FilterKey>();
  const touched = new Set<string>();
  let records = 0;
  for (const ref of def.metrics) {
    const [dsId, id] = ref.split(':');
    const ds = datasetOf(dsId)!;
    const m = metricOf(ds, id);
    if (!m) continue;
    const cur = scope(ds, p, p.range);
    cur.applied.forEach((a) => appliedAll.add(a));
    if (ds.id === def.primary) records = cur.rows.length;
    touched.add(ds.id);
    const prev = prevRange ? scope(ds, p, prevRange).rows : null;
    const mv = metricValue(m, cur.rows, ds.snapshot ? null : prev);
    if (ds.snapshot && prevRange)
      mv.note = mv.note || 'Shows the current state. It has no comparison period.';
    metrics.push(mv);
  }
  const wanted = (Object.keys(p.filters) as FilterKey[]).filter((k) => p.filters[k]);
  const skipped = [...touched].filter((id) => wanted.some((k) => !datasetOf(id)!.filterMap[k]));
  if (skipped.length)
    notes.push(
      'Some filters do not apply to every figure on this page: ' +
        skipped.map((id) => datasetOf(id)!.label).join(', ') +
        ' ignore filters they have no field for.',
    );
  if (p.grouping === 'hour')
    notes.push(
      'Hourly grouping shows only orders from Order Management. Earlier orders have no time of day.',
    );
  if (wanted.includes('channel'))
    notes.push('Sales channel is not recorded, so that filter has no effect.');
  const charts = def.charts.map((c) => chart(c, p, p.range, prevRange));
  const tables = def.tables.map((t) => table(t, p, p.range, prevRange));
  if (kind === 'overview') tables.push(alerts());
  if (kind === 'customers') tables.push(rfm(), cohorts(p));
  if (def.tables.some((t) => t.growth) && !prevRange)
    notes.push('Growth tables need a comparison period.');
  const { keys, opts } = filterOptions(kind);
  const result: ReportResult = {
    kind,
    title: def.title,
    description: def.description,
    params: p,
    generatedAt: new Date().toISOString(),
    metrics,
    charts,
    tables,
    notes,
    records,
    filtersAvailable: keys.filter((k) => k in opts),
    options: opts,
    simulated,
  };
  if (cache.size > 30) cache.delete(cache.keys().next().value as string);
  cache.set(ck, result);
  return result;
}
/** Things that need a look, from the current state of other modules. */
function alerts(): TableSpec {
  const count = (ds: keyof typeof rowsOf, test: (r: DataRow) => boolean) =>
    rowsOf[ds]().filter(test).length;
  const items = [
    {
      name: 'Stock records out of stock',
      count: count('inventory', (r) => r.stockStatus === 'Out of stock'),
      _href: '/admin/inventory/stock',
    },
    {
      name: 'Stock records at or below threshold',
      count: count('inventory', (r) => r.stockStatus === 'Low stock'),
      _href: '/admin/inventory/stock',
    },
    {
      name: 'Payment attempts that failed',
      count: count('payments', (r) => r.status === 'Failed' || r.status === 'Expired'),
      _href: '/admin/payments/transactions',
    },
    {
      name: 'Shipments with a failed delivery',
      count: count('shipments', (r) => r.status === 'Delivery Failed'),
      _href: '/admin/shipping/shipments',
    },
    {
      name: 'Return requests waiting for a decision',
      count: count('returns', (r) => r.status === 'Requested' || r.status === 'Under Review'),
      _href: '/admin/returns-refunds/requests',
    },
    {
      name: 'Support tickets past their SLA',
      count: count('support', (r) => r.overdue === 1),
      _href: '/admin/customer-support/tickets',
    },
    {
      name: 'Notifications that failed to deliver',
      count: count('notifications', (r) => r.status === 'Failed'),
      _href: '/admin/notifications/delivery-logs',
    },
  ].filter((i) => i.count > 0);
  return {
    id: 'alerts',
    title: 'Alerts',
    columns: [
      { key: 'name', label: 'What needs a look', link: true },
      { key: 'count', label: 'Records', unit: 'count' },
    ],
    rows: items,
    note: items.length
      ? 'Current state of each module. The period does not apply.'
      : 'Nothing needs a look right now.',
  };
}
const cut = (sorted: number[], q: number) =>
  sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))];
/** RFM: recency in fixed steps, frequency and monetary value in thirds of the customers who ordered. */
function rfm(): TableSpec {
  const people = customerRows().filter(
    (r) => typeof r.orders === 'number' && r.orders > 0 && typeof r.recencyDays === 'number',
  );
  const f = people.map((r) => Number(r.orders)).sort((a, b) => a - b);
  const f1 = cut(f, 1 / 3);
  const f2 = cut(f, 2 / 3);
  const seg = new Map<string, { n: number; spend: number }>();
  for (const r of people) {
    const R = Number(r.recencyDays) <= 60 ? 3 : Number(r.recencyDays) <= 180 ? 2 : 1;
    const F = Number(r.orders) > f2 ? 3 : Number(r.orders) > f1 ? 2 : 1;
    const name =
      R === 3 && F === 3
        ? 'Champions'
        : R >= 2 && F === 3
          ? 'Loyal'
          : R === 3
            ? 'Recent buyers'
            : R === 2
              ? 'Needs attention'
              : F >= 2
                ? 'At risk'
                : 'Lapsed';
    const g = seg.get(name) ?? { n: 0, spend: 0 };
    g.n++;
    g.spend += Number(r.spending ?? 0);
    seg.set(name, g);
  }
  const total = people.length;
  const order = ['Champions', 'Loyal', 'Recent buyers', 'Needs attention', 'At risk', 'Lapsed'];
  return {
    id: 'rfm',
    title: 'Customer segments (RFM)',
    columns: [
      { key: 'name', label: 'Segment' },
      { key: 'customers', label: 'Customers', unit: 'count' },
      { key: 'share', label: 'Share of buyers', unit: 'percent' },
      { key: 'spend', label: 'Average historical spend', unit: 'currency' },
    ],
    rows: order
      .filter((o) => seg.has(o))
      .map((o) => ({
        name: o,
        customers: seg.get(o)!.n,
        share: (seg.get(o)!.n / total) * 100,
        spend: seg.get(o)!.spend / seg.get(o)!.n,
      })),
    note:
      'Rules: recency is days since the last order (60 or fewer = high, up to 180 = medium, more = low). Frequency is the number of orders, in thirds of all buyers (' +
      f1 +
      ' or fewer, up to ' +
      f2 +
      ', more). Champions: high recency and top-third frequency. Loyal: medium or high recency and top-third frequency. Recent buyers: high recency, lower frequency. Needs attention: medium recency. At risk: low recency, 2 or more orders in the lower thirds. Lapsed: low recency, few orders. Segments cover customers with orders and show counts only, with no contact details.',
  };
}
/** Monthly cohorts: customers by the month of their first order, and the share that ordered again in each later month. */
function cohorts(p: ReportParams): TableSpec {
  const rows = rowsOf.sales().filter((r) => r.status !== 'Cancelled');
  const first = new Map<string, string>();
  const active = new Map<string, Set<string>>();
  for (const r of rows) {
    const c = String(r.customerId);
    const mo = String(r.date).slice(0, 7);
    const was = first.get(c);
    if (!was || mo < was) first.set(c, mo);
    const k = c;
    (active.get(mo) ?? active.set(mo, new Set()).get(mo)!).add(k);
  }
  const lastMonth = p.range.to.slice(0, 7);
  const shiftMonth = (mo: string, d: number) => {
    const t = Number(mo.slice(0, 4)) * 12 + Number(mo.slice(5, 7)) - 1 + d;
    return Math.floor(t / 12) + '-' + String((t % 12) + 1).padStart(2, '0');
  };
  const months = Array.from({ length: 6 }, (_, i) => shiftMonth(lastMonth, i - 5));
  const sizes = new Map<string, Set<string>>();
  for (const [c, mo] of first)
    if (months.includes(mo)) (sizes.get(mo) ?? sizes.set(mo, new Set()).get(mo)!).add(c);
  const out: DataRow[] = months.map((mo) => {
    const group = sizes.get(mo) ?? new Set<string>();
    const row: DataRow = { name: mo, customers: group.size };
    for (let k = 0; k < 6; k++) {
      const target = shiftMonth(mo, k);
      if (target > todayKey().slice(0, 7) || !group.size) row['m' + k] = null;
      else
        row['m' + k] =
          ([...group].filter((c) => active.get(target)?.has(c)).length / group.size) * 100;
    }
    return row;
  });
  return {
    id: 'cohorts',
    title: 'Customer cohorts',
    columns: [
      { key: 'name', label: 'First order month' },
      { key: 'customers', label: 'Customers', unit: 'count' },
      ...Array.from({ length: 6 }, (_, k) => ({
        key: 'm' + k,
        label: k === 0 ? 'Month 0' : '+' + k + ' mo',
        unit: 'percent' as const,
      })),
    ],
    rows: out,
    note: 'Share of each cohort that placed an order (not cancelled) in the month shown. Month 0 is the first order month. Future months are blank. Cohorts follow the end of the selected period and ignore the other filters.',
  };
}
export function runCustom(config: CustomReportConfig, name = 'Custom report'): ReportResult {
  const errors = validateConfig(config, todayKey());
  if (errors.length) throw new Error(errors[0]);
  const ds = datasetOf(config.dataset)!;
  const range = resolveRange(config.preset, todayKey(), { from: config.from, to: config.to });
  const tests = config.filters.map((f) =>
    conditionTest(f, ds.dimensions.find((d) => d.id === f.field)!.kind),
  );
  const rows = rowsOf[ds.id]().filter((r) => {
    if (!ds.snapshot) {
      const d = r[ds.dateField];
      if (typeof d !== 'string' || d < range.from || d > range.to) return false;
    }
    return tests.every((t) => t(r));
  });
  const ms = defs(ds, config.metrics);
  const dims = config.dimensions.map((d) => ds.dimensions.find((x) => x.id === d)!);
  const label = (r: DataRow, id: string) => {
    const v = r[id];
    if (v === null || v === undefined || v === '') return missing;
    return id === ds.dateField || ds.dimensions.find((d) => d.id === id)?.kind === 'date'
      ? bucketOf(String(v), config.grouping, ds.hourField ? Number(r[ds.hourField] ?? 0) : 0)
      : String(v);
  };
  let out: DataRow[];
  if (!dims.length) {
    const row: DataRow = {};
    for (const m of ms) row[m.id] = evaluateMetric(m, rows).value;
    out = [row];
  } else {
    out = aggregate(rows, (r) => dims.map((d) => label(r, d.id)).join('\u0001'), ms).map((r) => {
      const parts = String(r.name).split('\u0001');
      const o: DataRow = {};
      dims.forEach((d, i) => (o[d.id] = parts[i]));
      for (const m of ms) o[m.id] = r[m.id];
      o.name = parts[0];
      return o;
    });
  }
  const key = config.sort.key || (dims[0]?.kind === 'date' ? dims[0].id : ms[0]?.id);
  const dir = config.sort.dir === 'asc' ? 1 : -1;
  const effDir = config.sort.key ? dir : dims[0]?.kind === 'date' ? 1 : -1;
  out.sort((a, b) => {
    const x = a[key];
    const y = b[key];
    if (x === y) return 0;
    if (x === null) return 1;
    if (y === null) return -1;
    return typeof x === 'number' && typeof y === 'number'
      ? (x - y) * effDir
      : String(x).localeCompare(String(y)) * effDir;
  });
  out = out.slice(0, config.limit);
  const columns: Column[] = [
    ...dims.map((d) => ({ key: d.id, label: d.label })),
    ...ms.map((m) => ({ key: m.id, label: m.label, unit: m.unit, info: m.formula })),
  ];
  const type = config.visualization;
  const charts: ChartSpec[] =
    type === 'table' || type === 'cards' || !dims.length
      ? []
      : [
          {
            id: 'custom',
            title: name,
            type:
              type === 'line' ? 'line' : type === 'area' ? 'area' : type === 'bar' ? 'bar' : type,
            description: '',
            dated: dims[0].kind === 'date',
            series: ms.map((m) => ({ key: m.id, label: m.label, unit: m.unit })),
            data: out.map((r) => ({
              name: String(r[dims[0].id]),
              ...Object.fromEntries(ms.map((m) => [m.id, r[m.id]])),
            })),
          },
        ];
  const params: ReportParams = {
    preset: config.preset,
    range,
    compare: { mode: 'none' },
    grouping: config.grouping,
    filters: {},
  };
  return {
    kind: 'custom',
    title: name,
    description: ds.label + (ds.snapshot ? ' (current state)' : ''),
    params,
    generatedAt: new Date().toISOString(),
    metrics: ms.map((m) => metricValue(m, rows, null)),
    charts,
    tables: [{ id: 'custom', title: 'Results', columns, rows: out }],
    notes: ds.snapshot
      ? ['This source shows the current state, so the date range is not applied.']
      : [],
    records: rows.length,
    filtersAvailable: [],
    options: {},
    simulated,
  };
}
export { datasets, reportDefs, filterLabels };
