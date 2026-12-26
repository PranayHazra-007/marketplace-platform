import { shiftDay, todayKey } from '@/modules/admin/dashboard/utils/dates';
import { emptyAddress } from '@/modules/admin/customers/shared/domain';
import { sum } from '@/modules/admin/orders/shared/domain';
import type { Command } from '@/modules/admin/reviews/shared/domain';
import { daysAgo, now } from './clock';
import { commit } from './customer-actions';
import { readCustomers, saveCustomers } from './customers';
import { executeAll as executeOrders, transaction } from './order-actions';
import { buyer, catalog } from './order-catalog';
import { readOrders } from './order-store';
import { sellerOptions } from '@/modules/admin/sellers/shared/services/repository';
import { allProducts } from './products';
import { readReturns } from './returns-store';
import { deliveryOf, executeAll } from './reviews-actions';
import { executeAll as executeShipping } from './shipping-actions';
import { readShipping } from './shipping-store';

const kolkata = 'warehouse-kolkata';
const names = [
  'Anika Bose',
  'Rohit Verma',
  'Sana Qureshi',
  'Dev Malhotra',
  'Ishita Ghosh',
  'Kabir Nair',
  'Meera Pillai',
  'Arman Dutta',
];
const parcel = {
  type: 'Box',
  grams: 900,
  length: 30,
  width: 20,
  height: 15,
  fragile: false,
} as const;

/**
 * Creates the example reviews with the same commands that an administrator uses. Customers,
 * orders and shipments are real records. Only the clock is moved back. Every example text is
 * fictional and written for demonstration.
 */
