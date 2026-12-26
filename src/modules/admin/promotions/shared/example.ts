import { evaluate, type Cart, type CartLine, type Evaluation } from './engine/evaluate';
import { noUsage } from './engine/usage';
import type { Config, Promotion, PromotionInput } from './domain';

/**
 * Prices one example cart with the same engine that checkout uses. Nothing is stored, and the
 * dates are ignored so that a draft or a future offer can be seen at work.
 * shortcut: the category chain is only the product category, upgrade when ancestors matter here.
 */
export function example(
  p: PromotionInput,
  config: Config,
): { evaluation: Evaluation; note: string } | string {
  const e = p.eligibility;
  const flash = p.benefit.type === 'Flash Sale' ? p.benefit.items.map((i) => i.skuId) : [];
  const reward = p.benefit.type === 'Buy X Get Y' ? [...p.benefit.rewardProductIds] : [];
  const lines = config.products.flatMap((product) =>
    !product.sellable ||
    (e.productIds.length + e.skuIds.length > 0 &&
      !e.productIds.includes(product.id) &&
      !product.skus.some((k) => e.skuIds.includes(k.id))) ||
    e.excludedProductIds.includes(product.id) ||
    (e.categoryIds.length > 0 && !e.categoryIds.includes(product.categoryId)) ||
    (e.brandIds.length > 0 && !e.brandIds.includes(product.brandId)) ||
    (e.sellerIds.length > 0 && !e.sellerIds.includes(product.sellerId))
      ? []
      : product.skus
          .filter(
            (k) =>
              k.available > 0 &&
              !e.excludedSkuIds.includes(k.id) &&
              (!flash.length || flash.includes(k.id)),
          )
          .map((k): CartLine => ({
            key: k.id,
            skuId: k.id,
            sku: k.code,
            name: product.name,
            variant: k.variant,
            image: k.image || product.image,
            index: product.index,
            productId: product.id,
            categoryIds: [product.categoryId],
            brandId: product.brandId,
            sellerId: product.sellerId,
            store: config.sellers.find((s) => s.id === product.sellerId)?.name ?? 'Platform store',
            price: k.price,
            quantity: 1,
            available: k.available,
          })),
  );
  void reward;
  if (!lines.length) return 'No sellable product matches this scope, so there is nothing to price.';
  const line = lines[0];
  const need =
    p.benefit.type === 'Buy X Get Y'
      ? p.benefit.buy + p.benefit.get
      : Math.max(1, p.minimumQuantity);
  const byValue = p.minimumAmount ? Math.ceil(p.minimumAmount / line.price) : 1;
  const first =
    p.benefit.type === 'Tiered' && p.benefit.basis === 'Order value'
      ? Math.ceil(p.benefit.tiers[0].from / line.price)
      : 1;
  const quantity = Math.min(line.available, Math.max(need, byValue, first, 1));
  const cart: Cart = {
    customer: {
      id: 'example',
      groupIds: e.groupIds,
      segmentIds: e.segmentIds,
      tierId: e.tierIds[0] ?? '',
      firstOrder: true,
      newCustomer: true,
      restricted: '',
    },
    lines: [{ ...line, quantity }],
    coupons: p.code ? [p.code] : [],
    automatic: true,
    method: e.methods[0] ?? 'UPI',
    zoneId: e.zoneIds[0] ?? '',
    unserviceable: '',
    service: 'Standard',
    shipping: 5000,
    at: new Date().toISOString(),
  };
  const candidate: Promotion = {
    ...p,
    id: 'example',
    status: 'Active',
    approval: 'Not required',
    approvedBy: '',
    reviewNote: '',
    recorded: '',
    createdBy: '',
    createdAt: '',
    updatedAt: '',
    campaignId: '',
    from: new Date(Date.now() - 864e5).toISOString(),
    to: new Date(Date.now() + 864e5).toISOString(),
    totalLimit: 0,
    customerLimit: 0,
    maximumUnits: 0,
    budget: 0,
  };
  const evaluation = evaluate(cart, {
    promotions: [candidate],
    campaigns: [],
    usage: new Map([['example', noUsage()]]),
    settings: config.settings,
  });
  return {
    evaluation,
    note:
      quantity +
      ' × ' +
      line.name +
      ' ' +
      line.sku +
      ' for a matching customer. Dates, limits and budgets are ignored.',
  };
}
