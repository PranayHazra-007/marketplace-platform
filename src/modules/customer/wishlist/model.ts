import type { Product } from '../types';
export const limit = 100;
export const storageKey = 'storefront-wishlists-v1';
export type Reference = { productId: string; variantId?: string };
export type Snapshot = Reference & { id: string; saved: number; price: number; currency: string };
export type Alerts = { priceDrop: boolean; restock: boolean };
export type Share = { id: string; expires: number };
export type List = { items: Snapshot[]; alerts: Alerts; share?: Share };
export type Availability =
  'In stock' | 'Out of stock' | 'Variant unavailable' | 'Product unavailable';
export type PublicItem = {
  product?: Product;
  status: Availability;
  label?: string;
  variantId?: string;
};
export type Item = Snapshot &
  PublicItem & { choices?: { id: string; label: string; available: boolean }[]; change?: number };
export type Wishlist = Omit<List, 'items'> & {
  items: Item[];
  mergePending?: boolean;
  refreshAt?: number;
};
export type Shared = { items: PublicItem[]; refreshAt: number };
export type Command =
  | ({ type: 'add' } & Reference)
  | { type: 'remove'; ids: string[] }
  | { type: 'replace'; id: string; variantId?: string }
  | { type: 'clear' | 'merge' | 'share' }
  | { type: 'revoke' | 'undo'; id: string }
  | { type: 'alerts'; alerts: Alerts };
export type MoveToCart = Reference & { wishlistItemId: string; quantity: number };
export type MoveSelected = (selection: MoveToCart[]) => Promise<{ addedItemIds: string[] }>;
export const identity = (r: Reference) => JSON.stringify([r.productId, r.variantId ?? null]);
export const count = (list?: Wishlist) => list?.items.length ?? 0;
export function comparison(saved: Snapshot, ref: Reference, price: number, currency: string) {
  if (
    identity(saved) !== identity(ref) ||
    saved.currency !== currency ||
    !Number.isSafeInteger(saved.price) ||
    saved.price < 0 ||
    !Number.isSafeInteger(price) ||
    price < 0
  )
    return;
  return saved.price - price;
}
export function mergeRecords(account: Snapshot[], guest: Snapshot[]) {
  const seen = new Set(account.map(identity));
  const items = [...account];
  for (const row of guest) {
    const id = identity(row);
    if (!seen.has(id)) {
      items.push(row);
      seen.add(id);
    }
  }
  return items;
}
export function optimistic(list: Wishlist, command: Command): Wishlist {
  if (command.type === 'remove')
    return { ...list, items: list.items.filter((x) => !command.ids.includes(x.id)) };
  if (command.type === 'clear') return { ...list, items: [] };
  if (command.type === 'add' && !list.items.some((x) => identity(x) === identity(command)))
    return {
      ...list,
      items: [
        ...list.items,
        {
          ...command,
          id: 'pending',
          price: 0,
          currency: '',
          saved: Date.now(),
          status: 'Product unavailable',
        },
      ],
    };
  return list;
}
export const sorts = [
  'Recently added',
  'Oldest added',
  'Price low to high',
  'Price high to low',
  'Highest rated',
  'Largest price drop',
  'Name A–Z',
] as const;
export type Filter = {
  search: string;
  status: string;
  category: string;
  brand: string;
  sort: string;
};
export const initial: Filter = { search: '', status: '', category: '', brand: '', sort: sorts[0] };
export function visibleItems(items: Item[], f: Filter) {
  const priceDirection = f.sort === sorts[2] ? 1 : -1;
  return items
    .filter((x) => {
      const p = x.product;
      return (
        (!f.category || p?.category === f.category) &&
        (!f.brand || p?.brand === f.brand) &&
        (!f.status ||
          x.status === f.status ||
          (f.status === 'Price dropped' && (x.change ?? 0) > 0)) &&
        [p?.name, p?.brand, p?.category, p?.store, x.label]
          .join(' ')
          .toLowerCase()
          .includes(f.search.trim().toLowerCase())
      );
    })
    .sort((a, b) => {
      let order = 0;
      switch (f.sort) {
        case sorts[1]:
          order = a.saved - b.saved;
          break;
        case sorts[2]:
        case sorts[3]:
          order =
            a.product && b.product
              ? (a.product.min - b.product.min) * priceDirection
              : Number(!!b.product) - Number(!!a.product);
          break;
        case sorts[4]:
          order = (b.product?.rating ?? -1) - (a.product?.rating ?? -1);
          break;
        case sorts[5]:
          order = Math.max(0, b.change ?? 0) - Math.max(0, a.change ?? 0);
          break;
        case sorts[6]:
          order = (a.product?.name ?? '\uffff').localeCompare(b.product?.name ?? '\uffff');
          break;
      }
      return order || b.saved - a.saved || a.id.localeCompare(b.id);
    });
}
