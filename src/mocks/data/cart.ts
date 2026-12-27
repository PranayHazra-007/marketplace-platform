import { z } from 'zod';
import { current } from './customer-auth';
import { catalogRows } from './storefront';
import { availability, orderSettings, productOffer } from './product-details';
import { listStores } from '@/modules/admin/sellers/shared/services/repository';
import {
  groups,
  identity,
  key,
  pricing,
  type Cart,
  type CheckoutContext,
  type Command,
  type Item,
  type Line,
  type Ref,
} from '@/modules/customer/cart/model';

export class CartError extends Error {
  constructor(
    message: string,
    public status = 409,
  ) {
    super(message);
  }
}
export const id = z.string().min(1).max(240);
export const quantity = z.int().min(1).max(100000);
const line = z.object({
  id: z.uuid(),
  productId: id,
  variantId: id.optional(),
  seller: id,
  quantity,
  selected: z.boolean(),
  price: z.int().nonnegative(),
  added: z.int().positive(),
});
const records = z
  .array(line)
  .max(200)
  .refine(
    (rows) =>
      new Set(rows.map(identity)).size === rows.length &&
      new Set(rows.map((x) => x.id)).size === rows.length,
  );
const dbSchema = z.record(
  z.string().regex(/^(guest|customer:.+)$/),
  z.object({
    id: z.uuid(),
    version: z.int().nonnegative(),
    items: records,
    saved: records,
    pin: z.string().regex(/^([1-9][0-9]{5})?$/),
  }),
);
type RecordSet = z.infer<typeof dbSchema>[string];
const empty: RecordSet = {
  id: '00000000-0000-4000-8000-000000000000',
  version: 0,
  items: [],
  saved: [],
  pin: '',
};
function customer(token: string | null) {
  if (token === null) return undefined;
  try {
    return current(token).id;
  } catch {
    throw new CartError('Sign in again to access your cart.', 401);
  }
}
const read = () => dbSchema.parse(JSON.parse(localStorage.getItem(key) ?? '{}'));
export async function cartCatalog(token: string | null, mobile: boolean) {
  const stock = new Set<string>();
  const rows = new Map((await catalogRows(undefined, stock)).map((x) => [x.record.id, x]));
  const stores = new Map(listStores({ status: 'active' }).map((x) => [x.sellerId, x]));
  const settings = orderSettings(),
    now = Date.now(),
    changes = new Set<number>();
  function inspect(ref: Ref) {
    const row = rows.get(ref.productId);
    if (!row)
      return {
        issue: stock.has(ref.productId) ? 'Out of stock' : 'Product unavailable',
        limit: 0,
        options: [],
      } as const;
    const { record: p, product, items, effective, valid } = row;
    const { campaign, changes: dates } = productOffer(product, token !== null, mobile, now);
    dates.forEach((x) => changes.add(x));
    const seller = p.sellerId ?? 'platform';
    const skus = p.skus.filter(
      (s) =>
        s.active &&
        valid.has(s.id) &&
        Number.isSafeInteger(s.sellingMinor) &&
        s.sellingMinor >= 0 &&
        s.sellingMinor <= Number.MAX_SAFE_INTEGER / 20000000,
    );
    const options = skus.map((s) => {
      const sites = items.find((i) => i.skuId === s.id)?.sites ?? [];
      const limit = availability(sites, settings.multipleLocations, settings.maximumQuantity).limit;
      const label = p.variantAttributeIds
        .map((a) => {
          const entry = effective.find((e) => e.attribute.id === a);
          return entry?.values.find((v) => v.id === s.combination[a])?.label ?? '';
        })
        .join(' / ');
      return {
        id: s.id,
        label,
        limit,
        price: (limit ? campaign?.prices[p.slug] : undefined) ?? s.sellingMinor,
      };
    });
    const index =
      p.type === 'variable'
        ? options.findIndex((x) => x.id === ref.variantId)
        : ref.variantId === undefined
          ? 0
          : -1;
    const opt = options[index],
      sku = skus[index];
    if (!opt || !sku)
      return {
        issue: 'Choose an available variant.',
        limit: 0,
        options: p.type === 'variable' ? options : [],
      };
    const mrp =
      Number.isSafeInteger(sku.mrpMinor) && sku.mrpMinor <= Number.MAX_SAFE_INTEGER / 20000000
        ? Math.max(sku.mrpMinor, sku.sellingMinor)
        : sku.sellingMinor;
    return {
      seller,
      skuId: sku.id,
      unit: opt.price,
      mrp,
      limit: opt.limit,
      label: opt.label,
      options: p.type === 'variable' ? options : [],
      taxInclusive: p.taxInclusive,
      physical: p.physical,
      logo: stores.get(p.sellerId ?? '')?.logo,
      product: {
        ...product,
        image: sku.image || p.media[0]?.src || '',
        available: opt.limit > 0,
        min: opt.price,
        max: opt.price,
        mrp: mrp > opt.price ? mrp : null,
      },
    };
  }
  function expand(line: Line): Item {
    const data = inspect(line);
    if ('seller' in data && data.seller !== line.seller)
      return { ...line, limit: 0, options: [], issue: 'Seller offer unavailable' };
    const issue =
      data.issue ??
      (line.quantity > data.limit
        ? data.limit
          ? 'Only ' + data.limit + ' available'
          : 'Out of stock'
        : undefined);
    return { ...line, ...data, seller: line.seller, issue, options: [...data.options] };
  }
  function confirm(ref: Ref, n: number, seller?: string) {
    const data = inspect(ref);
    if (!('seller' in data) || !data.seller || data.unit === undefined)
      throw new CartError(data.issue || 'Product unavailable.');
    if (seller && seller !== data.seller) throw new CartError('Seller offer has changed.');
    if (!Number.isSafeInteger(n) || n < 1 || n > data.limit)
      throw new CartError(
        data.limit
          ? 'Maximum available quantity is ' + data.limit + '.'
          : 'This option is out of stock.',
      );
    return data;
  }
  return {
    confirm,
    expand,
    settings,
    refresh: () => (changes.size ? Math.min(...changes) : undefined),
  };
}
export async function cart(
  token: string | null,
  mobile: boolean,
  command?: Command,
  prepare?: Ref & { quantity: number },
  mode?: 'checkout' | 'count' | 'saved',
  existingCatalog?: Awaited<ReturnType<typeof cartCatalog>>,
) {
  const first = customer(token);
  const owner = first ? 'customer:' + first : 'guest';
  if (!command && !prepare) {
    const db = read(),
      r = db[owner] ?? empty;
    const mergePending =
      !!first && !!((db.guest?.items.length ?? 0) + (db.guest?.saved.length ?? 0));
    if (mode === 'count') return { count: r.items.reduce((n, x) => n + x.quantity, 0) };
    if (!mode && !r.items.length && !r.saved.length)
      return { ...r, mergePending, rate: orderSettings().taxBasisPoints };
  }
  const live = existingCatalog ?? (await cartCatalog(token, mobile));
  const run = (): Cart | CheckoutContext | Item[] => {
    customer(token);
    const db = read(),
      r = db[owner] ?? { ...empty, id: crypto.randomUUID(), items: [], saved: [] };
    function find(rows: Line[], itemId: string) {
      const x = rows.find((row) => row.id === itemId);
      if (!x) throw new CartError('Cart item not found.', 404);
      return x;
    }
    function add(ref: Ref, n: number, prior?: Line) {
      const offer = live.confirm(ref, n, prior?.seller);
      const entry = {
        productId: ref.productId,
        variantId: ref.variantId,
        id: prior?.id ?? crypto.randomUUID(),
        seller: offer.seller,
        quantity: n,
        selected: prior?.selected ?? true,
        price: offer.unit,
        added: prior?.added ?? Date.now(),
      };
      const existing = r.items.find((x) => identity(x) === identity(entry));
      if (existing) {
        live.confirm(ref, n + existing.quantity, entry.seller);
        existing.quantity += n;
      } else r.items.push(entry);
    }
    if (command)
      switch (command.type) {
        case 'add':
          add(command, command.quantity);
          break;
        case 'edit': {
          const x = find(r.items, command.id),
            n = command.quantity ?? x.quantity;
          if (command.variantId !== undefined && command.variantId !== x.variantId) {
            r.items = r.items.filter((i) => i !== x);
            add({ productId: x.productId, variantId: command.variantId }, n, x);
          } else {
            live.confirm(x, n, x.seller);
            x.quantity = n;
          }
          break;
        }
        case 'select':
          for (const id of new Set(command.ids)) {
            const x = find(r.items, id);
            if (command.selected && live.expand(x).issue)
              throw new CartError('Only available items can be selected.');
            x.selected = command.selected;
          }
          break;
        case 'remove':
          command.ids.forEach((id) => find(r.items, id));
          r.items = r.items.filter((x) => !command.ids.includes(x.id));
          break;
        case 'clear':
          r.items = [];
          break;
        case 'save': {
          const x = find(r.items, command.id),
            saved = r.saved.find((i) => identity(i) === identity(x));
          if (saved) saved.quantity += x.quantity;
          else r.saved.push({ ...x, selected: false });
          r.items = r.items.filter((i) => i !== x);
          break;
        }
        case 'restore': {
          const x = find(r.saved, command.id);
          add(x, x.quantity, { ...x, selected: true });
          r.saved = r.saved.filter((i) => i !== x);
          break;
        }
        case 'discard':
          find(r.saved, command.id);
          r.saved = r.saved.filter((x) => x.id !== command.id);
          break;
        case 'merge': {
          if (!first) throw new CartError('Sign in to merge cart items.', 401);
          for (const x of db.guest?.items ?? []) {
            try {
              add(x, x.quantity, x);
            } catch (e) {
              if (e instanceof CartError)
                throw new CartError(
                  'Guest cart kept. ' + e.message + ' Adjust the guest cart and retry.',
                );
              throw e;
            }
          }
          for (const x of db.guest?.saved ?? []) {
            const saved = r.saved.find((i) => identity(i) === identity(x));
            if (saved) saved.quantity += x.quantity;
            else r.saved.push(x);
          }
          delete db.guest;
          break;
        }
        case 'estimate':
          r.pin = command.pin;
          break;
        case 'coupon':
          throw new CartError('No published coupon is available for ' + command.code + '.', 422);
        case 'validate':
          break;
      }
    const items = r.items.map(live.expand),
      saved = r.saved.map(live.expand);
    const view: Cart = {
      ...r,
      items,
      saved,
      rate: live.settings.taxBasisPoints,
      refreshAt: live.refresh(),
      mergePending: !!first && !!((db.guest?.items.length ?? 0) + (db.guest?.saved.length ?? 0)),
    };
    if (mode === 'saved') return saved;
    if (mode === 'checkout') {
      if (prepare) {
        const x = live.confirm(prepare, prepare.quantity);
        view.items = [
          live.expand({
            ...prepare,
            id: crypto.randomUUID(),
            seller: x.seller,
            selected: true,
            price: x.unit,
            added: Date.now(),
          }),
        ];
      }
      const selected = view.items.filter((i) => i.selected);
      if (!selected.length || selected.some((i) => i.issue))
        throw new CartError(
          'Select available items and resolve quantity warnings before preparing checkout.',
        );
      const summary = pricing(view);
      if (summary.payable < live.settings.minimumMinor)
        throw new CartError('The selected total is below the minimum order value.');
      return {
        cartId: view.id,
        version: view.version,
        customer: first,
        groups: groups(selected),
        summary,
        pin: view.pin,
        provisional: true,
      };
    }
    if (command && command.type !== 'validate') {
      if (
        r.items.length > 200 ||
        r.saved.length > 200 ||
        [...r.items, ...r.saved].some((i) => i.quantity > 100000)
      )
        throw new CartError('Cart storage limit reached.');
      r.version++;
      view.version = r.version;
      db[owner] = r;
      localStorage.setItem(key, JSON.stringify(dbSchema.parse(db)));
    }
    return view;
  };
  return command && navigator.locks ? navigator.locks.request(key, async () => run()) : run();
}

export function removePurchased(
  customer: string | undefined,
  lines: Pick<Line, 'id' | 'productId' | 'variantId' | 'seller' | 'quantity'>[],
) {
  const data = read(),
    owner = customer ? 'customer:' + customer : 'guest',
    record = data[owner];
  if (!record) return;
  let changed = false;
  record.items = record.items.flatMap((line) => {
    const purchased = lines.find(
      (x) => x.id === line.id && identity({ ...line, ...x }) === identity(line),
    );
    if (!purchased) return [line];
    changed = true;
    return line.quantity > purchased.quantity
      ? [{ ...line, quantity: line.quantity - purchased.quantity }]
      : [];
  });
  if (changed) {
    record.version++;
    localStorage.setItem(key, JSON.stringify(dbSchema.parse(data)));
  }
}
