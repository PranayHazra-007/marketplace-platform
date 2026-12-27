import type { Product } from '../types';
export type Ref = { productId: string; variantId?: string };
export type Line = Ref & {
  id: string;
  seller: string;
  quantity: number;
  selected: boolean;
  price: number;
  added: number;
};
export type Option = { id: string; label: string; limit: number; price: number };
export type Item = Line & {
  skuId?: string;
  product?: Product;
  label?: string;
  options: Option[];
  limit: number;
  issue?: string;
  unit?: number;
  mrp?: number;
  taxInclusive?: boolean;
  physical?: boolean;
  logo?: string | null;
};
export type Cart = {
  id: string;
  version: number;
  items: Item[];
  saved: Item[];
  pin: string;
  mergePending: boolean;
  refreshAt?: number;
  rate: number;
};
export type Command =
  | ({ type: 'add'; quantity: number } & Ref)
  | { type: 'edit'; id: string; quantity?: number; variantId?: string }
  | { type: 'select'; ids: string[]; selected: boolean }
  | { type: 'remove'; ids: string[] }
  | { type: 'save' | 'restore' | 'discard'; id: string }
  | { type: 'estimate'; pin: string }
  | { type: 'coupon'; code: string }
  | { type: 'clear' | 'merge' | 'validate' };
export const key = 'storefront-carts-v1';
export const identity = (x: Line) => JSON.stringify([x.productId, x.variantId ?? null, x.seller]);
export const count = (cart?: Cart) => cart?.items.reduce((n, x) => n + x.quantity, 0) ?? 0;
export function allocate(rows: { id: string; value: number }[], amount: number) {
  const total = rows.reduce((n, x) => n + x.value, 0);
  if (!total || amount <= 0) return {};
  let remaining = Math.min(total, amount),
    base = total;
  return Object.fromEntries(
    [...rows]
      .sort((a, b) => a.id.localeCompare(b.id))
      .map((x) => {
        const share = base ? Number((BigInt(remaining) * BigInt(x.value)) / BigInt(base)) : 0;
        remaining -= share;
        base -= x.value;
        return [x.id, share];
      }),
  );
}
export function pricing(cart: Cart, discount = 0) {
  const lines = cart.items.filter((x) => x.selected && !x.issue && x.unit !== undefined);
  const subtotal = lines.reduce((n, x) => n + x.unit! * x.quantity, 0);
  const original = lines.reduce((n, x) => n + (x.mrp ?? x.unit!) * x.quantity, 0);
  const coupon = Math.max(0, Math.min(subtotal, Math.trunc(discount)));
  const allocations = allocate(
    lines.map((x) => ({ id: x.id, value: x.unit! * x.quantity })),
    coupon,
  );
  const tax = lines.reduce(
    (n, x) =>
      n +
      (x.taxInclusive
        ? 0
        : Math.round(((x.unit! * x.quantity - (allocations[x.id] ?? 0)) * cart.rate) / 10000)),
    0,
  );
  const shipping = lines.some((x) => x.physical) ? null : 0;
  return {
    quantity: count(cart),
    distinct: cart.items.length,
    selected: lines.length,
    subtotal,
    original,
    coupon,
    allocations,
    tax,
    fees: 0,
    shipping,
    savings: original - subtotal + coupon,
    payable: subtotal - coupon + tax,
  };
}
export function groups(items: Item[]) {
  const list = new Map<string, Item[]>();
  for (const x of items) {
    const rows = list.get(x.seller) ?? [];
    rows.push(x);
    list.set(x.seller, rows);
  }
  return [...list];
}
export type CheckoutContext = {
  cartId: string;
  version: number;
  customer?: string;
  groups: ReturnType<typeof groups>;
  summary: ReturnType<typeof pricing>;
  pin: string;
  provisional: true;
};
