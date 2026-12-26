import { readOrders } from './order-store';
import { todayKey, dayNumber } from '@/modules/admin/dashboard/utils/dates';
import {
  matches,
  money,
  type Person,
  type EventRecord,
} from '@/modules/admin/customers/shared/domain';
import type {
  Detail,
  Filters,
  Row,
  Result,
  Query,
  Cell,
} from '@/modules/admin/customers/shared/contracts';
import { customerData, purchaseStats, expiring } from './customers';
import { validateSegment } from './customer-actions';
import { products } from './catalog';
import { allProducts } from './products';
import { sellerOptions } from './sellers';
import type { OrderRecord } from './purchases';
export function detail(id: string): Detail {
  const { people, state: s } = customerData(),
    person = people.get(id);
  if (!person) throw Error('Customer not found');
  const own = (x: { customerId: string }) => x.customerId === id;
  const entries = s.entries.filter(own);
  return {
    person,
    defaultShippingAddressId: s.addresses.find((a) => own(a) && a.defaultShipping)?.id ?? null,
    defaultBillingAddressId: s.addresses.find((a) => own(a) && a.defaultBilling)?.id ?? null,
    addresses: s.addresses.filter(own),
    notes: s.notes.filter(own),
    restriction: s.restrictions[id],
    entries,
    expiring: expiring(entries),
    wallet: {
      id: 'wallet-' + id,
      status: person.frozen ? 'Frozen' : 'Active',
      currency: 'INR',
      createdAt: person.createdAt,
      updatedAt:
        s.events.find((e) => own(e) && e.event.startsWith('Wallet'))?.date ?? person.createdAt,
    },
  };
}
const dateIn = (d: string, f: Filters) =>
  (!f.from || d.slice(0, 10) >= f.from) && (!f.to || d.slice(0, 10) <= f.to);
