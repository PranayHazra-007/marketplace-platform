import type { Filters, Result, Row } from '@/modules/admin/customers/shared/contracts';
import { check, money, sum } from '@/modules/admin/orders/shared/domain';
import {
  collects,
  failures,
  lapsed,
  openAttempt,
  type Batch,
  type Config,
  type PaymentDetail,
  type Transaction,
} from '@/modules/admin/payments/shared/domain';
import { dispatchNetwork } from '@/modules/admin/warehouses/shared/services/repository';
import { customerData } from './customers';
import { readOrders } from './order-store';
import { requirements } from './payment-ledger';
import { batchTotals } from './payment-reconcile';
import {
  bundles,
  collection,
  findPayment,
  inside,
  localDay,
  readPayments,
  reconciler,
  type Bundle,
} from './payment-store';

const has = (value: string, term = '') => value.toLowerCase().includes(term.trim().toLowerCase());
const percent = (n: number, d: number) =>
  d ? ((100 * n) / d).toFixed(1) + '%' : 'No completed attempts';
/** Report name to the row builder that already produces its records. */
const reportSections: Record<string, string> = {
  'Payment transactions': 'transactions',
  'Successful payments': 'transactions',
  'Processing fees': 'transactions',
  'Pending payments': 'pending',
  'Failed payments': 'failed',
  'Payment attempts': 'attempts',
  'Payment methods': 'methods',
  'Payment providers': 'providers',
  'COD collections': 'cod',
  'COD remittances': 'remittances',
  'Wallet payments': 'wallet',
  Reconciliation: 'items',
  'Payment discrepancies': 'items',
  'Payment disputes': 'disputes',
  'Seller allocations': 'allocations',
  'Refund requirements': 'refunds',
};
function queueOf(b: Bundle) {
  if (!b.open || !b.figures.outstanding || b.payment.method === 'Cash on Delivery') return '';
  if (b.attempts.some(lapsed)) return 'Expired session';
  if (b.figures.authorized) return 'Awaiting capture';
  if (b.attempts.some(openAttempt)) return 'Awaiting confirmation';
  if (b.figures.net) return 'Partially paid';
  return b.attempts.at(-1)?.status === 'Expired' ? 'Expired session' : 'Awaiting payment';
}
export function paymentQuery(section: string, f: Filters = {}): Result {
  if (f.from && f.to) check(f.from <= f.to, 'Start date must be before the end date.');
  if (f.min && f.max) check(+f.min <= +f.max, 'Minimum exceeds maximum.');
  const p = readPayments();
  const report = f.report ?? '';
  const mode = report ? reportSections[report] : section;
  check(mode, 'Unknown payment report.');
  const status = reconciler(p);
  const rows: Row[] = [];
  const summary: Result['summary'] = {};
  const stores = new Set<string>();
  const methods = new Set(p.methods.map((m) => m.name));
  const selected = f.selected ? new Set(f.selected.split(',')) : null;
  const people = customerData().people;
  const person = (b: Pick<Bundle, 'customer' | 'code'>) => (report ? b.code : b.customer);
  const amountOK = (minor: number) =>
    (!f.min || minor >= +f.min * 100) && (!f.max || minor <= +f.max * 100);
  const add = (
    id: string,
    b: Bundle,
    values: Row['values'],
    context: Record<string, string> = {},
  ) => {
    if (selected && !selected.has(id)) return false;
    rows.push({
      id,
      customerId: b.payment.customerId,
      context: {
        order: b.payment.orderId,
        customerId: b.payment.customerId,
        editable: String(b.editable),
        outstanding: String(b.figures.outstanding),
        ...context,
      },
      values,
    });
    return true;
  };

  if (mode === 'overview') return overview(p, f, status);
  if (mode === 'reconciliation' || mode === 'items') {
    for (const b of p.batches) {
      if (
        !inside(b.createdAt, f.from, f.to) ||
        (f.source && b.source !== f.source) ||
        (f.batch && b.id !== f.batch)
      )
        continue;
      const t = batchTotals(b);
      if (mode === 'reconciliation') {
        if ((f.status && b.status !== f.status) || !has(b.id + b.source, f.search)) continue;
        rows.push({
          id: b.id,
          values: {
            Reference: b.id,
            Source: b.source,
            Period: b.from + ' to ' + b.to,
            Records: t.records,
            Matched: t.matched,
            Unmatched: t.unmatched,
            Mismatched: t.mismatched,
            'Internal (INR)': t.internal / 100,
            'Statement (INR)': t.statement / 100,
            'Difference (INR)': t.difference / 100,
            Status: b.status,
            Date: b.createdAt.slice(0, 10),
          },
        });
      } else itemRows(b, f, report === 'Payment discrepancies', rows);
    }
    summary.Records = rows.length;
    if (mode === 'items') {
      summary['Statement total'] = money(
        Math.round(sum(rows, (r) => Number(r.values['Statement (INR)'])) * 100),
      );
      summary['Net difference'] = money(
        Math.round(sum(rows, (r) => Number(r.values['Difference (INR)'])) * 100),
      );
    } else
      for (const s of ['Draft', 'In Review', 'Completed'])
        summary[s] = rows.filter((r) => r.values.Status === s).length;
    return finish(rows, summary, f, { source: [] });
  }
  if (mode === 'disputes') {
    for (const d of p.disputes) {
      const payment = p.payments.find((x) => x.id === d.paymentId);
      const code = people.get(d.customerId)?.code ?? '';
      const name = people.get(d.customerId)?.name ?? code;
      if (
        !inside(d.createdAt, f.from, f.to) ||
        (f.status && d.status !== f.status) ||
        (f.type && d.type !== f.type) ||
        (f.severity && d.severity !== f.severity) ||
        !amountOK(d.amount) ||
        !has([d.id, d.orderId, d.type, name, d.transactionReference].join(' '), f.search) ||
        !has(name + ' ' + code, f.customer) ||
        !has(d.orderId, f.order) ||
        (selected && !selected.has(d.id))
      )
        continue;
      rows.push({
        id: d.id,
        customerId: d.customerId,
        context: { order: d.orderId, customerId: d.customerId },
        values: {
          Dispute: d.id,
          'Payment reference': payment?.reference ?? d.paymentId.replace('PAY-', 'MOCK-'),
          Order: d.orderId,
          Customer: report ? code : name,
          Type: d.type,
          'Amount (INR)': d.amount / 100,
          Severity: d.severity,
          Reviewer: d.reviewer || 'Unassigned',
          Status: d.status,
          Date: d.createdAt,
        },
      });
    }
    for (const s of ['Open', 'Under Review', 'Evidence Required', 'Resolved', 'Closed'])
      summary[s] = rows.filter((r) => r.values.Status === s).length;
    summary['Disputed amount'] = money(
      Math.round(sum(rows, (r) => Number(r.values['Amount (INR)'])) * 100),
    );
    return finish(rows, summary, f, {});
  }

  type Group = {
    attempts: number;
    successful: number;
    completed: number;
    captured: number;
    fees: number;
    last: string;
  };
  const performance = new Map<string, Group>();
  const measure = (name: string) => {
    const g = performance.get(name) ?? {
      attempts: 0,
      successful: 0,
      completed: 0,
      captured: 0,
      fees: 0,
      last: '',
    };
    performance.set(name, g);
    return g;
  };
  let collected = 0;
  let expected = 0;
  let uncollected = 0;
  let pendingRemittance = 0;
  let remittedTotal = 0;
  let discrepancies = 0;
  let amountTotal = 0;
  let feeTotal = 0;
  let retried = 0;
  let recovered = 0;
  let expired = 0;
  let unresolved = 0;
  // Cash is remitted after its order date, so remittances filter on the event date alone.
  for (const b of bundles(p, mode === 'remittances' ? '' : f.from, f.to)) {
    const { payment, figures: v } = b;
    for (const s of b.sellers) stores.add(s.store);
    if (
      (f.customerId && payment.customerId !== f.customerId) ||
      !has(b.customer + ' ' + b.code, f.customer) ||
      !has(payment.orderId, f.order) ||
      (f.seller && !b.sellers.some((s) => s.store === f.seller)) ||
      (f.sellerId && !b.sellers.some((s) => s.sellerId === f.sellerId)) ||
      (f.payment && v.status !== f.payment) ||
      (f.search &&
        !has(
          [
            payment.reference,
            payment.orderId,
            b.customer,
            b.code,
            ...b.transactions.map((t) => t.reference),
            ...b.attempts.map((a) => a.id),
          ].join(' '),
          f.search,
        ))
    )
      continue;
    const methodOK = (x: { method: string; provider: string }) =>
      (!f.method || x.method === f.method) && (!f.provider || x.provider === f.provider);
    const common = {
      'Payment reference': payment.reference,
      Order: payment.orderId,
      Customer: person(b),
    };
    const transactionOK = (t: Transaction) =>
      methodOK(t) &&
      inside(t.date, f.from, f.to) &&
      (!f.type || t.type === f.type) &&
      (!f.status || t.status === f.status) &&
      amountOK(t.amount) &&
      (!f.reconciliation || status.of(t, b) === f.reconciliation);

    if (mode === 'transactions') {
      for (const t of b.transactions) {
        if (
          !transactionOK(t) ||
          (report && report !== 'Payment transactions' && !collects(t)) ||
          (report === 'Processing fees' && !t.fee)
        )
          continue;
        if (
          !add(
            t.id,
            b,
            {
              Transaction: t.reference,
              ...common,
              Method: t.method,
              Provider: t.provider,
              Type: t.type,
              'Amount (INR)': t.amount / 100,
              ...(report === 'Processing fees'
                ? { 'Fee (INR)': t.fee / 100, 'Net (INR)': (t.amount - t.fee) / 100 }
                : {}),
              Status: t.status,
              Payment: v.status,
              Reconciliation: status.of(t, b),
              Date: t.date,
            },
            { attempt: t.attemptId, failed: String(t.status === 'Failed') },
          )
        )
          continue;
        if (collects(t)) {
          collected += t.amount;
          feeTotal += t.fee;
        }
      }
    } else if (mode === 'pending') {
      const queue = queueOf(b);
      const a = b.attempts.at(-1);
      if (
        !queue ||
        !inside(payment.createdAt, f.from, f.to) ||
        (f.queue && queue !== f.queue) ||
        !methodOK(payment) ||
        !amountOK(v.outstanding)
      )
        continue;
      const open = b.attempts.find((x) => openAttempt(x));
      if (
        !add(
          payment.id,
          b,
          {
            ...common,
            Method: a?.method ?? payment.method,
            'Payable (INR)': v.obligation / 100,
            'Paid (INR)': v.net / 100,
            'Outstanding (INR)': v.outstanding / 100,
            Attempt: a?.status ?? 'None',
            Queue: queue,
            Date: payment.createdAt,
          },
          {
            attempt: open?.id ?? '',
            state: open?.status ?? '',
            lapsed: String(!!open && lapsed(open)),
            authorized: String(v.authorized),
          },
        )
      )
        continue;
      amountTotal += v.outstanding;
      summary[queue] = Number(summary[queue] ?? 0) + 1;
    } else if (mode === 'failed' || mode === 'attempts') {
      const failedOnes = b.attempts.filter((a) => a.status === 'Failed' || a.status === 'Expired');
      const matching = (mode === 'failed' ? failedOnes : b.attempts).filter(
        (a) =>
          methodOK(a) &&
          inside(a.initiatedAt, f.from, f.to) &&
          amountOK(a.requested) &&
          (!f.reason || a.failureReason === f.reason) &&
          (!f.attempt || a.status === f.attempt),
      );
      if (mode === 'failed' && matching.length) {
        const later = b.attempts
          .slice(b.attempts.indexOf(failedOnes[0]) + 1)
          .filter((a) => !openAttempt(a));
        retried += later.length;
        recovered += later.filter((a) => a.status === 'Successful').length;
        if (b.open && v.outstanding) unresolved++;
      }
      for (const a of matching) {
        if (
          !add(
            a.id,
            b,
            {
              Attempt: a.id,
              ...common,
              Number: a.number,
              Method: a.method,
              Provider: a.provider,
              'Amount (INR)': a.requested / 100,
              'Failure reason': a.failureReason || '—',
              Status: a.status,
              Payment: v.status,
              Date: a.initiatedAt,
            },
            { attempt: a.id },
          )
        )
          continue;
        amountTotal += a.requested;
        expired += Number(a.status === 'Expired');
      }
    } else if (mode === 'wallet') {
      for (const t of b.transactions) {
        if (
          t.methodType !== 'Wallet' ||
          !transactionOK(t) ||
          !['Wallet Debit', 'Corrective Reversal'].includes(t.type)
        )
          continue;
        const reversed = b.transactions.some(
          (x) => x.type === 'Corrective Reversal' && x.sourceReference === t.id,
        );
        if (
          add(
            t.id,
            b,
            {
              Transaction: t.reference,
              Customer: person(b),
              Order: payment.orderId,
              Wallet: 'wallet-' + payment.customerId,
              Type: t.type,
              'Amount (INR)': t.amount / 100,
              'Ledger reference': t.sourceReference,
              Status: t.status,
              Payment: v.status,
              Date: t.date,
            },
            { reversible: String(b.editable && t.type === 'Wallet Debit' && !reversed) },
          )
        )
          amountTotal += t.type === 'Wallet Debit' ? t.amount : -t.amount;
      }
    } else if (mode === 'cod' || mode === 'remittances') {
      const c = collection(p, b);
      if (!c) continue;
      if (mode === 'remittances') {
        for (const e of c.events) {
          if (e.kind !== 'remit' || !inside(e.date, f.from, f.to) || !amountOK(e.amount)) continue;
          if (
            add(e.id, b, {
              Remittance: e.reference,
              Collection: c.id,
              ...common,
              Collector: e.collector,
              'Remitted (INR)': e.amount / 100,
              'Remaining reason': e.reason || '—',
              Reconciliation: status.remittance(e.id, e.date),
              Date: e.date,
            })
          )
            amountTotal += e.amount;
        }
        continue;
      }
      if (
        !inside(payment.createdAt, f.from, f.to) ||
        (f.collection && c.status !== f.collection) ||
        (f.remittance && c.remittance !== f.remittance) ||
        !amountOK(c.expected)
      )
        continue;
      if (
        !add(
          c.id,
          b,
          {
            Collection: c.id,
            Order: payment.orderId,
            Customer: person(b),
            'Expected (INR)': c.expected / 100,
            'Collected (INR)': c.collected / 100,
            'Remitted (INR)': c.remitted / 100,
            'Outstanding (INR)': c.outstanding / 100,
            Status: c.status,
            Remittance: c.remittance,
            Collector: c.collector || '—',
            Date: payment.createdAt,
          },
          { eligible: String(b.editable ? c.eligible : 0), held: String(c.collected - c.remitted) },
        )
      )
        continue;
      expected += c.expected;
      collected += c.collected;
      uncollected += c.outstanding;
      pendingRemittance += c.collected - c.remitted;
      remittedTotal += c.remitted;
      discrepancies += Number(!!c.discrepancy);
    } else if (mode === 'allocations') {
      for (const x of b.allocations) {
        const t = b.transactions.find((y) => y.id === x.transactionReference);
        if (
          (f.seller && x.store !== f.seller) ||
          (f.sellerId && x.sellerId !== f.sellerId) ||
          !t ||
          !transactionOK(t)
        )
          continue;
        if (
          add(
            x.id,
            b,
            {
              Allocation: x.id,
              Transaction: x.transactionReference,
              ...common,
              'Seller order': x.sellerOrderId,
              Seller: x.store,
              Type: x.type,
              'Allocated (INR)': x.amount / 100,
              Date: x.createdAt,
            },
            { sellerId: x.sellerId },
          )
        )
          amountTotal += x.amount;
      }
    } else if (mode === 'methods' || mode === 'providers') {
      for (const a of b.attempts) {
        if (!methodOK(a) || openAttempt(a) || !inside(a.initiatedAt, f.from, f.to)) continue;
        const g = measure(mode === 'methods' ? a.method : a.provider);
        g.completed++;
        g.successful += Number(a.status === 'Successful');
      }
      for (const t of b.transactions) {
        if (!transactionOK(t)) continue;
        const g = measure(mode === 'methods' ? t.method : t.provider);
        g.attempts++;
        if (collects(t)) {
          g.captured += t.amount;
          g.fees += t.fee;
          if (t.date > g.last) g.last = t.date;
        }
      }
    }
  }
  if (mode === 'refunds')
    for (const o of readOrders().orders)
      for (const r of requirements(p, o)) {
        const payment = p.payments.find((x) => x.orderId === o.id)!;
        if (
          !inside(r.createdAt, f.from, f.to) ||
          !amountOK(r.amount) ||
          !has([r.id, o.id, o.customer, payment.reference].join(' '), f.search) ||
          !has(o.customer + ' ' + o.code, f.customer) ||
          !has(o.id, f.order)
        )
          continue;
        rows.push({
          id: r.id,
          context: { order: o.id },
          values: {
            Requirement: r.id,
            Order: o.id,
            'Payment reference': payment.reference,
            Customer: o.code,
            Source: r.source,
            'Source reference': r.sourceId,
            'Amount (INR)': r.amount / 100,
            'Remaining (INR)': r.remaining / 100,
            Status: r.status,
            Date: r.createdAt,
          },
        });
        amountTotal += r.remaining;
      }
  if (mode === 'methods' && !report)
    for (const m of [...p.methods].sort((a, b) => a.order - b.order)) {
      if (!has(m.name + m.code, f.search) || (f.active && String(m.active) !== f.active)) continue;
      const g = measure(m.name);
      rows.push({
        id: m.id,
        context: { active: String(m.active) },
        values: {
          Method: m.name,
          Code: m.code,
          Type: m.type,
          'Minimum (INR)': m.minimum / 100,
          'Maximum (INR)': m.maximum / 100,
          Fee: m.feeBasisPoints / 100 + '% + ' + money(m.feeFixed),
          'Captured (INR)': g.captured / 100,
          'Success rate': g.completed ? percent(g.successful, g.completed) : 'No attempts',
          Position: m.order + 1,
          Status: m.active ? 'Active' : 'Inactive',
        },
      });
    }
  else if (mode === 'methods' || mode === 'providers')
    for (const [name, g] of performance)
      rows.push({
        id: name,
        values: {
          [mode === 'methods' ? 'Method' : 'Provider']: name,
          Transactions: g.attempts,
          'Captured (INR)': g.captured / 100,
          'Fees (INR)': g.fees / 100,
          'Success rate': g.completed ? percent(g.successful, g.completed) : 'No attempts',
          'Last captured': g.last || '—',
        },
      });

  summary.Records = rows.length;
  if (mode === 'transactions')
    Object.assign(summary, {
      Collected: money(collected),
      'Processing fees': money(feeTotal),
      'Net of fees': money(collected - feeTotal),
    });
  if (mode === 'pending') Object.assign(summary, { Outstanding: money(amountTotal) });
  if (mode === 'attempts') summary.Requested = money(amountTotal);
  if (mode === 'failed')
    Object.assign(summary, {
      'Orders still outstanding': unresolved,
      'Retry success rate': retried ? percent(recovered, retried) : 'No retries',
      'Failed amount': money(amountTotal),
      'Expired attempts': expired,
    });
  if (mode === 'wallet') summary['Net wallet payments'] = money(amountTotal);
  if (mode === 'cod')
    Object.assign(summary, {
      Expected: money(expected),
      Collected: money(collected),
      Uncollected: money(uncollected),
      'Pending remittance': money(pendingRemittance),
      Remitted: money(remittedTotal),
      Discrepancies: discrepancies,
    });
  if (mode === 'remittances') summary.Remitted = money(amountTotal);
  if (mode === 'allocations') summary['Net allocated'] = money(amountTotal);
  if (mode === 'refunds') summary['Pending refunds'] = money(amountTotal);
  if (mode === 'methods' || mode === 'providers')
    Object.assign(summary, {
      Captured: money(sum([...performance.values()], (g) => g.captured)),
      Fees: money(sum([...performance.values()], (g) => g.fees)),
    });
  return finish(
    rows,
    summary,
    f,
    {
      method: [...methods],
      provider: p.providers.map((x) => x.name),
      seller: [...stores],
      reason: Object.values(failures),
    },
    mode === 'methods' ? 'Position' : mode === 'providers' ? 'Provider' : 'Date',
  );
}
function itemRows(b: Batch, f: Filters, onlyDifferences: boolean, rows: Row[]) {
  for (const i of b.items) {
    if (
      (onlyDifferences && i.match === 'Matched') ||
      (f.match && i.match !== f.match) ||
      (f.issue && i.type !== f.issue) ||
      !has([i.internal, i.statement, i.type, b.id].join(' '), f.search)
    )
      continue;
    rows.push({
      id: i.id,
      context: { batch: b.id, internal: i.internal, match: i.match, type: i.type },
      values: {
        Item: i.id,
        Internal: i.internal || '—',
        Statement: i.statement || '—',
        'Expected (INR)': i.expected / 100,
        'Statement (INR)': i.amount / 100,
        'Expected fee (INR)': i.expectedFee / 100,
        'Statement fee (INR)': i.fee / 100,
        'Net remitted (INR)': (i.amount - i.fee) / 100,
        'Difference (INR)': (i.amount - i.expected) / 100,
        Status: i.match,
        Discrepancy: i.type || '—',
        Notes: i.notes || (i.linked ? 'Linked manually' : '—'),
        Date: b.createdAt,
      },
    });
  }
}
function finish(
  rows: Row[],
  summary: Result['summary'],
  f: Filters,
  options: Result['options'],
  fallback = 'Date',
): Result {
  const key = f.sort && rows[0] && f.sort in rows[0].values ? f.sort : fallback;
  const direction = f.dir === 'asc' || (!f.dir && fallback !== 'Date') ? 1 : -1;
  if (rows[0] && key in rows[0].values)
    rows.sort((a, b) => {
      const x = a.values[key] ?? '';
      const y = b.values[key] ?? '';
      return direction * (x < y ? -1 : x > y ? 1 : 0);
    });
  const offset = Math.max(0, (Number(f.page) || 1) - 1) * 15;
  const page = f.export ? rows : rows.slice(offset, offset + 15);
  if (!f.export && !f.report) {
    const { people } = customerData();
    for (const r of page) r.image = people.get(r.customerId ?? '')?.image;
  }
  return {
    rows: page,
    total: rows.length,
    summary,
    charts: {},
    panels: {},
    options: Object.fromEntries(Object.entries(options).map(([k, v]) => [k, v.sort()])),
  };
}