export function seedReviews() {
  // Earlier modules create their examples first, so the order numbers stay stable.
  readShipping();
  readReturns();
  transaction(() => {
    const people = createCustomers();
    createOrders(people);
    createFeedback();
  });
}
function createCustomers() {
  const ids = names.map((name, i) => {
    const [firstName, lastName] = name.split(' ');
    return commit({
      action: 'profile',
      id: '',
      data: {
        firstName,
        lastName,
        email: 'reviews-demo-' + (i + 1) + '@example.test',
        phone: '900000930' + i,
        image: '',
        birth: '',
        gender: '',
        language: 'English',
        source: 'Admin',
        type: 'Individual',
        tags: 'Reviews demo',
        groups: ['regular'],
        emailCheck: 'Verified',
        phoneCheck: 'Verified',
        status: 'Active',
        payment: 'UPI',
        channel: 'Email',
        emailAlerts: false,
        sms: false,
        consent: false,
        marketing: false,
      },
    }).id;
  });
  const state = readCustomers();
  for (const id of ids)
    state.addresses.push({
      ...emptyAddress,
      id: 'addr-' + id + '-reviews',
      customerId: id,
      label: 'Home',
      type: 'Home',
      line1: '12 Sample Road',
      recipient: state.customers[id].firstName + ' ' + state.customers[id].lastName,
      phone: state.customers[id].phone,
      city: 'Kolkata',
      district: 'Kolkata',
      state: 'West Bengal',
      pin: '700001',
      defaultShipping: true,
      defaultBilling: true,
      createdAt: now(),
      updatedAt: now(),
    });
  saveCustomers(state);
  return ids;
}
/** A spread of in-stock products, up to three per category. */
function pool() {
  const perCategory = new Map<string, number>();
  const picked = new Map<string, ReturnType<typeof catalog>[number]>();
  for (const c of catalog()) {
    if (picked.has(c.productId) || c.type !== 'simple') continue;
    if (!c.sites.some((s) => s.warehouseId === kolkata && s.available >= 4)) continue;
    const n = perCategory.get(c.categoryId) ?? 0;
    if (n >= 3) continue;
    perCategory.set(c.categoryId, n + 1);
    picked.set(c.productId, c);
  }
  return [...picked.values()].slice(0, 30);
}
function createOrders(people: string[]) {
  const { settings } = readOrders();
  const list = pool();
  const ids: string[] = [];
  executeOrders((run, s) => {
    for (let n = 0; n < 24; n++) {
      const customerId = people[n % people.length];
      const { snap } = buyer(customerId, settings);
      const lines = [list[(n * 2) % list.length], list[(n * 2 + 1) % list.length]].slice(
        0,
        n % 3 === 2 ? 1 : 2,
      );
      daysAgo(30 - n, () => {
        const id = run({
          action: 'create',
          draft: {
            token: crypto.randomUUID(),
            customerId,
            shippingId: snap.shipping[0].id,
            billingId: snap.billing[0].id,
            lines: lines.map((c) => ({ skuId: c.skuId, quantity: 1, price: c.price })),
            discount: 0,
            shipping: 4900,
            method: n % 4 === 3 ? 'Credit Card' : 'UPI',
            simulation: 'Paid',
            customerNote: 'Reviews demonstration order',
          },
        });
        ids.push(id);
        const o = s.orders.find((x) => x.id === id)!;
        o.by = 'Demo';
        if (!o.confirmed) run({ action: 'confirm', ids: [id] });
        if (!o.shipments.length) run({ action: 'allocate', ids: [id], warehouseId: kolkata });
        for (const t of o.shipments)
          for (const action of ['pick', 'pack', 'ready'] as const) run({ action, id: t.id });
      });
    }
  });
  // Shipping Management handles the first orders with real partners and agents.
  const shipped = new Set<string>();
  ids.forEach((id, n) => {
    if (n >= 12) return;
    try {
      shipOrder(id, n, 30 - n);
      shipped.add(id);
    } catch (e) {
      console.warn('Shipment of', id, 'stayed with Order Management.', e);
    }
  });
  executeOrders((run, s) => {
    ids.forEach((id, n) => {
      if (shipped.has(id)) return;
      const o = s.orders.find((x) => x.id === id)!;
      daysAgo(30 - n, () => {
        for (const t of o.shipments)
          for (const action of ['dispatch', 'transit', 'out'] as const) run({ action, id: t.id });
      });
      daysAgo(28 - n, () => {
        for (const t of o.shipments) run({ action: 'deliver', id: t.id });
      });
    });
  });
}
function shipOrder(orderId: string, n: number, age: number) {
  const partnerId = ['partner-marketplace', 'partner-swift', 'partner-blueleaf'][n % 3];
  const day = (d: number) => shiftDay(todayKey(), -Math.floor(d));
  executeShipping((perform, x) => {
    const run = (d: number, c: Parameters<typeof perform>[0]) => daysAgo(d, () => perform(c).id);
    const o = x.orders.orders.find((r) => r.id === orderId)!;
    const created = o.shipments
      .filter((t) => !t.shipmentId)
      .map((task) => {
        const item = o.items.find((i) => i.id === task.itemId)!;
        return run(age, {
          action: 'create',
          draft: {
            token: crypto.randomUUID(),
            orderId: o.id,
            sellerOrderId: item.groupId,
            warehouseId: task.warehouseId,
            partnerId,
            service: 'Standard Delivery',
            draft: false,
            packages: [{ ...parcel, lines: [{ taskId: task.id, quantity: task.quantity }] }],
          },
        });
      });
    const pickup = run(age, {
      action: 'pickup',
      shipmentIds: created,
      date: day(age - 1),
      window: '12:00 - 15:00',
      collector: 'Demo Collector 01',
      notes: '',
    });
    const count = x.s.pickups.find((p) => p.id === pickup)!.packages;
    run(age - 0.5, { action: 'picked', id: pickup, packages: count, confirmed: true });
    for (const id of created) {
      const track = (d: number, status: 'In Transit' | 'Out for Delivery', location: string) =>
        run(d, { action: 'track', id, status, location, description: '', reference: '', date: '' });
      track(age - 0.8, 'In Transit', 'Kolkata sorting hub (simulated)');
      const agentId =
        partnerId === 'partner-marketplace' ? ['agent-01', 'agent-02', 'agent-03'][n % 3] : '';
      const assignment = run(age - 1, {
        action: 'assign',
        shipmentId: id,
        agentId,
        expected: day(age - 2),
      });
      run(age - 1, { action: 'accept', id: assignment });
      track(age - 1.1, 'Out for Delivery', 'Local delivery hub (simulated)');
      const t = x.s.shipments.find((r) => r.id === id)!;
      run(age - 2, {
        action: 'deliver',
        id,
        method: 'Simulated OTP Verification',
        recipient: 'Customer (demo)',
        otp: x.s.settings.otp,
        media: '',
        notes: '',
        units: sum(t.items, (i) => i.quantity),
        collected: 0,
        collectionReason: '',
        cashConfirmed: true,
      });
    }
  });
}

