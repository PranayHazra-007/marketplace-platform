import { shiftDay, todayKey } from '../../dashboard/utils/dates';
import { money } from '../../orders/shared/domain';
import type { Ask as BaseAsk, Form } from '../../payments/shared/asks';
import { rupees, toMinor } from '../../payments/shared/format';
import {
  failureReasons,
  nextEvents,
  proofMethods,
  rtoReasons,
  windows,
  type Command,
  type Config,
  type Settings,
  type Shipment,
} from './domain';

export type Ask = BaseAsk<Command>;
type Action = Command['action'];
type Input<A extends Action> = Extract<Command, { action: A }>;
const text = (d: Form, key: string) => String(d[key] ?? '');
/** Commands that only need a written reason. */
const reasoned =
  (
    action: 'cancel' | 'pickupFailed' | 'pickupCancel' | 'unassign' | 'rtoCancel',
    title: string,
    description: string,
  ) =>
  (id: string): Ask => ({
    title,
    description,
    destructive: true,
    data: { reason: '' },
    submit: (d) => ({ action, id, reason: text(d, 'reason') }),
  });
const auto = 'Least busy agent';
const carrier = 'Partner carrier';
const agentNames = (c: Config) =>
  c.agents.map(
    (a) => a.name + ' · ' + (a.status === 'Available' ? a.active + ' active' : a.status),
  );