function overview(
  p: ReturnType<typeof readPayments>,
  f: Filters,
  status: ReturnType<typeof reconciler>,
): Result {
  const charts: Result['charts'] = {};
  const panels: Result['panels'] = Object.fromEntries(
    [
      'Recent transactions',
      'Pending payments',
      'Recent failed payments',
      'Unreconciled transactions',
      'Outstanding COD collections',
      'Open disputes',
      'Pending refund requirements',
    ].map((name) => [name, []]),
  );
  const add = (name: string, key: string, n = 1) => {
    const c = (charts[name] ??= Object.create(null) as Record<string, number>);
    c[key] = (c[key] ?? 0) + n;
  };
  const recent: Record<string, { date: string; row: Row }[]> = {};
  const show = (name: string, id: string, date: string, label: string, detail: string) =>
    (recent[name] ??= []).push({ date, row: { id, values: { Record: label, Detail: detail } } });
  let transactions = 0,
    external = 0,
    successful = 0,
    completed = 0,
    captures = 0,
    failed = 0,
    pending = 0,
    outstanding = 0,
    cash = 0,
    awaiting = 0,
    wallet = 0,
    refunds = 0,
    fees = 0,
    unreconciled = 0;
  for (const b of bundles(p, '', f.to)) {
    const active = inside(b.payment.createdAt, f.from, f.to);
    const id = b.payment.orderId;
    if (active || b.payment.method === 'Cash on Delivery') {
      const c = collection(p, b);
      if (c) {
        if (active) {
          awaiting += c.collected - c.remitted;
          if (c.outstanding)
            show(
              'Outstanding COD collections',
              c.id,
              b.payment.createdAt,
              c.id,
              money(c.outstanding),
            );
        }
        for (const e of c.events)
          if (e.kind === 'remit' && inside(e.date, f.from, f.to))
            add('COD remittance (INR)', localDay(e.date), e.amount / 100);
      }
    }
    if (active && b.open) {
      outstanding += b.figures.outstanding;
      if (queueOf(b))
        show(
          'Pending payments',
          b.payment.id,
          b.payment.createdAt,
          id,
          money(b.figures.outstanding) + ' · ' + queueOf(b),
        );
    }
    for (const a of b.attempts) {
      if (!inside(a.initiatedAt, f.from, f.to)) continue;
      if (openAttempt(a)) {
        pending += a.requested;
        continue;
      }
      completed++;
      const good = a.status === 'Successful';
      successful += Number(good);
      add(good ? 'Successful attempts' : 'Failed attempts', localDay(a.initiatedAt));
      add(good ? 'Provider successes' : 'Provider failures', a.provider);
      if (a.status === 'Failed' || a.status === 'Expired') {
        failed++;
        add('Failure reasons', a.failureReason);
        show('Recent failed payments', a.id, a.completedAt, id, a.failureReason);
      }
    }
    for (const t of b.transactions) {
      if (!inside(t.date, f.from, f.to)) continue;
      transactions++;
      show('Recent transactions', t.id, t.date, t.reference, money(t.amount) + ' · ' + t.status);
      if (t.type === 'Refund Reference' && t.status === 'Successful') refunds += t.amount;
      if (!collects(t)) continue;
      const state = status.of(t, b);
      captures++;
      fees += t.fee;
      add('Payment methods (INR)', t.method, t.amount / 100);
      add('Reconciliation', state);
      if (state !== 'Reconciled') {
        unreconciled++;
        show('Unreconciled transactions', t.id, t.date, t.reference, state);
      }
      if (t.type === 'Wallet Debit') {
        wallet += t.amount;
        continue;
      }
      external += t.amount;
      const isCash = t.methodType === 'Cash on Delivery';
      if (isCash) cash += t.amount;
      add('Collection (INR)', localDay(t.date), t.amount / 100);
      add('Online vs COD (INR)', isCash ? 'Cash on Delivery' : 'Online', t.amount / 100);
    }
  }
  for (const d of p.disputes)
    if (!['Resolved', 'Closed'].includes(d.status))
      show('Open disputes', d.id, d.createdAt, d.id, d.type + ' · ' + money(d.amount));
  for (const o of readOrders().orders)
    for (const r of requirements(p, o))
      if (r.remaining)
        show('Pending refund requirements', r.id, r.createdAt, o.id, money(r.remaining));
  for (const [name, list] of Object.entries(recent))
    panels[name] = list
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 5)
      .map((x) => x.row);
  const summary = {
    'Total transactions': transactions,
    'Collected (excl. wallet)': money(external),
    'Successful payments': captures,
    'Pending payment amount': money(pending),
    'Failed payments': failed,
    'Outstanding order payments': money(outstanding),
    'COD collected': money(cash),
    'COD awaiting remittance': money(awaiting),
    'Wallet payments': money(wallet),
    'Completed refunds': money(refunds),
    'Processing fees': money(fees),
    'Unreconciled transactions': unreconciled,
    'Payment success rate': percent(successful, completed),
  };
  const rows = Object.entries(summary).map(([Metric, Value]) => ({
    id: Metric,
    values: { Metric, Value, From: f.from ?? '', To: f.to ?? '' },
  }));
  return { rows, total: rows.length, summary, charts, panels, options: {} };
}