// Fictional example texts. Criticism and praise are both ordinary reviews.
const titles: Record<number, string[]> = {
  5: ['Exactly what I wanted', 'Great quality', 'Very happy with it', 'Worth the price'],
  4: ['Good, with small issues', 'Solid purchase', 'Nearly perfect', 'Good value'],
  3: ['Average', 'Does the job', 'Mixed feelings', 'Okay for the price'],
  2: ['Below expectations', 'Disappointing', 'Not as described', 'Needs improvement'],
  1: ['Not recommended', 'Poor quality', 'Stopped working', 'Very disappointed'],
};
const words: Record<number, string[]> = {
  5: [
    'Arrived well packed and the {p} looks exactly like the photos. I have used it daily for two weeks.',
    'The {p} feels well made and works as described. Setup took minutes. Demonstration review.',
    'Better than I expected for this price. The {p} has had no problems so far.',
  ],
  4: [
    'The {p} is good overall. One small detail could be better, but I would buy it again.',
    'Works well and looks nice. The {p} took a few days to feel right, now I am happy.',
    'Good quality {p}. The finish is slightly different from the picture, nothing serious.',
  ],
  3: [
    'The {p} is acceptable. It does what it says, but nothing about it stands out.',
    'Some parts of the {p} are good and some feel cheap. Fair for the price.',
    'Average {p}. I expected a little more after reading the description.',
  ],
  2: [
    'The {p} was smaller than I imagined and the finish looks worn. I expected better.',
    'Not what the listing suggested. The {p} works, but only just.',
    'Quality of the {p} is below the price. Support was polite though.',
  ],
  1: [
    'The {p} stopped working after a few days. This did not match the description at all.',
    'Poor build. The {p} arrived with a visible defect and I could not use it.',
    'I would not buy this {p} again. It broke during normal use.',
  ],
};
const ratings = [5, 5, 4, 5, 3, 4, 5, 2, 5, 4, 1, 5, 4, 3, 5, 5, 4, 2, 5, 3, 4, 5, 1, 4, 5];
const star = (n: number, k: number) => ratings[(n * 3 + k) % ratings.length];
/** Detail ratings are optional, so some stay empty. */
const opt = (n: number, k: number) => ((n * 7 + k) % 9 === 0 ? null : star(n, k));
const outcomes = [
  'approve',
  'approve',
  'approve',
  'pending',
  'approve',
  'approve',
  'review',
  'approve',
  'approve',
  'approve',
  'reject',
  'approve',
  'approve',
  'pending',
  'approve',
  'hide',
  'approve',
  'approve',
  'escalate',
  'approve',
  'approve',
  'pending',
  'approve',
  'approve',
] as const;
const tags = {
  good: ['On-time Delivery', 'Professional Service', 'Satisfactory Experience'],
  bad: ['Late Delivery', 'Poor Communication', 'Package Damaged', 'Improper Handling'],
} as const;

