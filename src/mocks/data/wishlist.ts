import { z } from 'zod';
import { current } from './customer-auth';
import { catalogRows, publicSources } from './storefront';
import { productOffer } from './product-details';
import {
  comparison,
  identity,
  limit,
  mergeRecords,
  storageKey,
  type List,
  type Reference,
  type Command,
  type Snapshot,
  type Item,
  type Shared,
  type Wishlist,
} from '@/modules/customer/wishlist/model';
export class WishlistError extends Error {
  constructor(
    message: string,
    public status = 409,
  ) {
    super(message);
  }
}
const id = z.string().trim().min(1).max(240);
const variantId = id.optional();
const alerts = z.object({ priceDrop: z.boolean(), restock: z.boolean() }).strict();
const row = z
  .object({
    id: z.uuid(),
    productId: id,
    variantId,
    saved: z.int().positive(),
    price: z.int().nonnegative(),
    currency: z.string().regex(/^[A-Z]{3}$/),
  })
  .strict();
const lists = z.record(
  z.string().regex(/^(guest|customer:.+)$/),
  z
    .object({
      items: z
        .array(row)
        .max(limit)
        .refine(
          (items) =>
            new Set(items.map(identity)).size === items.length &&
            new Set(items.map((i) => i.id)).size === items.length,
        ),
      alerts,
      share: z.object({ id: z.uuid(), expires: z.int().positive() }).optional(),
    })
    .strict(),
);
export const inputs = {
  add: z.object({ productId: id, variantId }).strict(),
  replace: z.object({ variantId: id.nullable() }).strict(),
  remove: z.object({ ids: z.array(z.uuid()).nonempty().max(limit) }).strict(),
  alerts,
};
function owner(token: string | null) {
  if (token === null) return 'guest';
  try {
    return 'customer:' + current(token).id;
  } catch {
    throw new WishlistError('Sign in again to access saved items.', 401);
  }
}
const empty = (): List => ({ items: [], alerts: { priceDrop: false, restock: false } });
export async function indexCatalog(mobile: boolean, signed: boolean) {
  const stock = new Set<string>();
  const rows = await catalogRows(undefined, stock);
  const map = new Map(rows.map((x) => [x.record.id, x]));
  const { currency } = await publicSources.config();
  const now = Date.now();
  const dates: number[] = [];
  function resolve(ref: Reference): Omit<Item, keyof Snapshot> {
    const found = map.get(ref.productId);
    if (!found)
      return { status: stock.has(ref.productId) ? 'Out of stock' : 'Product unavailable' };
    const { product: p, record, items, effective, valid } = found;
    const choices =
      record.type === 'variable'
        ? record.skus
            .filter((s) => s.active && valid.has(s.id))
            .map((s) => ({
              id: s.id,
              available: items.some((i) => i.skuId === s.id),
              label: record.variantAttributeIds
                .map((key) => {
                  const attr = effective.find((e) => e.attribute.id === key)!;
                  return (
                    attr.attribute.name +
                    ' · ' +
                    attr.values.find((x) => x.id === s.combination[key])!.label
                  );
                })
                .join(' / '),
            }))
        : undefined;
    const opt = choices?.find((x) => x.id === ref.variantId);
    if (ref.variantId && !opt) return { status: 'Variant unavailable', choices };
    const sku = record.skus.find((s) => s.id === ref.variantId);
    if (sku && (!Number.isSafeInteger(sku.sellingMinor) || sku.sellingMinor < 0))
      return { status: 'Variant unavailable', choices };
    const { campaign, changes } = productOffer(p, signed, mobile, now);
    dates.push(...changes);
    const available = opt?.available ?? true;
    const deal = available ? campaign?.prices[p.slug] : undefined;
    const min = deal ?? sku?.sellingMinor ?? p.min;
    const mrp = sku?.mrpMinor ?? p.mrp;
    const original = deal === undefined ? mrp : Math.max(mrp ?? 0, p.min);
    const product = {
      ...p,
      min,
      max: sku || deal !== undefined ? min : p.max,
      mrp: original && original > min ? original : null,
      available,
      ...(sku
        ? {
            image: sku.image || record.media[0]?.src || '',
            alt: p.name + ' ' + opt?.label,
            secondary: undefined,
            variants: undefined,
          }
        : {}),
    };
    return { product, choices, label: opt?.label, status: available ? 'In stock' : 'Out of stock' };
  }
  function expand(x: Snapshot): Item {
    const info = resolve(x);
    return {
      ...x,
      ...info,
      change: info.product ? comparison(x, x, info.product.min, currency) : undefined,
    };
  }
  function snapshot(ref: Reference, existing?: Snapshot): Snapshot {
    const result = resolve(ref);
    if (!result.product || !result.product.available)
      throw new WishlistError('This product or option is unavailable.');
    return {
      productId: ref.productId,
      variantId: ref.variantId,
      id: existing?.id ?? crypto.randomUUID(),
      saved: Date.now(),
      price: result.product.min,
      currency,
    };
  }
  return { snapshot, expand, refresh: () => (dates.length ? Math.min(...dates) : undefined) };
}
const removed = new Map<string, { owner: string; row: Snapshot; expires: number }>();
// One synchronous commit after all asynchronous reads keeps guest transfer atomic.
export async function wishlist(
  token: string | null,
  mobile: boolean,
  command?: Command,
  sharedId?: string,
): Promise<Wishlist | Shared> {
  if (!command && !sharedId) {
    const db = lists.parse(JSON.parse(localStorage.getItem(storageKey) ?? '{}'));
    const key = owner(token),
      list = db[key];
    if (!list?.items.length)
      return {
        items: [],
        alerts: list?.alerts ?? empty().alerts,
        mergePending: key !== 'guest' && !!db.guest?.items.length,
      };
  }
  const catalog = await indexCatalog(mobile, !sharedId && token !== null);
  const run = (): Wishlist | Shared => {
    const db: Record<string, List> = lists.parse(
      JSON.parse(localStorage.getItem(storageKey) ?? '{}'),
    );
    const now = Date.now();
    if (sharedId !== undefined) {
      const list = Object.values(db).find((l) => l.share?.id === sharedId);
      if (!list?.share || list.share.expires <= now)
        throw new WishlistError('This link is unavailable.', 404);
      const items = list.items
        .map(catalog.expand)
        .flatMap(({ product, status, label, variantId }) =>
          product ? [{ product, status, label, variantId }] : [],
        );
      return { items, refreshAt: Math.min(catalog.refresh() ?? Infinity, list.share.expires) };
    }
    const key = owner(token);
    const list = db[key] ?? empty();
    if (list.share && list.share.expires <= now) delete list.share;
    function unique(ref: Reference, except?: string) {
      if (list.items.some((x) => x.id !== except && identity(x) === identity(ref)))
        throw new WishlistError('Already saved in your wishlist.');
    }
    let undo: Snapshot | undefined;
    if (command) {
      switch (command.type) {
        case 'add':
          unique(command);
          list.items.push(catalog.snapshot(command));
          break;
        case 'remove': {
          const ids = new Set(command.ids);
          if (
            !ids.size ||
            ids.size !== command.ids.length ||
            list.items.filter((i) => ids.has(i.id)).length !== ids.size
          )
            throw new WishlistError('Selection has changed. Refresh your wishlist.', 404);
          if (ids.size === 1) undo = list.items.find((i) => ids.has(i.id));
          list.items = list.items.filter((i) => !ids.has(i.id));
          break;
        }
        case 'undo': {
          const prior = removed.get(command.id);
          if (!prior || prior.owner !== key || prior.expires < now)
            throw new WishlistError('Undo expired.');
          unique(prior.row);
          list.items.push(prior.row);
          break;
        }
        case 'replace': {
          const i = list.items.findIndex((x) => x.id === command.id);
          if (i < 0) throw new WishlistError('Saved item not found.', 404);
          const previous = list.items[i],
            ref = { productId: previous.productId, variantId: command.variantId };
          unique(ref, previous.id);
          if (identity(previous) !== identity(ref)) list.items[i] = catalog.snapshot(ref, previous);
          break;
        }
        case 'clear':
          list.items = [];
          break;
        case 'merge':
          if (key === 'guest') throw new WishlistError('Please sign in first.', 401);
          if (db.guest?.items.length) {
            // Keep inaccessible references removable without revealing restricted fields.
            list.items = mergeRecords(list.items, db.guest.items);
            delete db.guest;
          }
          break;
        case 'share':
          list.share ??= { id: crypto.randomUUID(), expires: now + 7 * 86400000 };
          break;
        case 'revoke':
          if (list.share?.id !== command.id) throw new WishlistError('Link not found.', 404);
          delete list.share;
          break;
        case 'alerts':
          list.alerts = command.alerts;
          break;
      }
      if (list.items.length > limit)
        throw new WishlistError('Wishlist limit is ' + limit + '. Remove items and try again.');
      if (!list.items.length) delete list.share;
      db[key] = list;
    }
    const items = list.items.map(catalog.expand);
    if (command) localStorage.setItem(storageKey, JSON.stringify(lists.parse(db)));
    if (undo) {
      const id = undo.id;
      removed.set(id, { owner: key, row: undo, expires: now + 10000 });
      setTimeout(() => {
        if ((removed.get(id)?.expires ?? 0) <= Date.now()) removed.delete(id);
      }, 10010);
    }
    if (command?.type === 'undo') removed.delete(command.id);
    const refreshAt = Math.min(list.share?.expires ?? Infinity, catalog.refresh() ?? Infinity);
    return {
      ...list,
      items,
      mergePending: key !== 'guest' && !!db.guest?.items.length,
      refreshAt: Number.isFinite(refreshAt) ? refreshAt : undefined,
    };
  };
  return command && globalThis.navigator?.locks
    ? navigator.locks.request(storageKey, async () => run())
    : run();
}
