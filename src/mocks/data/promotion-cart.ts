import { todayKey } from '@/modules/admin/dashboard/utils/dates';
import type { Person, Restriction } from '@/modules/admin/customers/shared/domain';
import { check, sum, type Choice, type Draft } from '@/modules/admin/orders/shared/domain';
import type { CartInput, Store } from '@/modules/admin/promotions/shared/domain';
import type {
  Cart,
  CartCustomer,
  CartLine,
  Rules,
} from '@/modules/admin/promotions/shared/engine/evaluate';
import { usageMap } from '@/modules/admin/promotions/shared/engine/usage';
import { availability, rateQuote, resolveRate } from '@/modules/admin/shipping/shared/domain';
import { deriveCategories, readCategories } from './categories';
import { customerData } from './customers';
import { readOrders } from './order-store';
import { allProducts } from './products';
import { storedPromotions } from './promotion-store';
import { storedShipping } from './shipping-store';

/** Stand-in parcel, because catalog products have no recorded weight. */
export const sampleParcel = {
  type: 'Box',
  grams: 1000,
  length: 30,
  width: 20,
  height: 15,
  fragile: false,
} as const;

/** Builds engine input from the shared catalog, customer and shipping records. */
export function cartLines(
  choices: Choice[],
  lines: { skuId: string; quantity: number }[],
): CartLine[] {
  const paths = new Map(deriveCategories(readCategories()).map((c) => [c.id, c.path]));
  const goods = new Map(allProducts().map((p) => [p.id, p]));
  return lines.map(({ skuId, quantity }, i) => {
    const x = choices.find((c) => c.skuId === skuId);
    check(x, 'Product, seller or SKU is unavailable.');
    return {
      key: String(i),
      skuId,
      sku: x.sku,
      name: x.name,
      variant: x.variant,
      image: x.image,
      index: x.index,
      productId: x.productId,
      categoryIds: [x.categoryId, ...(paths.get(x.categoryId) ?? []).map((c) => c.id)],
      brandId: goods.get(x.productId)?.brandId ?? '',
      sellerId: x.sellerId,
      store: x.store,
      price: x.price,
      quantity,
      available: sum(x.sites, (s) => s.available),
    };
  });
}
export function cartCustomer(
  p: Person,
  restriction: Restriction | undefined,
  newDays: number,
): CartCustomer {
  return {
    id: p.id,
    groupIds: p.groups,
    segmentIds: p.segments,
    tierId: p.tier,
    // Cancelled orders never reached the customer. An unknown history is not a first order.
    firstOrder: p.orders === null ? null : p.orders - (p.cancelled ?? 0) === 0,
    newCustomer: p.daysRegistered <= newDays,
    restricted:
      p.status !== 'Active'
        ? 'The customer account is ' + p.status.toLowerCase() + '.'
        : restriction?.capabilities.includes('Promotions')
          ? 'Promotions are restricted for this customer.'
          : '',
  };
}
export function customerOf(id: string) {
  const { people, state } = customerData();
  const person = people.get(id);
  check(person, 'Customer not found.');
  return cartCustomer(person, state.restrictions[id], state.settings.newDays);
}
export const rulesOf = (s: Store): Rules => ({
  promotions: s.promotions,
  campaigns: s.campaigns,
  usage: usageMap(s.redemptions, s.settings),
  settings: s.settings,
});
/** The cart of an order draft. The zone comes from the serviceability rules of Shipping Management. */
export function draftCart(
  d: Draft,
  choices: Choice[],
  place: { pin: string; country: string; city: string; state: string },
  at: string,
): Cart {
  const lines = cartLines(choices, d.lines);
  const shipping = storedShipping();
  const site = choices.find((c) => c.skuId === d.lines[0].skuId)?.sites.find((s) => s.available);
  const found = availability(
    { ...shipping, allowCOD: readOrders().settings.allowCOD },
    {
      ...place,
      warehouseId: site?.warehouseId || 'none',
      partnerId: '',
      service: '',
      method: d.method,
      value: sum(lines, (l) => l.price * l.quantity),
      packages: [sampleParcel],
    },
    todayKey(),
  );
  return {
    customer: customerOf(d.customerId),
    lines,
    coupons: d.coupons ?? [],
    automatic: d.automatic ?? false,
    method: d.method,
    zoneId: found.zoneId,
    unserviceable: found.serviceable ? '' : found.reason,
    service: shipping.settings.defaultService,
    shipping: d.shipping,
    at,
  };
}
/** The cart of the simulator and of the reservation endpoint, plus the carrier estimate. */
export function inputCart(input: CartInput, choices: Choice[]): { cart: Cart; carrier: number } {
  const lines = cartLines(choices, input.lines);
  const { zones, rates, settings } = storedShipping();
  const zone = zones.find((z) => z.id === input.zoneId);
  const service = input.service || settings.defaultService;
  const rate =
    zone &&
    resolveRate(
      rates,
      { partnerId: '', service, warehouseId: '', zoneId: zone.id },
      todayKey(),
      settings.defaultRateId,
    );
  const quote =
    zone &&
    rate &&
    rateQuote(
      rate,
      zone,
      {
        packages: [sampleParcel],
        method: input.method,
        value: sum(lines, (l) => l.price * l.quantity),
        service,
      },
      settings.divisor,
      settings,
    );
  return {
    carrier: quote?.carrier ?? 0,
    cart: {
      customer: customerOf(input.customerId),
      lines,
      coupons: input.coupons,
      automatic: input.automatic,
      method: input.method,
      zoneId: input.zoneId,
      unserviceable: !zone
        ? 'Choose a delivery zone first.'
        : !zone.active || zone.restricted
          ? zone.name + ' cannot be served.'
          : '',
      service,
      shipping: input.shipping ?? quote?.customer ?? 0,
      at: input.at,
      promotionId: input.promotionId,
    },
  };
}
export const currentRules = () => rulesOf(storedPromotions());