function createFeedback() {
  const products = new Map(allProducts().map((p) => [p.id, p]));
  executeAll((perform, x) => {
    const skipped: string[] = [];
    // An example that breaks a rule is skipped, so one bad combination cannot lose the others.
    const at = (days: number, c: Command) => {
      try {
        return daysAgo(Math.max(0.1, days), () => perform(c));
      } catch (e) {
        skipped.push(c.action + ': ' + (e instanceof Error ? e.message : String(e)));
        return '';
      }
    };
    const age = (iso: string, extra: number) =>
      (Date.parse(now()) - Date.parse(iso)) / 86_400_000 - extra;
    const sellerOrders = new Set<string>();
    let n = 0;
    for (const o of x.orders.orders) {
      if (o.source === 'Dashboard') continue;
      for (const i of o.items) {
        const d = deliveryOf(x, o, i);
        if (!d.units) continue;
        const j = n++;
        const stars = star(j, 0);
        const key = o.id + i.groupId;
        // Product review for most delivered items. Some purchases are left unreviewed.
        if (j % 6 !== 5) {
          const photos = products.get(i.productId)?.media ?? [];
          const media =
            j % 3 === 0 && photos.length
              ? photos.slice(0, 1 + (j % 2)).map((m, k) => ({
                  type: (k ? 'Product Condition Image' : 'Review Image') as 'Review Image',
                  ref: m.src,
                  name: 'review-photo-' + (j + 1) + '-' + (k + 1) + '.webp',
                  size: 90_000 + j * 700,
                  mime: 'image/webp',
                  seconds: null,
                  description: 'Demonstration image',
                }))
              : [];
          const text = words[stars][j % 3].replaceAll('{p}', i.name.toLowerCase());
          const id = at(age(d.at, 1 + (j % 4)), {
            action: 'submit',
            token: crypto.randomUUID(),
            customerId: o.customerId,
            orderId: o.id,
            itemId: i.id,
            content: {
              title: titles[stars][j % 4],
              text,
              rating: stars,
              quality: opt(j, 1),
              value: opt(j, 2),
              accuracy: opt(j, 3),
              fit: i.category.toLowerCase().includes('clothing')
                ? (['True to size', 'Too small', 'Too large'] as const)[j % 3]
                : '',
              recommend: stars >= 4 ? true : stars <= 2 ? false : null,
            },
            media,
          });
          for (const m of x.s.media.filter((r) => r.reviewId === id)) m.synthetic = true;
        }
        // One seller rating for about two of three seller orders.
        if (!sellerOrders.has(key) && j % 3 !== 2) {
          sellerOrders.add(key);
          const r = star(j, 4);
          at(age(d.at, 1.5), {
            action: 'submitSeller',
            token: crypto.randomUUID(),
            customerId: o.customerId,
            orderId: o.id,
            sellerOrderId: i.groupId,
            rating: r,
            communication: opt(j, 5),
            fulfillment: opt(j, 6),
            accuracy: opt(j, 7),
            service: opt(j, 8),
            text:
              r >= 4
                ? 'The seller prepared the order quickly and answered my question. Demonstration feedback.'
                : r === 3
                  ? 'The order was complete, but the seller was slow to reply. Demonstration feedback.'
                  : 'The seller took long to dispatch and the updates were unclear. Demonstration feedback.',
          });
        }
      }
    }
    // Delivery feedback for shipments that went through Shipping Management.
    let k = 0;
    for (const t of x.ship.shipments) {
      if (t.status !== 'Delivered' || t.origin === 'Imported' || t.partner === 'Not recorded')
        continue;
      const j = k++;
      if (j % 4 === 3) continue;
      const r = star(j, 9);
      const good = r >= 4;
      const list = good ? tags.good : tags.bad;
      at(age(t.deliveredAt, 0.5 + (j % 3)), {
        action: 'submitDelivery',
        token: crypto.randomUUID(),
        customerId: t.customerId,
        orderId: t.orderId,
        shipmentId: t.id,
        rating: r,
        timeliness: opt(j, 10),
        handling: opt(j, 11),
        experience: opt(j, 12),
        tags: [list[j % list.length], list[(j + 1) % list.length]].filter(
          (v, q, a) => a.indexOf(v) === q,
        ) as never,
        text: good
          ? 'The parcel arrived on time and the agent was polite. Demonstration feedback.'
          : 'The parcel was late and the box was dented. Demonstration feedback.',
      });
    }
    // Moderation decisions. About two thirds are approved and published.
    const rows = x.s.products.concat(x.s.sellers as never[]).concat(x.s.deliveries as never[]);
    rows.forEach((r, j) => {
      const outcome = outcomes[j % outcomes.length];
      const when = age(r.submittedAt, 0.4);
      const move = (
        action: 'review' | 'approve' | 'reject' | 'hide' | 'escalate',
        reason = '',
        note = '',
      ) => at(when, { action, id: r.id, reason, note });
      if (outcome === 'pending') return;
      if (outcome === 'review') return void move('review');
      if (outcome === 'escalate') return void move('escalate', '', 'Needs a second opinion.');
      if (outcome === 'reject')
        return void move('reject', 'Promotional Spam', 'Demonstration rejection.');
      move('approve');
      if (outcome === 'hide')
        at(when - 0.2, {
          action: 'hide',
          id: r.id,
          reason: 'Private Personal Information',
          note: 'Hidden while the customer redacts it.',
        });
    });
    // Media of approved reviews. Most is approved, a little waits.
    x.s.media.forEach((m, j) => {
      const r = [...x.s.products].find((p) => p.id === m.reviewId)!;
      if (r.moderation !== 'Approved' || j % 5 === 4) return;
      at(age(r.moderatedAt || r.submittedAt, 0.2), {
        action: 'media',
        id: m.id,
        op: 'approve',
        reason: '',
      });
    });
    const open = x.s.products.filter(
      (r) => r.moderation === 'Approved' && r.visibility === 'Published',
    );
    // Helpful votes from other reviewers.
    const voters = [...new Set(x.s.products.map((r) => r.customerId))];
    open.forEach((r, j) => {
      const others = voters.filter((v) => v !== r.customerId);
      for (let q = 0; q < (j * 3) % 5; q++)
        at(age(r.publishedAt || r.submittedAt, 0.1 * q), {
          action: 'vote',
          reviewId: r.id,
          customerId: others[(j + q) % others.length],
          type: 'Helpful',
        });
      if (j % 7 === 3)
        at(0.5, {
          action: 'vote',
          reviewId: r.id,
          customerId: others[(j + 5) % others.length],
          type: 'Not helpful',
        });
    });
    // Replies from sellers and admins. Restricted sellers cannot reply.
    const active = new Set(
      sellerOptions()
        .filter((o) => o.active)
        .map((o) => o.id),
    );
    open.slice(0, 14).forEach((r, j) => {
      const mine = j % 3;
      const text =
        r.rating <= 3
          ? 'We are sorry that this was not what you expected. Our support team is ready to help with your order.'
          : 'Thank you for the kind feedback. We are glad that you enjoy your purchase.';
      if (mine === 0 && active.has(r.sellerId))
        at(0.8, {
          action: 'reply',
          reviewId: r.id,
          author: 'Seller',
          authorRef: r.sellerId,
          message: text,
          publish: j % 6 !== 0,
        });
      else if (mine === 1)
        at(0.6, {
          action: 'reply',
          reviewId: r.id,
          author: 'Admin',
          authorRef: '',
          message: 'Thank you for sharing your experience with the marketplace team.',
          publish: j % 4 !== 1,
        });
    });
    for (const p of x.s.replies.filter((q) => q.status === 'Pending Moderation').slice(0, 2))
      at(0.4, { action: 'replyUpdate', id: p.id, op: 'approve', message: '', reason: '' });
    // Reports. A report is an allegation and never hides a review by itself.
    const target = (q: number) => open[(q * 2 + 1) % open.length].id;
    const file = (
      q: number,
      reason: Command extends never ? never : string,
      severity: string,
      ref: string,
      text: string,
      type: 'Customer' | 'Seller' | 'Admin' | 'System' = 'Customer',
    ) =>
      at(2 + q, {
        action: 'report',
        reviewId: target(q),
        reporterType: type,
        reporterRef: ref,
        reason: reason as never,
        description: text,
        severity: severity as never,
        evidence: [],
      });
    file(
      0,
      'Spam or Advertisement',
      'Medium',
      'Customer (demo A)',
      'The review contains a link to another shop. Demonstration report.',
    );
    const r2 = file(
      1,
      'Fake Review Suspected',
      'High',
      'Customer (demo B)',
      'Several reviews with similar wording appeared on one day. Demonstration report.',
    );
    file(
      1,
      'Fake Review Suspected',
      'High',
      'Customer (demo C)',
      'The wording matches another review on this product. Demonstration report.',
    );
    const r3 = file(
      2,
      'Offensive Language',
      'High',
      'Seller demo',
      'The review uses abusive words about the seller staff. Demonstration report.',
      'Seller',
    );
    const r4 = file(
      3,
      'Duplicate Review',
      'Low',
      'Customer (demo D)',
      'This looks like a copy of an earlier review. Demonstration report.',
    );
    file(
      4,
      'Personal Information Exposure',
      'Critical',
      'Customer (demo E)',
      'A phone number seems to appear in the text. Demonstration report.',
    );
    const r6 = file(
      5,
      'Conflict of Interest',
      'Medium',
      'Seller demo',
      'The reviewer may know the competing seller. Demonstration report.',
      'Seller',
    );
    at(1.5, {
      action: 'reportStep',
      id: r2,
      op: 'assign',
      moderator: 'Moderator Asha',
      notes: '',
      outcome: 'No action',
      reason: '',
      supportCase: false,
    });
    at(1.4, {
      action: 'reportStep',
      id: r2,
      op: 'investigate',
      moderator: '',
      notes: '',
      outcome: 'No action',
      reason: '',
      supportCase: false,
    });
    at(1.2, {
      action: 'reportStep',
      id: r3,
      op: 'investigate',
      moderator: '',
      notes: '',
      outcome: 'No action',
      reason: '',
      supportCase: false,
    });
    at(1.0, {
      action: 'reportStep',
      id: r3,
      op: 'resolve',
      moderator: '',
      notes: 'The review contained abusive wording. The review is hidden.',
      outcome: 'Hidden',
      reason: 'Harassment',
      supportCase: true,
    });
    at(1.0, {
      action: 'reportStep',
      id: r4,
      op: 'dismiss',
      moderator: '',
      notes: 'The two reviews are about different purchases.',
      outcome: 'No action',
      reason: '',
      supportCase: false,
    });
    at(0.9, {
      action: 'reportStep',
      id: r6,
      op: 'investigate',
      moderator: '',
      notes: '',
      outcome: 'No action',
      reason: '',
      supportCase: false,
    });
    at(0.8, {
      action: 'reportStep',
      id: r6,
      op: 'resolve',
      moderator: '',
      notes: 'No link between the reviewer and the competing seller was found.',
      outcome: 'No action',
      reason: '',
      supportCase: false,
    });
    // Two customer edits. One waits for moderation while the earlier version stays public.
    const editable = open.filter((r) => r.revisions.length === 1).slice(-3);
    editable.slice(0, 2).forEach((r, j) =>
      at(0.3, {
        action: 'revise',
        id: r.id,
        content: {
          title: r.title,
          text:
            r.text +
            ' Update after more use: ' +
            (j ? 'it still works well.' : 'one small issue appeared.'),
          rating: j ? r.rating : Math.max(1, r.rating - 1),
          quality: r.quality,
          value: r.value,
          accuracy: r.accuracy,
          fit: r.fit,
          recommend: r.recommend,
        },
      }),
    );
    if (editable[2])
      at(0.2, {
        action: 'withdraw',
        id: editable[2].id,
        reason: 'The customer withdrew the review.',
      });
    // Everything created here is demonstration data and says so.
    for (const r of [...x.s.products, ...x.s.sellers, ...x.s.deliveries]) r.origin = 'Demo';
    if (skipped.length) console.warn('Skipped review examples:', skipped.slice(0, 5));
  });
}
