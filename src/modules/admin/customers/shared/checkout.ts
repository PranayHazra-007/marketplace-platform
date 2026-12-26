import type { Detail } from './contracts';
import { eligible, type Settings, type Group } from './domain';

// Explicit allow-list keeps internal notes, restrictions and ledger data out of snapshots.
export function customerSnapshot(record: Detail, settings: Settings, groups: Group[]) {
  const { person: p, addresses } = record;
  const activeGroups = groups
    .filter((g) => g.active && p.groups.includes(g.id))
    .sort(
      (a, b) =>
        (settings.benefitPriority === 'Highest multiplier' ? b.multiplier - a.multiplier : 0) ||
        a.order - b.order ||
        a.id.localeCompare(b.id),
    );
  return {
    customerId: p.id,
    code: p.code,
    name: p.name,
    email: p.email,
    phone: p.phone,
    orderEligible:
      eligible(p, settings) && !record.restriction?.capabilities.includes('New orders'),
    loginEligible:
      p.status === 'Active' && !record.restriction?.capabilities.includes('Mock login'),
    groupIds: activeGroups.map((g) => g.id),
    benefitGroupId: record.restriction?.capabilities.includes('Promotions')
      ? null
      : (activeGroups[0]?.id ?? null),
    shipping: addresses.filter((a) => a.active && a.shipping).map((a) => ({ ...a })),
    billing: addresses.filter((a) => a.active && a.billing).map((a) => ({ ...a })),
  };
}
