import { shiftDay, todayKey } from '../../dashboard/utils/dates';
import { money } from '../../orders/shared/domain';
import type { Ask as BaseAsk, Form } from '../../payments/shared/asks';
import { rupees, toMinor } from '../../payments/shared/format';
import { windows } from '../../shipping/shared/domain';
import {
  held,
  issued,
  outcomes,
  type Command,
  type Disposition,
  type Outcome,
  type RefundCase,
  type ReturnItem,
} from './domain';

export type Ask = BaseAsk<Command>;
const text = (d: Form, key: string) => String(d[key] ?? '');
type Reasoned =
  | 'reject'
  | 'request'
  | 'reopen'
  | 'cancel'
  | 'resolve'
  | 'fail'
  | 'cancelPickup'
  | 'hold'
  | 'recover'
  | 'rejectRefund'
  | 'closeRefund'
  | 'cancelRefund';
/** Commands that only need a written reason. */
const reasoned =
  (action: Reasoned, title: string, description: string, destructive = true) =>
  (id: string): Ask => ({
    title: title + ' ' + id,
    description,
    destructive,
    data: { reason: '' },
    submit: (d) => ({ action, id, reason: text(d, 'reason') }),
  });
const plain =
  (
    action: 'review' | 'inspect' | 'pick' | 'pack' | 'delivered' | 'finish',
    title: string,
    description: string,
  ) =>
  (id: string): Ask => ({
    title: title + ' ' + id,
    description,
    submit: () => ({ action, id }),
  });