function agentOf(c: Config, value: string) {
  if (value === auto) return 'auto';
  return value === carrier ? '' : (c.agents[agentNames(c).indexOf(value)]?.id ?? '');
}
export const asks = {
  cancel: reasoned(
    'cancel',
    'Cancel shipment',
    'The items stay reserved and can join another shipment. The record is kept.',
  ),
  pickupFailed: reasoned(
    'pickupFailed',
    'Record failed pickup',
    'The shipments wait until the pickup is rescheduled or cancelled.',
  ),
  pickupCancel: reasoned(
    'pickupCancel',
    'Cancel pickup',
    'Every shipment in it returns to Awaiting Pickup.',
  ),
  unassign: reasoned('unassign', 'Cancel assignment', 'The shipment can then be assigned again.'),
  rtoCancel: reasoned(
    'rtoCancel',
    'Cancel return to origin',
    'The shipment goes back to its previous status.',
  ),
  submit: (id: string): Ask => ({
    title: 'Submit draft shipment',
    description: 'A simulated AWB and tracking number are generated. No courier is contacted.',
    submit: () => ({ action: 'submit', id }),
  }),
  collector: (id: string, current: string): Ask => ({
    title: 'Assign mock collector',
    data: { collector: current || 'Demo Collector 01' },
    submit: (d) => ({ action: 'collector', id, collector: text(d, 'collector') }),
  }),
  picked: (id: string, packages: number, confirm: boolean): Ask => ({
    title: 'Confirm pickup',
    description:
      packages +
      ' packages are expected. This records the warehouse dispatch once and issues the reserved stock.',
    data: { packagesCounted: packages, ...(confirm ? { handOverConfirmed: false } : {}) },
    submit: (d) => ({
      action: 'picked',
      id,
      packages: Number(d.packagesCounted),
      confirmed: !!d.handOverConfirmed,
    }),
  }),
  pickupLater: (id: string, s: Settings): Ask => ({
    title: 'Reschedule pickup',
    data: { date: shiftDay(todayKey(), 1), window: s.pickupWindow, reason: '' },
    choices: { window: windows },
    submit: (d) => ({
      action: 'pickupLater',
      id,
      date: text(d, 'date'),
      window: d.window as Input<'pickupLater'>['window'],
      reason: text(d, 'reason'),
    }),
  }),
  assign: (shipmentId: string, c: Config, expected = ''): Ask => ({
    title: 'Assign delivery to ' + shipmentId,
    description:
      'Platform agents deliver for the platform or a hybrid partner. Other partners use their own carrier.',
    data: {
      assignee: c.settings.strategy === 'Manual' ? agentNames(c)[0] : auto,
      expected: expected > todayKey() ? expected : todayKey(),
    },
    choices: { assignee: [auto, carrier, ...agentNames(c)] },
    submit: (d) => ({
      action: 'assign',
      shipmentId,
      agentId: agentOf(c, text(d, 'assignee')),
      expected: text(d, 'expected'),
    }),
  }),
  accept: (id: string): Ask => ({
    title: 'Accept assignment',
    description: 'Records that the assignee accepted this delivery.',
    submit: () => ({ action: 'accept', id }),
  }),
  reassign: (id: string, c: Config): Ask => ({
    title: 'Reassign delivery',
    description: 'The earlier assignee stays in the assignment history.',
    data: { assignee: agentNames(c)[0], reason: '' },
    choices: { assignee: [carrier, ...agentNames(c)] },
    submit: (d) => ({
      action: 'reassign',
      id,
      agentId: agentOf(c, text(d, 'assignee')),
      reason: text(d, 'reason'),
    }),
  }),
  track: (t: Pick<Shipment, 'id' | 'status' | 'city' | 'warehouse'>): Ask => ({
    title: 'Simulate tracking event',
    description: 'No courier is contacted. Repeating a provider reference adds no second event.',
    data: {
      status: nextEvents(t)[0] ?? '',
      location: t.city + ' hub (simulated)',
      description: '',
      providerReference: '',
    },
    choices: { status: nextEvents(t) },
    submit: (d) => ({
      action: 'track',
      id: t.id,
      status: d.status as Shipment['status'],
      location: text(d, 'location'),
      description: text(d, 'description'),
      reference: text(d, 'providerReference'),
      date: '',
    }),
  }),
  deliver: (id: string, units: number, due: number, s: Settings): Ask => ({
    title: 'Confirm delivery',
    description:
      'Proof is simulated. The demonstration OTP is ' +
      s.otp +
      '. ' +
      (due ? money(due) + ' cash is due and is recorded once in COD Payments.' : 'No cash is due.'),
    data: {
      proofMethod: proofMethods[0],
      recipientReference: '',
      simulatedOtp: '',
      mockEvidenceReference: '',
      notes: '',
      deliveredUnits: units,
      ...(due
        ? { 'cashCollected(INR)': rupees(due), shortageReason: '', cashCountConfirmed: false }
        : {}),
    },
    choices: { proofMethod: proofMethods },
    submit: (d) => ({
      action: 'deliver',
      id,
      method: d.proofMethod as (typeof proofMethods)[number],
      recipient: text(d, 'recipientReference'),
      otp: text(d, 'simulatedOtp'),
      media: text(d, 'mockEvidenceReference'),
      notes: text(d, 'notes'),
      units: Number(d.deliveredUnits),
      collected: due ? toMinor(Number(d['cashCollected(INR)'])) : 0,
      collectionReason: text(d, 'shortageReason'),
      cashConfirmed: !!d.cashCountConfirmed,
    }),
  }),
  fail: (id: string): Ask => ({
    title: 'Record failed attempt',
    description:
      'Stock is not restored and no refund is created. Lost and damaged packages leave the delivery flow.',
    destructive: true,
    data: { reason: failureReasons[0], notes: '', evidenceReference: '' },
    choices: { reason: failureReasons },
    submit: (d) => ({
      action: 'fail',
      id,
      reason: d.reason as (typeof failureReasons)[number],
      notes: text(d, 'notes'),
      evidence: text(d, 'evidenceReference'),
    }),
  }),
  reschedule: (id: string): Ask => ({
    title: 'Reschedule delivery',
    data: { date: shiftDay(todayKey(), 1), reason: '' },
    submit: (d) => ({ action: 'reschedule', id, date: text(d, 'date'), reason: text(d, 'reason') }),
  }),
  exception: (id: string): Ask => ({
    title: 'Report shipping exception',
    description: 'It is added to the exceptions of the linked order.',
    data: { type: 'Dispatch Delay', severity: 'Medium', description: '' },
    choices: {
      type: ['Dispatch Delay', 'Invalid Address', 'Failed Delivery', 'Packing Discrepancy'],
      severity: ['Low', 'Medium', 'High', 'Critical'],
    },
    submit: (d) => ({
      action: 'exception',
      id,
      kind: d.type as Input<'exception'>['kind'],
      severity: d.severity as Input<'exception'>['severity'],
      description: text(d, 'description'),
    }),
  }),
  rto: (shipmentId: string, c: Config): Ask => {
    const sites = c.warehouses.filter((w) => w.returns);
    const preferred = sites.find((w) => w.id === c.settings.returnWarehouseId) ?? sites[0];
    return {
      title: 'Return to origin',
      description:
        'Stock becomes available only after receipt and inspection. A prepaid order gets a pending refund requirement when the return is completed.',
      destructive: true,
      data: { reason: rtoReasons[1], returnWarehouse: preferred?.name ?? '', notes: '' },
      choices: { reason: rtoReasons, returnWarehouse: sites.map((w) => w.name) },
      submit: (d) => ({
        action: 'rto',
        shipmentId,
        reason: d.reason as (typeof rtoReasons)[number],
        warehouseId: sites.find((w) => w.name === d.returnWarehouse)?.id ?? '',
        notes: text(d, 'notes'),
      }),
    };
  },
  rtoStep: (action: 'rtoApprove' | 'rtoDispatch' | 'rtoRestock', id: string): Ask => ({
    title: {
      rtoApprove: 'Approve return',
      rtoDispatch: 'Dispatch return',
      rtoRestock: 'Restock accepted units',
    }[action],
    description: {
      rtoApprove: 'The return can then be dispatched.',
      rtoDispatch: 'Creates one expected inbound shipment in the return warehouse.',
      rtoRestock: 'Moves accepted units to storage. Damaged units stay unavailable.',
    }[action],
    submit: () => ({ action, id }),
  }),
  rtoComplete: (id: string, discrepancy: string): Ask => ({
    title: 'Complete return',
    description:
      (discrepancy ? 'Open discrepancy: ' + discrepancy + ' ' : '') +
      'The returned units leave the order. A refund is never completed here.',
    data: { resolution: '' },
    submit: (d) => ({ action: 'rtoComplete', id, resolution: text(d, 'resolution') }),
  }),
};
