import { allProducts } from './products';
import { readAttributeState } from './attributes';
import {
  sellerOptions,
  listStores,
  resolveCommission,
} from '@/modules/admin/sellers/shared/services/repository';
import { getInventorySnapshot } from '@/modules/admin/inventory/shared/services/repository';
import { dispatchNetwork } from '@/modules/admin/warehouses/shared/services/repository';
import { productSpriteIndex } from '@/modules/admin/products/utils/products';
import { customerSnapshot } from '@/modules/admin/customers/shared/checkout';
import { detail } from './customer-query';
import { customerData } from './customers';
import { now } from './clock';
import { groupValues } from '@/shared/configuration/store';
import { readPayments, checkMethod } from './payment-store';
import { methodFor } from './payment-ledger';
import { policyFor, storedReturns } from './returns-store';
import { currentRules, draftCart } from './promotion-cart';
import { evaluate } from '@/modules/admin/promotions/shared/engine/evaluate';
import {
  draftSchema,
  portion,
  check,
  sum,
  totals,
  type Settings,
  type Choice,
  type Draft,
  type Order,
  type Item,
} from '@/modules/admin/orders/shared/domain';
export function catalog() {
  const network = dispatchNetwork(),
    inv = getInventorySnapshot(),
    stores = listStores({}),
    sellers = sellerOptions(),
    attrs = readAttributeState();
  const choices: Choice[] = [];
  for (const p of allProducts()) {
    if (p.approval !== 'approved' || p.publication !== 'published' || p.visibility !== 'public')
      continue;
    const store = stores.find((x) => x.sellerId === p.sellerId);
    if (
      p.sellerId &&
      (!sellers.some((x) => x.id === p.sellerId && x.active) || store?.status !== 'active')
    )
      continue;
    for (const sku of p.skus.filter((x) => x.active)) {
      const records = inv.records.filter((r) => r.skuId === sku.id && r.sellerId === p.sellerId);
      const sites = records.flatMap((r) => {
        const l = network.locations.find(
          (x) => x.stockLocationId === r.locationId && x.active && x.sellable,
        );
        const w = network.warehouses.find(
          (x) =>
            x.id === l?.warehouseId &&
            x.active &&
            x.canDispatch &&
            x.operationalStatus === 'operational',
        );
        if (
          !l ||
          !w ||
          !inv.locations.some((x) => x.id === r.locationId && x.active) ||
          (w.ownership === 'seller' && w.sellerId !== p.sellerId) ||
          (l.sellerId && l.sellerId !== p.sellerId) ||
          (l.allowedCategoryIds.length && !l.allowedCategoryIds.includes(p.categoryId))
        )
          return [];
        return [
          {
            locationId: l.id,
            stockId: r.locationId,
            warehouse: w.name,
            warehouseId: w.id,
            available: Math.max(0, r.onHand - r.reserved - r.unavailable),
          },
        ];
      });
      const variant = Object.values(sku.combination)
        .map((v) => attrs.values.find((x) => x.id === v)?.label ?? v)
        .join(' / ');
      choices.push({
        name: p.name,
        productId: p.id,
        category: p.categoryName,
        categoryId: p.categoryId,
        brand: p.brandName,
        type: p.type,
        skuId: sku.id,
        sku: sku.code,
        price: sku.sellingMinor,
        cost: sku.costMinor,
        image: sku.image || p.media[0]?.src || '',
        index: productSpriteIndex(p),
        sellerId: p.sellerId ?? '',
        seller: p.sellerName || 'Platform',
        store: store?.name ?? 'Platform store',
        variant,
        sites,
        backorder: records.some((r) => r.backorderAllowed),
      });
    }
  }
  return choices;
}
export function buyer(id: string, settings: Settings) {
  const d = detail(id),
    { settings: customerSettings, groups } = customerData().state;
  const snap = customerSnapshot(d, customerSettings, groups);
  check(
    d.person.status === 'Active' &&
      !d.restriction?.capabilities.includes('New orders') &&
      (!settings.requireCustomer || snap.orderEligible),
    'Customer is restricted or verification is incomplete.',
  );
  return { d, snap };
}
export function quote(input: Draft, s: Settings, id = 'Preview'): Order {
  check(s.allowCreation, 'Admin orders are disabled.');
  const d = draftSchema.parse(input),
    { d: person, snap } = buyer(d.customerId, s);
  const shipping = snap.shipping.find((a) => a.id === d.shippingId),
    billing = snap.billing.find((a) => a.id === d.billingId);
  check(shipping && billing, 'Choose eligible shipping and billing addresses.');
  check(!s.requireAddress || (shipping.pin && billing.pin), 'Both addresses require postal codes.');
  check(s.allowDiscount || !d.discount, 'Manual discounts disabled.');
  check(new Set(d.lines.map((x) => x.skuId)).size === d.lines.length, 'Combine duplicate SKUs.');
  const list = catalog(),
    sellerIds: string[] = [],
    created = now();
  const returns = storedReturns(),
    goods = allProducts();
  const base = sum(d.lines, (x) => x.price * x.quantity);
  // Promotions run only when the draft asks for them, so other callers keep their prices.
  const promo =
    d.coupons?.length || d.automatic
      ? evaluate(draftCart(d, list, shipping, created), currentRules())
      : undefined;
  const sale = base - (promo?.discount ?? 0);
  check(
    Number.isSafeInteger(base) && base > 0 && d.discount <= sale,
    'Invalid merchandise subtotal or discount.',
  );
  const net = sale - d.discount;
  const rate = groupValues('tax').enabled ? s.taxBasisPoints : 0;
  const tax = Number(
    (BigInt(net) * BigInt(rate) + BigInt(s.taxInclusive ? 10000 + rate : 10000) / 2n) /
      BigInt(s.taxInclusive ? 10000 + rate : 10000),
  );
  let cursor = 0,
    paid = 0;
  const items: Item[] = d.lines.map((line, i) => {
    const x = list.find((y) => y.skuId === line.skuId);
    check(x, 'Product, seller or SKU is unavailable.');
    check(line.price === x.price, 'Prices changed. Refresh the catalog.');
    check(line.quantity <= s.maximumQuantity, 'Quantity exceeds configured limit.');
    check(
      sum(x.sites, (t) => t.available) >= line.quantity || (s.allowBackorders && x.backorder),
      'Insufficient stock for ' + x.sku,
    );
    const gross = x.price * line.quantity;
    const offer = promo?.lines[i],
      value = gross - (offer?.discount ?? 0);
    // The manual discount and tax follow what is left after promotions.
    const split = (amount: number) =>
      sale ? portion(amount, paid + value, sale) - portion(amount, paid, sale) : 0;
    const manual = split(d.discount),
      discount = manual + gross - value,
      itemTax = split(tax);
    const shipping =
      portion(d.shipping, cursor + gross, base) -
      portion(d.shipping, cursor, base) -
      (offer?.shippingDiscount ?? 0);
    cursor += gross;
    paid += value;
    const sellerShare = sum(
      (offer?.offers ?? []).filter((o) => o.afterDiscount),
      (o) => o.discount - o.platform,
    );
    if (!sellerIds.includes(x.sellerId)) sellerIds.push(x.sellerId);
    const calc = x.sellerId
      ? resolveCommission({
          sellerId: x.sellerId,
          categoryId: x.categoryId,
          valueMinor: gross - manual - sellerShare,
          quantity: line.quantity,
        })
      : null;
    const { sites, backorder, ...product } = x;
    void sites;
    void backorder;
    return {
      ...product,
      id: id + '-I' + (i + 1),
      parentId: id,
      groupId: id + '-S' + (sellerIds.indexOf(x.sellerId) + 1),
      quantity: line.quantity,
      discount,
      shipping,
      tax: itemTax,
      total: gross - discount + shipping + (s.taxInclusive ? 0 : itemTax),
      commission: calc?.commissionMinor ?? 0,
      rule: calc?.rule ?? null,
      returned: 0,
      policy: policyFor(
        returns,
        x,
        created,
        goods.find((p) => p.id === x.productId),
      ),
      ...(offer?.offers.length ? { offers: offer.offers } : {}),
    };
  });
  const total = totals(items).total;
  check(
    Number.isSafeInteger(total) && total >= s.minimumMinor,
    'Total is below the minimum or out of range.',
  );
  const maximum = Number(groupValues('orders').maximumMinor);
  check(!maximum || total <= maximum, 'Total is above the maximum order amount.');
  const payments = readPayments(),
    method = methodFor(payments, d.method);
  checkMethod(payments, method, total, person.person.groups, s.allowCOD);
  check(
    !method.locations.length ||
      items.every((i) =>
        list
          .find((x) => x.skuId === i.skuId)!
          .sites.some((t) => t.available && method.locations.includes(t.warehouseId)),
      ),
    method.name + ' is not available from the fulfillment locations with stock.',
  );
  if (d.method === 'Wallet')
    check(
      customerData().state.settings.wallet &&
        !person.person.frozen &&
        Math.round(person.person.balance * 100) >= total &&
        total > 0,
      'Wallet disabled, frozen or insufficient balance.',
    );
  return {
    id,
    token: d.token,
    source: 'Admin',
    customerId: d.customerId,
    code: snap.code,
    customer: snap.name,
    email: snap.email,
    phone: snap.phone,
    avatar: person.person.image,
    city: shipping.city,
    shipping,
    billing,
    currency: 'INR',
    customerNote: d.customerNote,
    items,
    by: 'Super Admin',
    created,
    updated: created,
    method: d.method,
    payment:
      d.method === 'Cash on Delivery' ? 'Pending' : d.method === 'Wallet' ? 'Paid' : d.simulation,
    paymentRef: payments.settings.referenceFormat.replace('{ORDER}', id),
    confirmed: false,
    hold: '',
    taxInclusive: s.taxInclusive,
    taxBasisPoints: s.taxBasisPoints,
    events: [],
    notes: [],
    shipments: [],
    exceptions: [],
    cancellations: [],
    ...(promo
      ? {
          promotions: {
            coupons: d.coupons ?? [],
            applied: promo.applied,
            rejected: promo.rejected,
          },
        }
      : {}),
  };
}
