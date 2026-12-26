import { check, sum } from '@/modules/admin/orders/shared/domain';
import {
  type Batch,
  type Item,
  type StatementRecord,
  type Store,
  reconciliationStatuses,
} from '@/modules/admin/payments/shared/domain';

export type InternalRow = {
  reference: string;
  provider: string;
  amount: number;
  fee: number;
  status: string;
  date: string;
  imported: boolean;
};
type Status = (typeof reconciliationStatuses)[number];
export function hash(value: string) {
  let h = 7;
  for (let i = 0; i < value.length; i++) h = (Math.imul(h, 31) + value.charCodeAt(i)) >>> 0;
  return h;
}
/** Latest batch wins. Completing a batch never hides a remaining difference. */
export function reconciliationMap(p: Store) {
  const map = new Map<string, Status>();
  for (const b of p.batches)
    for (const i of b.items) {
      if (!i.internal || i.type === 'Duplicate Statement Record' || i.type === 'Already Reconciled')
        continue;
      map.set(
        i.internal,
        i.match === 'Matched'
          ? b.status === 'Completed'
            ? 'Reconciled'
            : 'Matched'
          : i.notes && b.status !== 'Completed'
            ? 'Under Review'
            : i.match === 'Partially Matched'
              ? 'Partially Matched'
              : 'Mismatch',
      );
    }
  return map;
}
/** Deterministic demo statement with a few deliberate discrepancies. */
export function syntheticStatement(rows: InternalRow[]): StatementRecord[] {
  const records = rows
    .filter((r) => r.status === 'Successful')
    .flatMap((r): StatementRecord[] => {
      const n = hash(r.reference);
      if (n % 29 === 0) return [];
      const record = {
        reference:
          n % 31 === 0 ? 'UTR-' + r.reference.replace(/^\w+-/, '') : r.provider || r.reference,
        amount: n % 37 === 0 && r.amount > 10000 ? r.amount - 10000 : r.amount,
        fee: n % 41 === 0 ? r.fee + 100 : r.fee,
        currency: 'INR',
        status: n % 43 === 0 ? 'Pending' : 'Successful',
      };
      return n % 47 === 0 ? [record, { ...record }] : [record];
    });
  if (rows.length)
    records.push({
      reference: 'STM-UNKNOWN-' + (hash(rows[0].reference) % 10000),
      amount: 49900,
      fee: 0,
      currency: 'INR',
      status: 'Successful',
    });
  return records;
}
export function matchBatch(
  b: Batch,
  rows: InternalRow[],
  reconciled: Set<string>,
  tolerance: number,
) {
  check(b.status === 'Draft', 'This batch is already matched.');
  const byReference = new Map(
    rows.flatMap((r) => [r.reference, r.provider].filter(Boolean).map((key) => [key, r] as const)),
  );
  const used = new Set<string>();
  const items: Omit<Item, 'id'>[] = b.records.map((s) => {
    const r = byReference.get(s.reference);
    const item: Omit<Item, 'id'> = {
      internal: r?.reference ?? '',
      statement: s.reference,
      expected: r?.amount ?? 0,
      amount: s.amount,
      expectedFee: r?.fee ?? 0,
      fee: s.fee,
      match: 'Mismatch',
      type: '',
      notes: '',
      linked: false,
    };
    if (!r) return { ...item, match: 'Unmatched', type: 'Missing Internal Transaction' };
    if (used.has(r.reference)) return { ...item, type: 'Duplicate Statement Record' };
    used.add(r.reference);
    if (reconciled.has(r.reference)) return { ...item, type: 'Already Reconciled' };
    if (s.currency !== 'INR') return { ...item, type: 'Currency Mismatch' };
    if (Math.abs(s.amount - r.amount) > tolerance) return { ...item, type: 'Amount Mismatch' };
    if (s.status.toLowerCase() !== r.status.toLowerCase())
      return { ...item, type: 'Status Mismatch' };
    if (Math.abs(s.fee - r.fee) > tolerance)
      return { ...item, match: 'Partially Matched', type: 'Fee Mismatch' };
    return { ...item, match: 'Matched' };
  });
  for (const r of rows)
    if (r.status === 'Successful' && !used.has(r.reference) && !reconciled.has(r.reference))
      items.push({
        internal: r.reference,
        statement: '',
        expected: r.amount,
        amount: 0,
        expectedFee: r.fee,
        fee: 0,
        match: 'Unmatched',
        type: 'Missing Statement Transaction',
        notes: '',
        linked: false,
      });
  b.items = items.map((x, i) => ({ ...x, id: b.id + '-' + (i + 1) }));
  b.status = 'In Review';
}
export function linkItem(b: Batch, item: Item, internal: string, tolerance: number) {
  const target = b.items.find(
    (x) => x.internal === internal && x.type === 'Missing Statement Transaction',
  );
  check(
    item.type === 'Missing Internal Transaction' && target,
    'Link an unknown statement record to an unmatched internal transaction in this batch.',
  );
  check(
    b.records.find((r) => r.reference === item.statement)?.currency === 'INR',
    'Currencies do not match.',
  );
  check(
    Math.abs(item.amount - target.expected) <= tolerance,
    'Amounts differ. Keep the discrepancy and add resolution notes.',
  );
  const feeOK = Math.abs(item.fee - target.expectedFee) <= tolerance;
  Object.assign(item, {
    internal,
    expected: target.expected,
    expectedFee: target.expectedFee,
    linked: true,
    match: feeOK ? 'Matched' : 'Partially Matched',
    type: feeOK ? '' : 'Fee Mismatch',
  });
  b.items = b.items.filter((x) => x !== target);
}
export function batchTotals(b: Batch) {
  const count = (match: Item['match']) => b.items.filter((i) => i.match === match).length;
  const internal = sum(
    b.items.filter((i) => !['Duplicate Statement Record', 'Already Reconciled'].includes(i.type)),
    (i) => i.expected,
  );
  const statement = sum(b.records, (r) => r.amount);
  const fees = sum(b.records, (r) => r.fee);
  return {
    records: b.records.length,
    matched: count('Matched'),
    unmatched: count('Unmatched'),
    mismatched: count('Mismatch') + count('Partially Matched'),
    internal,
    statement,
    fees,
    net: statement - fees,
    difference: b.status === 'Draft' ? 0 : statement - internal,
  };
}