export const asks = {
  reject: reasoned(
    'reject',
    'Reject return',
    'The customer sees this reason. No stock or money changes.',
  ),
  request: reasoned(
    'request',
    'Request information for',
    'The request waits until the customer response is recorded.',
    false,
  ),
  reopen: reasoned(
    'reopen',
    'Reopen review of',
    'The return goes back to Under Review. The earlier decision stays in the history.',
    false,
  ),
  cancel: reasoned(
    'cancel',
    'Cancel return',
    'The units can be returned again within the policy window.',
  ),
  resolve: reasoned(
    'resolve',
    'Close return',
    'Use this when nothing is left to collect, refund or replace.',
  ),
  fail: reasoned('fail', 'Record failed pickup', 'The failed visit stays on the record.'),
  cancelPickup: reasoned(
    'cancelPickup',
    'Cancel pickup',
    'The return goes back to Awaiting Pickup, so another pickup can be created.',
  ),
  hold: reasoned(
    'hold',
    'Report exception for',
    'The replacement stops until the exception is resolved.',
  ),
  recover: reasoned(
    'recover',
    'Resolve exception of',
    'Before dispatch, the reservation is released and the stock can be allocated again.',
    false,
  ),
  rejectRefund: reasoned(
    'rejectRefund',
    'Reject refund',
    'The money stays with the order. Nothing is sent.',
  ),
  closeRefund: reasoned(
    'closeRefund',
    'Close remaining balance of',
    'Money that was already refunded stays refunded. The rest is no longer owed.',
  ),
  cancelRefund: reasoned(
    'cancelRefund',
    'Cancel refund',
    'The pending transaction ends without moving money.',
  ),
  review: plain('review', 'Start review of', 'You are recorded as the reviewer.'),
  inspect: plain('inspect', 'Start inspection', 'You are recorded as the inspector.'),
  pick: plain('pick', 'Pick', 'Records that every reserved unit was picked.'),
  pack: plain('pack', 'Pack', 'Records that every picked unit was packed.'),
  delivered: plain(
    'delivered',
    'Confirm delivery of',
    'Simulated delivery. No courier is contacted.',
  ),
  finish: plain(
    'finish',
    'Complete',
    'The replacement ends here. It is not counted as a new sale.',
  ),
  note: (id: string): Ask => ({
    title: 'Add internal note',
    data: { note: '' },
    submit: (d) => ({ action: 'note', id, note: text(d, 'note') }),
  }),
  refundNote: (id: string): Ask => ({
    title: 'Add internal note',
    data: { note: '' },
    submit: (d) => ({ action: 'noteRefund', id, note: text(d, 'note') }),
  }),
  assign: (id: string, collector: string): Ask => ({
    title: 'Assign mock collector',
    data: { collector: collector || 'Demo Collector 01' },
    submit: (d) => ({ action: 'assign', id, collector: text(d, 'collector') }),
  }),
  schedule: (id: string): Ask => ({
    title: 'Reschedule pickup ' + id,
    data: { date: shiftDay(todayKey(), 1), window: windows[0], reason: '' },
    choices: { window: windows },
    submit: (d) => ({
      action: 'schedule',
      id,
      date: text(d, 'date'),
      window: d.window as (typeof windows)[number],
      reason: text(d, 'reason'),
    }),
  }),
  track: (id: string, status: 'In Transit' | 'Arrived'): Ask => ({
    title: status === 'Arrived' ? 'Confirm warehouse arrival' : 'Simulate reverse transit',
    description: 'No courier is contacted.',
    data: { location: status === 'Arrived' ? 'Return dock (simulated)' : 'City hub (simulated)' },
    submit: (d) => ({ action: 'track', id, status, location: text(d, 'location') }),
  }),
  release: (id: string, item: ReturnItem, from: Disposition, quantity: number): Ask => ({
    title: 'Decide on held units of ' + item.sku,
    description: quantity + ' units are "' + from + '". Restocked units become available stock.',
    data: { decision: 'Restock as Sellable', quantity, reason: '' },
    choices: { decision: ['Restock as Sellable', ...issued, ...held.filter((d) => d !== from)] },
    submit: (d) => ({
      action: 'release',
      id,
      itemId: item.itemId,
      from,
      to: d.decision as Disposition,
      quantity: Number(d.quantity),
      reason: text(d, 'reason'),
    }),
  }),
  allocate: (id: string): Ask => ({
    title: 'Allocate stock for ' + id,
    description: 'Reserves the units in one warehouse. Stock is deducted at dispatch.',
    submit: () => ({ action: 'allocate', id, warehouseId: '' }),
  }),
  cancelReplacement: (id: string): Ask => ({
    title: 'Cancel replacement ' + id,
    description: 'Reserved stock is released. You can refund the customer instead.',
    destructive: true,
    data: { reason: '', refundInstead: true },
    submit: (d) => ({
      action: 'cancelReplacement',
      id,
      reason: text(d, 'reason'),
      refund: !!d.refundInstead,
    }),
  }),
  approveRefund: (r: Pick<RefundCase, 'id' | 'amount' | 'approved'>): Ask => ({
    title: 'Approve refund ' + r.id,
    description:
      'Up to ' +
      money(r.amount) +
      ' can be approved.' +
      (r.approved ? ' ' + money(r.approved) + ' is approved now. Enter the new total.' : '') +
      ' Approval does not send money.',
    data: { amount: rupees(r.amount), notes: '' },
    submit: (d) => ({
      action: 'approveRefund',
      id: r.id,
      amount: toMinor(Number(d.amount)),
      notes: text(d, 'notes'),
    }),
  }),
  settle: (id: string): Ask => ({
    title: 'Simulate the result of ' + id,
    description: 'Success posts the refund once. No bank or gateway is contacted.',
    data: { outcome: 'Success' },
    choices: { outcome: ['Success', 'Failed'] },
    submit: (d) => ({ action: 'settleRefund', id, outcome: d.outcome as 'Success' | 'Failed' }),
  }),
  retry: (id: string): Ask => {
    const key = crypto.randomUUID();
    return {
      title: 'Retry refund ' + id,
      description: 'Creates a new transaction. The failed one stays in the history.',
      data: { outcome: 'Success' },
      choices: { outcome: outcomes },
      submit: (d) => ({ action: 'retryRefund', id, outcome: d.outcome as Outcome, key }),
    };
  },
  require: (orderId = ''): Ask => {
    const key = crypto.randomUUID();
    return {
      title: 'Request compensation or correction',
      description:
        'For money that is owed without a returned product. The refund still needs approval.',
      data: { orderId, kind: 'Compensation', amount: 0, reason: '' },
      choices: { kind: ['Compensation', 'Correction'] },
      submit: (d) => ({
        action: 'require',
        orderId: text(d, 'orderId').trim(),
        kind: d.kind as 'Compensation' | 'Correction',
        amount: toMinor(Number(d.amount)),
        reason: text(d, 'reason'),
        key,
      }),
    };
  },
  adjust: (returnId: string): Ask => {
    const key = crypto.randomUUID();
    return {
      title: 'Post seller adjustment for ' + returnId,
      description:
        'A positive amount credits the seller. A negative post-settlement amount recovers money. No payout is made.',
      data: { type: 'Post-settlement Adjustment', amount: 0, reason: '' },
      choices: { type: ['Post-settlement Adjustment', 'Platform-funded Compensation'] },
      submit: (d) => ({
        action: 'adjust',
        returnId,
        type: d.type as 'Post-settlement Adjustment',
        amount: Math.sign(Number(d.amount)) * toMinor(Math.abs(Number(d.amount))),
        reverses: '',
        reason: text(d, 'reason'),
        key,
      }),
    };
  },
  correct: (returnId: string, reverses: string): Ask => {
    const key = crypto.randomUUID();
    return {
      title: 'Correct adjustment ' + reverses,
      description: 'Posts the opposite amounts. The original adjustment is never changed.',
      destructive: true,
      data: { reason: '' },
      submit: (d) => ({
        action: 'adjust',
        returnId,
        type: 'Corrective Adjustment',
        amount: 0,
        reverses,
        reason: text(d, 'reason'),
        key,
      }),
    };
  },
  activate: (id: string, name: string, active: boolean): Ask => ({
    title: (active ? 'Activate ' : 'Deactivate ') + name,
    description: 'Orders that were placed before keep their own policy snapshot.',
    destructive: !active,
    submit: () => ({ action: 'activate', id, active }),
  }),
};
