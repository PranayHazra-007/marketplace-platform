import { checks, statuses, transitions, type Customer } from '../shared/domain';
import type { Config, Row } from '../shared/contracts';
export function customerFilters(c: Config) {
  return {
    status: statuses,
    emailCheck: checks,
    phoneCheck: checks,
    group: c.groups,
    segment: c.segments,
    tier: c.tiers,
    source: 'options',
    state: 'options',
    city: 'options',
    from: 'date',
    to: 'date',
  };
}
export type Review = { id: string; target: Customer['status'] | 'Assign' };
export function actionsFor(r: Row, review: (v: Review) => void) {
  const id = r.id,
    status = r.status!,
    restricted = ['Suspended', 'Blocked'].includes(status);
  return {
    'Edit customer': status !== 'Closed' && 'list/' + id + '/edit',
    Addresses: 'addresses?customerId=' + id,
    'Purchase history': 'purchase-history/' + id,
    'Assign group': status !== 'Closed' && (() => review({ id, target: 'Assign' })),
    'Wallet & rewards': 'wallet-rewards/' + id,
    Activity: 'activity/' + id,
    ...Object.fromEntries(
      transitions[status].map((target) => [
        {
          Active: restricted ? 'Reinstate' : 'Activate',
          Inactive: 'Deactivate',
          Blocked: 'Block',
          Suspended: 'Suspend',
          Closed: 'Close account',
        }[target],
        () => review({ id, target }),
      ]),
    ),
  };
}