const pct = (n: number, d: number) => (d ? ((100 * n) / d).toFixed(1) + '%' : 'Unavailable');
const distinct = (arr: string[]) => Array.from(new Set(arr.filter(Boolean))).sort();
function counts(keys: string[]) {
  const result: Record<string, number> = Object.create(null);
  for (const k of keys) result[k] = (result[k] ?? 0) + 1;
  return result;
}
function byDate(list: OrderRecord[], f: Filters) {
  const from = f.from || customerData().state.start,
    to = f.to || todayKey();
  const period = dayNumber(to) - dayNumber(from) + 1;
  const buyers = new Set<string>(),
    previous = new Set<string>();
  for (const o of list)
    if (o.status === 'Delivered') {
      if (o.date >= from && o.date <= to) buyers.add(String(o.customerId));
      else if (o.date < from && dayNumber(o.date) >= dayNumber(from) - period)
        previous.add(String(o.customerId));
    }
  const retained = [...previous].filter((id) => buyers.has(id));
  return {
    previous,
    buyers,
    retained,
    available: period > 0 && dayNumber(from) - period >= dayNumber(customerData().state.start),
  };
}
export function queryCustomers({ resource, filters: f, preview }: Query): Result {
  const { state: s, all, people, orders } = customerData();
  const groups = new Map(s.groups.map((g) => [g.id, g.name])),
    tiers = new Map(s.tiers.map((t) => [t.id, t.name]));
  const result: Result = { rows: [], summary: {}, charts: {}, panels: {}, total: 0, options: {} };
  let rows: Row[] = [];
  const report = resource === 'customer-reports' ? f.report || 'Registration' : '';
  const overview = resource === 'customers/analytics' || resource === 'customers/summary';
  const purchases = resource === 'customers/purchase-history' || report === 'Purchase history';
  const activity = resource === 'customer-activity' || report === 'Activity';
  const wallets = resource === 'customer-wallets';
  const q = f.search?.toLowerCase();
  const selected = f.selected ? new Set(f.selected.split(',')) : null;
  const segment = preview ? validateSegment(s, preview) : null;
  const identity = (p: Person) => p.name + ' · ' + p.code;
  function accepts(p: Person) {
    return (
      (!f.excludeGroup || !p.groups.includes(f.excludeGroup)) &&
      (!f.customerId || p.id === f.customerId) &&
      (!selected || selected.has(p.id)) &&
      (!f.customer ||
        [p.name, p.code, p.email, p.phone].some((x) =>
          x.toLowerCase().includes(f.customer.toLowerCase()),
        )) &&
      (!f.group || p.groups.includes(f.group)) &&
      (!f.segment || p.segments.includes(f.segment)) &&
      (!segment || matches(p, segment)) &&
      (!f.status || p.status === f.status) &&
      (!f.emailCheck || p.emailCheck === f.emailCheck) &&
      (!f.phoneCheck || p.phoneCheck === f.phoneCheck) &&
      (!f.tier || p.tier === f.tier) &&
      (!f.source || p.source === f.source) &&
      (!f.state || p.state === f.state) &&
      (!f.city || p.city === f.city) &&
      (!f.min || (p.spending !== null && p.spending >= +f.min)) &&
      (!f.max || (p.spending !== null && p.spending <= +f.max)) &&
      (!f.orders || p.orders === +f.orders)
    );
  }
  if (f.from && f.to && f.from > f.to) throw Error('Start date must be before the end date.');
  if (f.min && f.max && +f.min > +f.max) throw Error('Minimum spending exceeds maximum.');
  const addressed = f.checkout
    ? new Set(s.addresses.filter((a) => a.active).map((a) => a.customerId))
    : null;
  const persons = all.filter(
    (p) =>
      (!addressed || addressed.has(p.id)) &&
      accepts(p) &&
      (!q ||
        resource !== 'customers' ||
        [p.name, p.code, p.email, p.phone].some((x) => x.toLowerCase().includes(q))),
  );
  const ids = new Set(persons.map((p) => p.id));
  const current = persons.filter((p) => dateIn(p.registered, f));
  function personRow(p: Person): Row {
    return {
      id: p.id,
      customerId: p.id,
      status: p.status,
      values: {
        Customer: p.name,
        Code: p.code,
        Email: p.email,
        Phone: p.phone,
        Groups: p.groups.map((g) => groups.get(g)).join(', '),
        Location: [p.city, p.state].filter(Boolean).join(', '),
        Orders: p.orders,
        'Spending ₹': p.spending,
        Tier: tiers.get(p.tier) ?? '',
        'Email check': p.emailCheck,
        'Phone check': p.phoneCheck,
        Status: p.status,
        Registered: p.registered,
      },
    };
  }
  if (resource === 'customers' || report)
    result.options = {
      state: distinct(all.map((p) => p.state)),
      city: distinct(all.map((p) => p.city)),
      source: distinct(all.map((p) => p.source)),
    };
  if (overview || resource === 'customers' || wallets) {
    const list = overview ? all : current;
    result.summary = {
      'Total customers': list.length,
      Active: list.filter((p) => p.status === 'Active').length,
      New: list.filter((p) => p.daysRegistered <= s.settings.newDays).length,
      Verified: list.filter((p) => p.emailCheck === 'Verified' && p.phoneCheck === 'Verified')
        .length,
      Loyal: list.filter((p) => p.engagement === 'Loyal').length,
      Blocked: list.filter((p) => p.status === 'Blocked').length,
    };
    if (resource === 'customers') rows = current.map(personRow);
    if (wallets)
      rows = persons.map((p) => ({
        id: p.id,
        customerId: p.id,
        values: {
          Customer: identity(p),
          'Balance ₹': p.balance,
          Points: p.points,
          Tier: tiers.get(p.tier) ?? '',
          Wallet: p.frozen ? 'Frozen' : 'Active',
        },
      }));
    if (overview || wallets) {
      const entries = s.entries.filter((e) => e.ledger === 'Wallet' && ids.has(e.customerId));
      const sum = (fn: (e: (typeof entries)[number]) => boolean) =>
        money(entries.filter(fn).reduce((a, e) => a + e.amount, 0) / 100);
      if (wallets)
        result.summary = {
          'Customers with wallets': persons.length,
          Credits: sum((e) => e.amount > 0),
          Debits: sum((e) => e.amount < 0),
          Promotions: sum((e) => e.type === 'Promotional credit'),
          Refunds: sum((e) => e.type === 'Mock refund credit'),
        };
      Object.assign(result.summary, {
        'Wallet balance': sum(() => true),
        'Reward points': persons.reduce((a, p) => a + p.points, 0),
      });
      result.panels['Wallet & rewards'] = entries
        .slice(-5)
        .reverse()
        .map((e) => ({
          id: e.id,
          customerId: e.customerId,
          values: { Customer: people.get(e.customerId)!.name, Amount: money(e.amount / 100) },
        }));
    }
  }
  if (overview || purchases || ['Spending', 'Repeat purchase', 'Retention'].includes(report)) {
    const history = orders.filter((o) => ids.has(String(o.customerId)));
    const filtered = history.filter(
      (o) =>
        dateIn(o.date, f) &&
        (!f.order || o.status === f.order) &&
        (!f.payment || o.paymentStatus === f.payment) &&
        (!f.product || o.product === f.product) &&
        (!f.seller || o.store === f.seller) &&
        (!q || o.id.toLowerCase().includes(q)),
    );
    const stats = purchaseStats(filtered, persons.length === 1 && persons[0].unknown);
    const paid = filtered.filter((o) => o.status === 'Delivered');
    const totals = new Map<string, number>(),
      freq = counts(paid.map((o) => String(o.customerId)));
    for (const o of paid)
      totals.set(String(o.customerId), (totals.get(String(o.customerId)) ?? 0) + o.total);
    const repeat = Object.values(freq).filter((n) => n >= 2).length;
    const retention = byDate(history, f);
    const rates = {
      'Repeat purchase rate': pct(repeat, totals.size),
      'Retention rate': retention.available
        ? pct(retention.retained.length, retention.previous.size)
        : 'Unavailable',
    };
    if (overview) {
      Object.assign(result.summary, {
        New: current.length,
        Returning: [...totals.keys()].filter(
          (id) => people.get(id)!.firstPurchase < (f.from || s.start),
        ).length,
        VIP: all.filter((p) => p.groups.includes('vip')).length,
        'Average order value': money(stats.average),
        'Customer spending': money(stats.spending),
        ...rates,
      });
      const months: Record<string, number> = {};
      const daily = f.to && f.from && dayNumber(f.to) - dayNumber(f.from) < 63;
      const period = (date: string) => date.slice(0, daily ? 10 : 7);
      const interval = daily ? 'day' : 'month';
      for (const o of paid) {
        const k = period(o.date);
        months[k] = (months[k] ?? 0) + o.total;
      }
      result.charts = {
        ['Registrations by ' + interval]: counts(current.map((p) => period(p.registered)).sort()),
        'New vs returning customers': {
          Registrations: current.length,
          'Returning buyers': [...totals.keys()].filter(
            (id) => people.get(id)!.firstPurchase < (f.from || s.start),
          ).length,
        },
        'Account status': counts(all.map((p) => p.status)),
        Groups: counts(all.flatMap((p) => p.groups.map((id) => groups.get(id)!))),
        Segments: counts(
          all.flatMap((p) => p.segments.map((id) => s.segments.find((x) => x.id === id)!.name)),
        ),
        ['Spending by ' + interval + ' (INR)']: months,
        'Repeat purchases': { Repeat: repeat, 'Single purchase': totals.size - repeat },
        Geography: counts(all.map((p) => p.state || 'Unknown')),
        'Loyalty tier': counts(all.map((p) => tiers.get(p.tier)!)),
      };
      const sample = (list: Person[], value: (p: Person) => Cell) =>
        list.slice(0, 5).map((p) => ({
          id: p.id,
          customerId: p.id,
          values: { Customer: identity(p), Value: value(p) },
        }));
      Object.assign(result.panels, {
        'Recently registered': current
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          .slice(0, 5)
          .map((p) => ({
            id: p.id,
            customerId: p.id,
            values: { Customer: identity(p), Date: p.registered },
          })),
        'Top spending': sample(
          [...totals.keys()]
            .sort((a, b) => totals.get(b)! - totals.get(a)!)
            .map((id) => people.get(id)!),
          (p) => money(totals.get(p.id)!),
        ),
        'Recently active': sample(
          persons.sort((a, b) => b.lastActivity.localeCompare(a.lastActivity)),
          (p) => p.lastActivity.slice(0, 10),
        ),
        'Requiring attention': sample(
          persons.filter((p) => ['Blocked', 'Suspended'].includes(p.status)),
          (p) => p.status,
        ),
        'Customer groups': s.groups.map((g) => ({
          id: g.id,
          values: { Group: g.name, Members: result.charts.Groups[g.name] ?? 0 },
        })),
        'Recent activity': [
          ...s.events.slice(0, 5).map((e) => ({
            id: e.id,
            customerId: e.customerId,
            values: { Customer: people.get(e.customerId)!.name, Event: e.event },
          })),
          ...orders
            .slice(-5)
            .reverse()
            .map((o) => ({
              id: o.id,
              customerId: String(o.customerId),
              values: {
                Customer: report ? people.get(String(o.customerId))!.code : o.customer,
                Event: o.id,
              },
            })),
        ].slice(0, 5),
      });
    }
    if (purchases) {
      const catalog = allProducts(),
        sellers = sellerOptions();
      const links = products.map((product) => {
        const p = catalog.find((x) => x.skus.some((s) => s.code === product.sku)),
          sku = p?.skus.find((x) => x.code === product.sku);
        return { p, sku };
      });
      Object.assign(result.options, {
        product: distinct(history.map((o) => o.product)),
        seller: distinct(history.map((o) => o.store)),
      });
      result.summary = {
        Orders: stats.orders,
        Completed: stats.completed,
        Pending: stats.pending,
        Cancelled: stats.cancelled,
        Returned: stats.returned,
        Spending: money(stats.spending),
        'Average order': money(stats.average),
        First: stats.firstPurchase || null,
        Last: stats.lastPurchase || null,
      };
      const managed = new Map(readOrders().orders.map((o) => [o.id, o]));
      rows = filtered.map((o) => {
        const actual = managed.get(o.id),
          line = actual?.items[0];
        const { p, sku } = links[o.productIndex];
        return {
          id: o.id,
          customerId: String(o.customerId),
          index: o.productIndex,
          values: {
            Order: o.id,
            Customer: o.customer,
            Date: o.date,
            Product: o.product,
            SKU: actual?.items.map((i) => i.sku).join(', ') ?? products[o.productIndex].sku,
            Seller: o.store,
            Quantity: o.quantity,
            'Amount ₹': o.total,
            Payment: o.paymentStatus,
            Status: o.status,
          },
          details: {
            City: o.city,
            Method: o.paymentMethod,
            'Product ID': line?.productId ?? p?.id ?? null,
            'Current name': line?.name ?? p?.name ?? null,
            'SKU ID': line?.skuId ?? sku?.id ?? null,
            Variant:
              line?.variant || (sku && Object.values(sku.combination).join(', ')) || 'Standard',
            'Seller ID': line?.sellerId ?? sellers.find((x) => x.store === o.store)?.id ?? null,
            'Order seller': o.seller,
          },
        };
      });
    }
    if (report && !purchases) {
      result.summary = {
        ...rates,
        Spending: money(stats.spending),
        'Average order': money(stats.average),
        'Unknown histories': persons.filter((p) => p.unknown).length,
      };
      rows = persons
        .filter((p) =>
          report === 'Retention'
            ? retention.available && retention.previous.has(p.id)
            : report !== 'Repeat purchase' || totals.has(p.id),
        )
        .map((p) => ({
          id: p.id,
          customerId: p.id,
          values: {
            Code: p.code,
            'Completed orders': p.unknown ? null : (freq[p.id] ?? 0),
            'Spending ₹': p.unknown ? null : (totals.get(p.id) ?? 0),
            Classification:
              report === 'Retention'
                ? retention.buyers.has(p.id)
                  ? 'Retained'
                  : 'Lost'
                : p.unknown
                  ? 'Unavailable'
                  : freq[p.id] > 1
                    ? 'Repeat'
                    : freq[p.id]
                      ? 'Single'
                      : 'None',
          },
        }));
    }
  }
  if (resource === 'customer-addresses') {
    const addresses = s.addresses;
    result.options = {
      addressCity: distinct(addresses.map((a) => a.city)),
      addressState: distinct(addresses.map((a) => a.state)),
    };
    rows = addresses
      .filter(
        (a) =>
          ids.has(a.customerId) &&
          (!f.addressCity || a.city === f.addressCity) &&
          (!f.addressState || a.state === f.addressState) &&
          (!f.type || a.type === f.type) &&
          (!f.active || String(a.active) === f.active) &&
          (!f.default || (f.default === 'Shipping' ? a.defaultShipping : a.defaultBilling)),
      )
      .map((a) => ({
        id: a.id,
        customerId: a.customerId,
        values: {
          Customer: identity(people.get(a.customerId)!),
          Label: a.label,
          Type: a.type,
          Address: a.line1,
          City: a.city,
          State: a.state,
          Shipping: a.defaultShipping ? 'Default' : a.shipping ? 'Eligible' : 'No',
          Billing: a.defaultBilling ? 'Default' : a.billing ? 'Eligible' : 'No',
          Status: a.active ? 'Active' : 'Inactive',
        },
      }));
  }
  if (resource === 'customer-groups' || resource === 'customer-segments') {
    const isGroup = resource === 'customer-groups';
    rows = (isGroup ? s.groups : s.segments)
      .filter((g) => !f.active || String(g.active) === f.active)
      .map((g) => {
        const members = persons.filter((p) =>
            isGroup ? p.groups.includes(g.id) : p.segments.includes(g.id),
          ),
          known = members.filter((p) => !p.unknown);
        const values: Row['values'] = {
          Name: g.name,
          Members: members.length,
          Active: members.filter((p) => p.status === 'Active').length,
          'Mean spend ₹': known.length
            ? Math.round(known.reduce((a, p) => a + (p.spending ?? 0), 0) / known.length)
            : null,
          Status: g.active ? 'Active' : 'Inactive',
          Updated: g.updatedAt,
        };
        if ('code' in g) Object.assign(values, { Code: g.code, Membership: g.membership });
        else
          Object.assign(values, { Rules: g.rules.length, Logic: g.join, Evaluated: g.evaluated });
        return { id: g.id, values };
      });
  }
  if (activity) {
    const events: EventRecord[] = s.events.filter((e) => ids.has(e.customerId));
    const demo = (
      id: string,
      event: string,
      date: string,
      reference: string,
      description: string,
    ) =>
      events.push({
        id: event + reference,
        event,
        date,
        reference,
        description,
        customerId: id,
        by: 'Demo',
        source: 'Shared fixtures',
        before: '',
        after: '',
      });
    for (const p of persons)
      if (p.createdBy === 'Demo migration')
        demo(p.id, 'Customer registered', p.registered, p.code, p.name);
    for (const o of orders)
      if (ids.has(String(o.customerId)))
        demo(String(o.customerId), 'Mock purchase recorded', o.date, o.id, o.product);
    for (const e of s.entries)
      if (e.by === 'Demo' && ids.has(e.customerId))
        demo(e.customerId, e.type, e.date, e.id, e.reason);
    Object.assign(result.options, {
      event: distinct(events.map((e) => e.event)),
      by: distinct(events.map((e) => e.by)),
    });
    rows = events
      .filter(
        (e) => dateIn(e.date, f) && (!f.event || e.event === f.event) && (!f.by || e.by === f.by),
      )
      .map((e) => ({
        id: e.id,
        customerId: e.customerId,
        values: {
          Date: e.date,
          Customer: report ? people.get(e.customerId)!.code : identity(people.get(e.customerId)!),
          Event: e.event,
          Description: report || f.export ? e.event : e.description,
          By: e.by,
          Source: e.source,
        },
        details: report ? undefined : { Reference: e.reference, Previous: e.before, New: e.after },
      }));
  }
  if (
    resource === 'transactions' ||
    resource === 'rewards' ||
    report === 'Wallet transactions' ||
    report === 'Loyalty and rewards'
  ) {
    const wallet = resource === 'transactions' || report === 'Wallet transactions';
    const entries = s.entries.filter(
      (e) =>
        ids.has(e.customerId) && dateIn(e.date, f) && e.ledger === (wallet ? 'Wallet' : 'Rewards'),
    );
    rows = entries.map((e) => ({
      id: e.id,
      customerId: e.customerId,
      values: {
        Date: e.date,
        Customer: people.get(e.customerId)!.code,
        Type: e.type,
        Reference: e.reference,
        Before: e.before / (wallet ? 100 : 1),
        [wallet ? 'Amount ₹' : 'Points']: e.amount / (wallet ? 100 : 1),
        After: e.after / (wallet ? 100 : 1),
        Status: e.status,
      },
      details: {
        ID: e.id,
        referenceType: e.referenceType,
        referenceId: e.referenceId,
        By: e.by,
        Reason: e.reason,
        Notes: e.notes,
        Reversal: e.reverse ?? '',
        Expires: e.expires,
      },
    }));
    result.summary = { Net: entries.reduce((n, e) => n + e.amount, 0) / (wallet ? 100 : 1) };
  }
  if (['Registration', 'Active and inactive', 'Groups', 'Segments', 'Geography'].includes(report)) {
    if (['Groups', 'Segments', 'Geography'].includes(report)) {
      const distribution = counts(
        current.flatMap((p) =>
          report === 'Groups'
            ? p.groups.map((id) => groups.get(id)!)
            : report === 'Segments'
              ? p.segments.map((id) => s.segments.find((x) => x.id === id)!.name)
              : [p.city + ', ' + p.state],
        ),
      );
      rows = Object.entries(distribution).map(([id, n]) => ({
        id,
        values: { [report]: id, Customers: n },
      }));
    } else
      rows = current
        .filter((p) => report === 'Registration' || ['Active', 'Inactive'].includes(p.status))
        .map((p) => ({
          id: p.id,
          customerId: p.id,
          values: { Code: p.code, Registered: p.registered, Status: p.status, Source: p.source },
        }));
    result.summary = {
      Registrations: current.length,
      Active: current.filter((p) => p.status === 'Active').length,
      Inactive: current.filter((p) => p.status === 'Inactive').length,
    };
  }
  if (report === 'Account restrictions')
    rows = persons
      .filter((p) => s.restrictions[p.id] && dateIn(s.restrictions[p.id].effective, f))
      .map((p) => ({
        id: p.id,
        customerId: p.id,
        values: {
          Code: p.code,
          Status: p.status,
          Effective: s.restrictions[p.id].effective,
          Review: s.restrictions[p.id].review,
        },
      }));
  if (report === 'Account restrictions' || report === 'Activity')
    result.summary = {
      Records: rows.length,
      Customers: new Set(rows.map((r) => r.customerId)).size,
    };
  if (q && !purchases && resource !== 'customers')
    rows = rows.filter((r) => Object.values(r.values).join(' ').toLowerCase().includes(q));
  const sort = f.sort || ('Registered' in (rows[0]?.values ?? {}) ? 'Registered' : 'Date');
  if (rows.length && sort in rows[0].values)
    rows.sort((a, b) => {
      const x = a.values[sort] ?? '',
        y = b.values[sort] ?? '';
      return (
        (f.dir === 'asc' ? 1 : -1) *
        (typeof x === 'number' && typeof y === 'number' ? x - y : x === y ? 0 : x < y ? -1 : 1)
      );
    });
  result.total = rows.length;
  const offset = Math.max(0, (Number(f.page || 1) - 1) * 15);
  result.rows = f.export ? rows : rows.slice(offset, offset + 15);
  if (!f.export && resource === 'customers')
    for (const row of result.rows) row.image = people.get(row.id)?.image;
  if (!f.export && purchases) {
    const catalog = allProducts();
    for (const row of result.rows) {
      const p = catalog.find((x) => x.id === row.details?.['Product ID']);
      row.image = p?.skus.find((x) => x.code === row.values.SKU)?.image || p?.media[0]?.src;
    }
  }
  return result;
}
