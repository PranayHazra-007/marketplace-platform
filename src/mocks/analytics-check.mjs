import { createServer } from 'vite';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
const storage = new Map();
Object.defineProperty(globalThis, 'localStorage', {
  value: {
    getItem: (k) => storage.get(k) ?? null,
    setItem: (k, v) => storage.set(k, v),
    removeItem: (k) => storage.delete(k),
  },
});
process.env.VITE_API_BASE_URL = 'http://localhost/api';
const vite = await createServer({
  configFile: false,
  resolve: { alias: { '@': resolve('src') } },
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
});
let passed = 0;
const ok = (c, m) => {
  assert.ok(c, m);
  passed++;
};
try {
  const load = (n) => vite.ssrLoadModule('/src/' + n);
  const t0 = Date.now();
  const { runReport, runCustom, validateParams } = await load('mocks/data/analytics-reports.ts');
  const dsx = await load('mocks/data/analytics-datasets.ts');
  const act = await load('mocks/data/analytics-actions.ts');
  const st = await load('mocks/data/analytics-store.ts');
  const eng = await load('modules/admin/reports-analytics/utils/engine.ts');
  const dates = await load('modules/admin/reports-analytics/utils/dates.ts');
  const cust = await load('modules/admin/reports-analytics/utils/custom.ts');
  const exp = await load('modules/admin/reports-analytics/utils/export/index.ts');
  const zip = await load('modules/admin/reports-analytics/utils/export/zip.ts');
  const csv = await load('modules/admin/reports-analytics/utils/export/csv.ts');
  const reg = await load('modules/admin/reports-analytics/constants/registry.ts');
  const reports = await load('modules/admin/reports-analytics/constants/index.ts');
  const { getDashboardData } = await load('mocks/data/dashboard.ts');
  const { todayKey } = await load('modules/admin/dashboard/utils/dates.ts');
  const today = todayKey();

  // 1. Engine: zero denominators, missing values and unavailable metrics are never silent zeros.
  ok(eng.safeDivide(1, 0) === null, 'division by zero is unavailable');
  ok(
    eng.growth(5, 0) === null && eng.growth(null, 3) === null && eng.growth(110, 100) === 10,
    'growth',
  );
  const rows = [
    { a: 10, b: 2, o: 'x', c: null },
    { a: 20, b: 0, o: 'x', c: null },
    { a: null, b: 4, o: 'y', c: null },
  ];
  ok(eng.evaluate({ kind: 'sum', field: 'a' }, rows).value === 30, 'sum skips missing');
  ok(eng.evaluate({ kind: 'avg', field: 'a' }, rows).value === 15, 'avg over present values only');
  ok(
    eng.evaluate({ kind: 'sum', field: 'c' }, rows).value === null,
    'a field nobody has is unavailable, not zero',
  );
  ok(eng.evaluate({ kind: 'distinct', field: 'o' }, rows).value === 2, 'distinct');
  ok(
    eng.evaluate(
      { kind: 'ratio', num: { kind: 'sum', field: 'a' }, den: { kind: 'sum', field: 'b' } },
      rows.slice(0, 2),
    ).value === 15,
    'ratio',
  );
  ok(
    eng.evaluate(
      { kind: 'ratio', num: { kind: 'sum', field: 'a' }, den: { kind: 'sum', field: 'z' } },
      rows,
    ).value === null,
    'ratio with a missing denominator field',
  );
  ok(eng.evaluate({ kind: 'sum', field: 'a' }, []).value === null, 'empty set is unavailable');
  const needs = eng.evaluateMetric(
    {
      id: 't',
      label: 't',
      description: '',
      formula: '',
      unit: 'currency',
      agg: { kind: 'sum', field: 'cost' },
      required: ['cost'],
    },
    rows,
  );
  ok(needs.value === null && /cost/.test(needs.note), 'required field missing gives a note');

  // 2. Dates and comparison.
  const r30 = dates.resolveRange('last30', '2026-03-31');
  ok(r30.from === '2026-03-02' && r30.to === '2026-03-31', 'last 30 days');
  ok(
    dates.resolveRange('lastMonth', '2026-03-15').from === '2026-02-01' &&
      dates.resolveRange('lastMonth', '2026-03-15').to === '2026-02-28',
    'last month',
  );
  ok(
    dates.resolveRange('financialYear', '2026-02-10').from === '2025-04-01',
    'financial year starts in April',
  );
  ok(
    dates.resolveRange('financialYear', '2026-06-10').from === '2026-04-01',
    'financial year, after April',
  );
  const cr = dates.compareRange({ from: '2026-03-01', to: '2026-03-10' }, { mode: 'previous' });
  ok(cr.from === '2026-02-19' && cr.to === '2026-02-28', 'previous period has the same length');
  ok(
    dates.compareRange({ from: '2026-03-01', to: '2026-03-10' }, { mode: 'lastYear' }).from ===
      '2025-03-01',
    'same period last year',
  );
  ok(
    dates.compareRange({ from: '2026-03-01', to: '2026-03-10' }, { mode: 'none' }) === null,
    'no comparison',
  );
  ok(dates.bucketOf('2026-03-04', 'week') === '2026-03-02', 'weeks start on Monday');
  ok(dates.bucketOf('2026-05-04', 'quarter') === '2026-Q2', 'quarter');
  ok(!dates.validRange({ from: '2026-03-10', to: '2026-03-01' }), 'reversed range is invalid');

  // 3. Reports run and agree with the dashboard.
  const base = {
    preset: 'last30',
    range: dates.resolveRange('last30', today),
    compare: { mode: 'previous' },
    grouping: 'day',
    filters: {},
  };
  const out = {};
  for (const kind of reports.reportKinds) {
    const t = Date.now();
    out[kind] = runReport(kind, base);
    ok(
      out[kind].metrics.length > 0 && out[kind].charts.length > 0 && out[kind].tables.length > 0,
      kind + ' has figures, charts and tables',
    );
    console.log(kind.padEnd(16), Date.now() - t, 'ms');
    if (kind !== 'overview') ok(Date.now() - t < 6000, kind + ' is fast enough');
  }
  console.log('reports ran in', Date.now() - t0, 'ms');
  const dash = getDashboardData(base.range);
  const gmv = (r, id) => r.metrics.find((m) => m.id === id);
  const dashGmv = dash.summary?.gmv ?? dash.kpis?.gmv ?? null;
  console.log('dashboard keys', Object.keys(dash));
  if (dash.summary) console.log('summary keys', Object.keys(dash.summary));
  console.log(
    'analytics gmv',
    gmv(out.sales, 'gmv').value,
    'revenue',
    gmv(out['revenue-profit'], 'platformRevenue').value,
    'refunds',
    gmv(out.sales, 'refunds').value,
  );
  const near = (a, b) => Math.abs(a - b) < 0.5;
  ok(near(gmv(out.sales, 'gmv').value, dash.summary.gmv.value), 'GMV equals the Dashboard');
  ok(
    near(gmv(out['revenue-profit'], 'platformRevenue').value, dash.summary.revenue.value),
    'platform revenue equals the Dashboard',
  );
  ok(
    near(gmv(out.sales, 'refunds').value, dash.summary.refunds.value),
    'refunds equal the Dashboard',
  );
  ok(gmv(out.sales, 'orders').value === dash.summary.orders.value, 'orders equal the Dashboard');
  void dashGmv;

  // 4. Unavailable metrics stay unavailable.
  const rp = out['revenue-profit'];
  ok(
    gmv(rp, 'cogs').value === null && gmv(rp, 'grossProfit').value === null,
    'profit is unavailable without cost',
  );
  ok(
    gmv(rp, 'platformRevenue').value !== gmv(rp, 'gmv').value,
    'platform revenue is not order value',
  );
  ok(
    out.sales.metrics.find((m) => m.id === 'discounts').value === null ||
      out.sales.metrics.find((m) => m.id === 'discounts').coverage < 1,
    'discounts show partial coverage',
  );
  ok(
    !out.products.metrics.some((m) => /conversion|views|cart/i.test(m.label)),
    'no invented product engagement',
  );
  ok(
    out.warehouses.notes.some((n) => /slots/.test(n)),
    'warehouse capacity unit is explained',
  );

  // 5. Filters change figures and a hostile range is refused.
  const sellers = out.sales.options.seller;
  ok(sellers.length > 1, 'seller options');
  const one = runReport('sales', { ...base, filters: { seller: sellers[0] } });
  ok(gmv(one, 'gmv').value <= gmv(out.sales, 'gmv').value, 'a seller filter cannot raise GMV');
  ok(
    validateParams({ ...base, range: { from: '2026-03-10', to: '2026-03-01' } }) !== null,
    'reversed range is refused',
  );
  const hourly = runReport('sales', {
    ...base,
    preset: 'today',
    range: { from: today, to: today },
    grouping: 'hour',
  });
  ok(
    hourly.notes.some((n) => /Hourly/.test(n)),
    'hourly note',
  );
  ok(
    runReport('sales', { ...base, compare: { mode: 'none' } }).metrics.every(
      (m) => m.previous === null && m.change === null,
    ),
    'no comparison gives no change',
  );

  // 6. De-duplicated payment attempts and consistency of counts.
  const pay = dsx.attemptRows();
  const orders = new Set(pay.map((r) => r.orderId));
  const pr = runReport('payments', {
    ...base,
    preset: 'custom',
    range: { from: '2000-01-01', to: '2100-01-01' },
    compare: { mode: 'none' },
  });
  ok(gmv(pr, 'orders').value === orders.size, 'orders with a payment attempt are distinct');
  ok(gmv(pr, 'attempts').value === pay.length, 'attempts are counted once each');
  console.log('payments: attempts', pay.length, 'orders', orders.size);

  // 7. Custom builder.
  const cfg = {
    ...cust.emptyConfig(),
    dataset: 'sales',
    dimensions: ['category'],
    metrics: ['gmv', 'units'],
    visualization: 'bar',
    limit: 5,
    sort: { key: 'gmv', dir: 'desc' },
  };
  ok(cust.validateConfig(cfg, today).length === 0, 'valid configuration');
  const cr1 = runCustom(cfg, 'x');
  ok(
    cr1.tables[0].rows.length <= 5 && cr1.charts.length === 1,
    'custom run honours the limit and the chart',
  );
  const desc = cr1.tables[0].rows.map((r) => r.gmv);
  ok(
    desc.every((v, i) => i === 0 || desc[i - 1] >= v),
    'sorted by the metric, highest first',
  );
  ok(
    cust.validateConfig({ ...cfg, metrics: ['units_in_stock'] }, today).length > 0,
    'a metric of another source is refused',
  );
  ok(
    cust.validateConfig({ ...cfg, visualization: 'pie' }, today).some((e) => /pie/i.test(e)),
    'pie needs one metric',
  );
  ok(
    cust.validateConfig({ ...cfg, visualization: 'line' }, today).some((e) => /date/i.test(e)),
    'line needs a date',
  );
  ok(
    cust.validateConfig({ ...cfg, filters: [{ field: 'category', op: 'gt', value: '3' }] }, today)
      .length > 0,
    'greater-than on text is refused',
  );
  ok(
    cust
      .validateConfig(
        { ...cfg, filters: [{ field: 'gstRate', op: 'between', value: '18', value2: '5' }] },
        today,
      )
      .some((e) => /ends/.test(e)),
    'inverted range filter is refused',
  );
  ok(
    cust.validateConfig({ ...cfg, filters: [{ field: 'nope', op: 'eq', value: 'x' }] }, today)
      .length > 0,
    'unknown field is refused',
  );
  ok(cust.validateConfig({ ...cfg, limit: 9999 }, today).length > 0, 'limit is bounded');
  const f1 = runCustom(
    { ...cfg, filters: [{ field: 'category', op: 'eq', value: cr1.tables[0].rows[0].category }] },
    'y',
  );
  ok(f1.tables[0].rows.length === 1, 'an equality filter keeps one group');
  const tot = runCustom(
    { ...cust.emptyConfig(), dataset: 'sales', metrics: ['gmv'], visualization: 'cards' },
    'z',
  );
  ok(tot.tables[0].rows.length === 1 && tot.metrics.length === 1, 'cards give totals');
  ok(
    !JSON.stringify(reg.datasets.map((d) => d.metrics.map((m) => Object.keys(m)))).includes('eval'),
    'no code in the registry',
  );

  // 8. Exports.
  const doc = exp.toDocument(out.sales, 'Check');
  ok(
    doc.meta.some((m) => /Date range/.test(m)) && doc.meta.some((m) => /Filters/.test(m)),
    'files state the range and filters',
  );
  const text = await (await exp.buildFile(out.sales, 'CSV', 'Check')).text();
  ok(/Sales Reports/.test(text), 'csv has a title');
  ok(
    csv.safeText('=1+1') === "'=1+1" &&
      csv.safeText('@SUM(A1)') === "'@SUM(A1)" &&
      csv.safeText('-5') === "'-5" &&
      csv.safeText('+1') === "'+1" &&
      csv.safeText('plain') === 'plain',
    'formula injection is escaped',
  );
  const bad = {
    ...out.sales,
    tables: [
      {
        id: 'x',
        title: 't',
        columns: [{ key: 'name', label: 'N' }],
        rows: [{ name: '=HYPERLINK("http://x")' }],
      },
    ],
  };
  ok(
    !(await (await exp.buildFile(bad, 'CSV', 'c')).text()).includes(',=HYPERLINK') &&
      (await (await exp.buildFile(bad, 'CSV', 'c')).text()).includes("'=HYPERLINK"),
    'csv cell is neutralised',
  );
  const xlsx = new Uint8Array(
    await (await exp.buildFile(out.sales, 'Excel', 'Check')).arrayBuffer(),
  );
  ok(xlsx[0] === 0x50 && xlsx[1] === 0x4b, 'xlsx is a zip');
  const names = zip.listZip(xlsx).map((e) => e.name);
  ok(
    [
      '[Content_Types].xml',
      '_rels/.rels',
      'xl/workbook.xml',
      'xl/styles.xml',
      'xl/worksheets/sheet1.xml',
    ].every((n) => names.includes(n)),
    'xlsx has its parts: ' + names.length,
  );
  ok(zip.crc32(new TextEncoder().encode('123456789')) === 0xcbf43926, 'crc32 check value');
  const xl = new TextDecoder().decode(xlsx);
  ok(!/<t[^>]*>=|<t[^>]*>@/.test(xl), 'xlsx has no cell that starts as a formula');
  const pdf = new TextDecoder('latin1').decode(
    new Uint8Array(await (await exp.buildFile(out.sales, 'PDF', 'Check')).arrayBuffer()),
  );
  ok(
    pdf.startsWith('%PDF-1.4') && pdf.trimEnd().endsWith('%%EOF') && /\/Type \/Catalog/.test(pdf),
    'pdf structure',
  );
  const xrefAt = Number(/startxref\n(\d+)/.exec(pdf)[1]);
  ok(pdf.slice(xrefAt, xrefAt + 4) === 'xref', 'pdf xref offset points at the table');
  const count = Number(/\/Count (\d+)/.exec(pdf)[1]);
  ok(count >= 1 && (pdf.match(/\/Type \/Page /g) ?? []).length === count, 'pdf pages: ' + count);
  ok(!/[^\x00-\xff]/.test(pdf) && /Rs\./.test(pdf), 'pdf has no characters it cannot show');
  console.log(
    'xlsx',
    xlsx.length,
    'bytes,',
    names.length,
    'parts; pdf',
    pdf.length,
    'bytes,',
    count,
    'pages',
  );

  // 9. Saved reports, schedules, duplicates.
  const s0 = st.readAnalytics();
  ok(s0.saved.length === 4 && s0.schedules.length === 1, 'sample saved reports and schedule');
  const p = {
    preset: 'last7',
    range: dates.resolveRange('last7', today),
    compare: { mode: 'none' },
    grouping: 'day',
    filters: {},
  };
  const { id } = act.saveReport({
    name: 'Check report',
    description: '',
    kind: 'orders',
    params: p,
    config: null,
  });
  assert.throws(
    () =>
      act.saveReport({
        name: 'check REPORT',
        description: '',
        kind: 'orders',
        params: p,
        config: null,
      }),
    /exists/,
  );
  passed++;
  assert.throws(
    () =>
      act.saveReport({
        name: 'Bad',
        description: '',
        kind: 'orders',
        params: { ...p, range: { from: '2026-03-10', to: '2026-03-01' } },
        config: null,
      }),
    /range/,
  );
  passed++;
  assert.throws(
    () => act.saveReport({ name: 'N', description: '', kind: 'orders', params: p, config: null }),
    /Enter|at least|characters/i,
  );
  passed++;
  act.reportAction({ id, op: 'favorite' });
  ok(st.readAnalytics().saved.find((r) => r.id === id).favorite, 'favorite');
  act.reportAction({ id, op: 'duplicate' });
  ok(
    st.readAnalytics().saved.some((r) => r.name === 'Check report (copy)'),
    'duplicate gets a new name',
  );
  const sch = act.saveSchedule({
    name: 'Check schedule',
    reportId: id,
    format: 'CSV',
    frequency: 'Daily',
    date: today,
    time: '09:00',
    zone: 'Asia/Kolkata',
    period: 'last7',
    recipients: ['a@example.test'],
    active: true,
  });
  assert.throws(
    () =>
      act.saveSchedule({
        name: 'check schedule',
        reportId: id,
        format: 'CSV',
        frequency: 'Daily',
        date: today,
        time: '09:00',
        zone: 'Asia/Kolkata',
        period: 'last7',
        recipients: [],
        active: true,
      }),
    /exists/,
  );
  passed++;
  assert.throws(
    () =>
      act.saveSchedule({
        name: 'Old',
        reportId: id,
        format: 'CSV',
        frequency: 'One-time',
        date: '2020-01-01',
        time: '09:00',
        zone: 'Asia/Kolkata',
        period: 'last7',
        recipients: [],
        active: true,
      }),
    /future/,
  );
  passed++;
  assert.throws(
    () =>
      act.saveSchedule({
        name: 'Mail',
        reportId: id,
        format: 'CSV',
        frequency: 'Daily',
        date: today,
        time: '09:00',
        zone: 'Asia/Kolkata',
        period: 'last7',
        recipients: ['not-an-email'],
        active: true,
      }),
    /email/i,
  );
  passed++;
  assert.throws(() => act.reportAction({ id, op: 'delete' }), /schedule uses/);
  passed++;
  const next = st.readAnalytics().schedules.find((x) => x.id === sch.id).nextRunAt;
  ok(next > new Date().toISOString(), 'next run is in the future');
  const mon = st.nextOccurrence(
    'Monthly',
    '2026-01-31',
    '09:00',
    'Asia/Kolkata',
    '2026-02-01T00:00:00Z',
  );
  ok(
    mon.startsWith('2026-02-28'),
    'monthly run on the 31st lands on the last day of a short month: ' + mon,
  );
  ok(
    st
      .nextOccurrence('Quarterly', '2026-01-15', '09:00', 'Asia/Kolkata', '2026-01-16T00:00:00Z')
      .startsWith('2026-04-15'),
    'quarterly',
  );
  ok(
    st.nextOccurrence('One-time', '2020-01-01', '09:00', 'Asia/Kolkata', '2026-01-01T00:00:00Z') ===
      '',
    'one-time in the past has no run',
  );
  // Duplicate-run protection: a due schedule runs once, even when two triggers arrive together.
  const s1 = st.readAnalytics();
  s1.schedules.find((x) => x.id === sch.id).nextRunAt = new Date(Date.now() - 60_000).toISOString();
  st.saveAnalytics(s1);
  globalThis.indexedDB = undefined;
  const [a, b] = await Promise.all([act.processDue(), act.processDue()]);
  const ran = st.readAnalytics().schedules.find((x) => x.id === sch.id);
  ok(
    ran.runs.length === 1,
    'two simultaneous process-due calls made one run, got ' +
      ran.runs.length +
      ' (' +
      a.ran +
      ',' +
      b.ran +
      ')',
  );
  ok(ran.nextRunAt > new Date().toISOString(), 'the schedule moved to its next occurrence');
  ok(
    ran.runs[0].status === 'Failed' && /open|storage|indexedDB/i.test(ran.runs[0].note),
    'a file that cannot be stored is a failed run, not a lie: ' + ran.runs[0].note,
  );
  const e = st.readAnalytics().exports.at(-1);
  ok(e.status === 'Failed' && !e.artifact, 'failed export has no artifact');
  await assert.rejects(act.exportFile(e.id), /no file/);
  passed++;
  await assert.rejects(act.scheduleOp({ id: sch.id, op: 'bogus' }));
  passed++;
  await act.scheduleOp({ id: sch.id, op: 'disable' });
  ok(!st.readAnalytics().schedules.find((x) => x.id === sch.id).active, 'disable');
  ok((await act.processDue()).ran === 0, 'a disabled schedule does not run');
  await act.scheduleOp({ id: sch.id, op: 'delete' });
  act.reportAction({ id, op: 'delete' });
  ok(!st.readAnalytics().saved.some((r) => r.id === id), 'delete');
  console.log('PASS', passed, 'checks in', Date.now() - t0, 'ms');
} catch (e) {
  console.error('FAIL', e);
  process.exitCode = 1;
} finally {
  await vite.close();
}