export function paymentDetail(id: string): PaymentDetail {
  const p = readPayments();
  const { order, bundle } = findPayment(p, id);
  const status = reconciler(p);
  const refs = new Set(bundle.transactions.map((t) => t.id));
  const cash = collection(p, bundle);
  for (const e of cash?.events ?? []) refs.add(e.id);
  const imported = !p.payments.some((x) => x.id === bundle.payment.id);
  return {
    payment: bundle.payment,
    order,
    figures: bundle.figures,
    transaction: bundle.transactions.find((t) => t.id === id),
    attempts: bundle.attempts,
    transactions: bundle.transactions.map((t) => ({ ...t, reconciliation: status.of(t, bundle) })),
    allocations: bundle.allocations,
    requirements: requirements(p, order),
    disputes: p.disputes.filter((d) => d.paymentId === bundle.payment.id),
    items: p.batches.flatMap((b) =>
      b.items.filter((i) => refs.has(i.internal)).map((i) => ({ ...i, batchId: b.id })),
    ),
    events: [
      ...p.events.filter((e) => e.paymentId === bundle.payment.id),
      // Imported payments have no recorded history beyond their snapshot transactions.
      ...(imported
        ? [...bundle.transactions].reverse().map((t) => ({
            id: 'PEV-' + t.id,
            paymentId: t.paymentId,
            type: t.type,
            reference: t.id,
            description: 'Imported snapshot',
            previous: '',
            next: t.status,
            by: t.by,
            date: t.date,
          }))
        : []),
    ],
    collection: cash ?? undefined,
    editable: bundle.editable,
  };
}
export function batchDetail(id: string) {
  const b = readPayments().batches.find((x) => x.id === id);
  check(b, 'Reconciliation batch not found.');
  return { ...b, totals: batchTotals(b) };
}
export function paymentConfig(): Config {
  const p = readPayments();
  const { settings, groups } = customerData().state;
  return {
    settings: { ...p.settings, allowCOD: readOrders().settings.allowCOD, wallet: settings.wallet },
    methods: [...p.methods].sort((a, b) => a.order - b.order),
    providers: p.providers,
    groups: groups.filter((g) => g.active).map(({ id, name }) => ({ id, name })),
    locations: dispatchNetwork().warehouses.map(({ id, name }) => ({ id, name })),
  };
}
