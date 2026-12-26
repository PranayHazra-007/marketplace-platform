import { productSpriteIndex } from '@/modules/admin/products/utils/products';
import { progress, sum } from '@/modules/admin/orders/shared/domain';
import {
  contentSchemas,
  devices as allDevices,
  type Article,
  type Banner,
  type Block,
  type CategoryCollection,
  type Contents,
  type Destination,
  type Device,
  type Effective,
  type Entry,
  type Footer,
  type Issue,
  type Kind,
  type Menu,
  type Page,
  type ProductCollection,
  type PromoSection,
  type Section,
  type SimpleBlock,
  type Slider,
  type Store,
  type Validation,
} from '@/modules/admin/cms/shared/types/domain';
import type {
  RArticle,
  RBanner,
  RBlock,
  RCategory,
  RCategoryCollection,
  RFooter,
  RHomepage,
  RLink,
  RMenu,
  RMenuItem,
  RPage,
  RProduct,
  RProductCollection,
  RPromo,
  RSection,
  RSimple,
  RSlider,
} from '@/modules/admin/cms/shared/types/storefront';
import { sanitizeRich, readingMinutes, plain } from '@/modules/admin/cms/shared/utils/rich';
import { storefrontHref } from '@/modules/admin/cms/shared/utils/destination';
import { safeExternal, safeInternal, authors } from '@/modules/admin/cms/shared/types/domain';
import { within } from '@/modules/admin/cms/shared/utils/time';
import { evaluate } from '@/modules/admin/promotions/shared/engine/evaluate';
import {
  campaignStatus,
  campaignSpent,
  effectiveStatus,
  noUsage,
} from '@/modules/admin/promotions/shared/engine/usage';
import { sellerOptions, listStores } from '@/modules/admin/sellers/shared/services/repository';
import { readBrandSnapshot } from './brand-storage';
import { seedBrandRecords } from './brands';
import { deriveCategories, readCategories } from './categories';
import { catalog } from './order-catalog';
import { readOrders } from './order-store';
import { allProducts } from './products';
import { rulesOf } from './promotion-cart';
import { storedPromotions } from './promotion-store';
import { productReviewSummary } from './reviews-query';
import { readCms } from './cms-store';

export type Mode = 'draft' | 'published';
type Cat = {
  id: string;
  name: string;
  slug: string;
  image: string;
  parentId: string;
  visible: boolean;
  path: string;
};

const dayMs = 86_400_000;
export const snapshotOf = (s: Store, e: Entry) =>
  e.publishedVersion === null
    ? null
    : (s.versions.find((v) => v.entryId === e.id && v.number === e.publishedVersion)?.snapshot ??
      null);
const windowOf = (kind: Kind, c: unknown): [string, string] => {
  const w = c as { from?: string; to?: string };
  return ['banner', 'category-collection', 'product-collection', 'promo-section'].includes(kind)
    ? [w.from ?? '', w.to ?? '']
    : ['', ''];
};
/** What applies at `at`, from the content alone. */
export function effectiveOf(s: Store, e: Entry, at: string): Effective {
  const snap = snapshotOf(s, e);
  if (e.status === 'Archived' || e.status === 'Unpublished') return 'Not published';
  if (!snap) return 'Not published';
  const [from, to] = windowOf(e.kind, snap);
  if (from && at < from) return 'Not started';
  if (to && at >= to) return 'Expired';
  return 'Visible';
}

export function context(mode: Mode, at: string, device?: Device, store?: Store) {
  const s = store ?? readCms();
  const memo = new Map<string, unknown>();
  const once = <T>(key: string, make: () => T) => {
    if (!memo.has(key)) memo.set(key, make());
    return memo.get(key) as T;
  };
  const entries = new Map(s.entries.map((e) => [e.id, e]));
  const ctx = {
    s,
    mode,
    at,
    device,
    entries,
    /** The content of a record in this mode, or null when it is not live. Dates are applied. */
    content<K extends Kind>(kind: K, id: string): Contents[K] | null {
      const e = entries.get(id);
      if (!e || e.kind !== kind || e.status === 'Archived') return null;
      const c = (mode === 'draft' ? e.draft : snapshotOf(s, e)) as Contents[K] | null;
      if (!c) return null;
      const [from, to] = windowOf(kind, c);
      return within(at, from, to) ? c : null;
    },
    media: (ref: string) =>
      ref.startsWith('med-') ? (s.media.find((m) => m.id === ref)?.ref ?? '') : ref,
    mediaAsset: (ref: string) => s.media.find((m) => m.id === ref),
    categories: () =>
      once('categories', () => {
        const all = deriveCategories(readCategories());
        return new Map<string, Cat>(
          all.map((c) => [
            c.id,
            {
              id: c.id,
              name: c.name,
              slug: c.slug,
              image: c.image ?? '',
              parentId: c.parentId ?? '',
              visible: c.active && c.storefrontVisible,
              path: c.path.map((p) => p.name).join(' / '),
            },
          ]),
        ).set('', {
          id: '',
          name: '',
          slug: '',
          image: '',
          parentId: '',
          visible: false,
          path: '',
        });
      }),
    descendants(ids: string[]) {
      const cats = ctx.categories();
      const out = new Set<string>();
      const walk = (id: string) => {
        out.add(id);
        for (const c of cats.values()) if (c.parentId === id && !out.has(c.id)) walk(c.id);
      };
      ids.forEach(walk);
      return out;
    },
    brands: () =>
      once(
        'brands',
        () => new Map((readBrandSnapshot() ?? seedBrandRecords()).map((b) => [b.id, b])),
      ),
    sellers: () => once('sellers', () => new Map(sellerOptions().map((x) => [x.id, x]))),
    stores: () => once('stores', () => new Map(listStores({}).map((x) => [x.sellerId, x]))),
    choices: () => once('choices', () => catalog()),
    rules: () => once('rules', () => rulesOf(storedPromotions())),
    raw: () => once('raw', () => allProducts()),
  };
  return ctx;
}
export type Ctx = ReturnType<typeof context>;

// Products

type Row = RProduct & {
  categoryId: string;
  brandId: string;
  sellerId: string;
  featured: boolean;
  createdAt: string;
  skuIds: string[];
};
/**
 * The price a customer pays now comes from the promotion engine, never from CMS. It runs for the
 * rows that are shown or filtered by price, not for the whole catalogue.
 */
function price(ctx: Ctx, rows: Row[]) {
  const choices = ctx.choices();
  const rules = ctx.rules();
  const cats = ctx.categories();
  const chain = (id: string) => {
    const out: string[] = [];
    for (let x = cats.get(id); x && x.id && out.length < 10; x = cats.get(x.parentId))
      out.push(x.id);
    return out;
  };
  for (const row of rows) {
    const done = row as Row & { priced?: boolean };
    if (done.priced) continue;
    done.priced = true;
    const choice = choices.find((c) => c.productId === row.id && c.price === row.price);
    if (!choice) continue;
    try {
      const result = evaluate(
        {
          customer: {
            id: 'storefront',
            groupIds: [],
            segmentIds: [],
            tierId: '',
            firstOrder: null,
            newCustomer: false,
            restricted: '',
          },
          lines: [
            {
              key: '0',
              skuId: choice.skuId,
              sku: choice.sku,
              name: choice.name,
              variant: choice.variant,
              image: choice.image,
              index: choice.index,
              productId: choice.productId,
              categoryIds: chain(choice.categoryId),
              brandId: row.brandId,
              sellerId: choice.sellerId,
              store: choice.store,
              price: choice.price,
              quantity: 1,
              available: row.stock,
            },
          ],
          coupons: [],
          automatic: true,
          method: 'UPI',
          zoneId: '',
          unserviceable: '',
          service: 'Standard',
          shipping: 0,
          at: ctx.at,
        },
        rules,
      );
      const line = result.lines[0];
      if (line && line.discount > 0) {
        row.promoPrice = line.gross - line.discount;
        row.promoLabel = line.offers[0]?.name ?? 'Offer';
      }
    } catch {
      /* A product that cannot be priced shows its regular price. */
    }
  }
  return rows;
}
function productRows(ctx: Ctx): Row[] {
  const cached = (ctx as unknown as { _rows?: Row[] })._rows;
  if (cached) return cached;
  const choices = ctx.choices();
  const cats = ctx.categories();
  const rows: Row[] = [];
  for (const p of ctx.raw()) {
    const own = choices.filter((c) => c.productId === p.id);
    const category = cats.get(p.categoryId);
    const brand = p.brandId ? ctx.brands().get(p.brandId) : undefined;
    if (!own.length || !category?.visible || (p.brandId && !brand?.active)) continue;
    const cheapest = own.reduce((a, b) => (b.price < a.price ? b : a));
    const sku = p.skus.find((k) => k.id === cheapest.skuId);
    const media = [...p.media].sort((a, b) => a.order - b.order)[0];
    const summary = (() => {
      try {
        const x = productReviewSummary(p.id).summary;
        return x.count ? { average: x.average, count: x.count } : null;
      } catch {
        return null;
      }
    })();
    rows.push({
      id: p.id,
      name: p.name,
      slug: p.seoSlug || p.slug,
      href: storefrontHref('Product', p.seoSlug || p.slug),
      image: cheapest.image || media?.src || '',
      index: productSpriteIndex(p),
      price: cheapest.price,
      mrp: Math.max(sku?.mrpMinor ?? 0, cheapest.price),
      promoPrice: null,
      promoLabel: '',
      rating: summary?.average ?? null,
      ratingCount: summary?.count ?? 0,
      stock: sum(own, (c) => sum(c.sites, (x) => x.available)),
      brand: p.brandName,
      store: p.sellerStore || 'Platform store',
      categoryId: p.categoryId,
      brandId: p.brandId ?? '',
      sellerId: p.sellerId ?? '',
      featured: p.featured,
      createdAt: p.publishedAt ?? p.createdAt,
      skuIds: own.map((c) => c.skuId),
    });
  }
  (ctx as unknown as { _rows?: Row[] })._rows = rows;
  return rows;
}
/** Only the fields of a storefront product. Internal keys never leave this module. */
const publicProduct = (r: Row): RProduct => ({
  id: r.id,
  name: r.name,
  slug: r.slug,
  href: r.href,
  image: r.image,
  index: r.index,
  price: r.price,
  mrp: r.mrp,
  promoPrice: r.promoPrice,
  promoLabel: r.promoLabel,
  rating: r.rating,
  ratingCount: r.ratingCount,
  stock: r.stock,
  brand: r.brand,
  store: r.store,
});
const unitsSold = (ctx: Ctx, since?: string) => {
  const units = new Map<string, number>();
  for (const o of readOrders().orders) {
    if (since && o.created < since) continue;
    if (o.created > ctx.at) continue;
    for (const i of o.items)
      units.set(i.productId, (units.get(i.productId) ?? 0) + i.quantity - progress(o, i).cancelled);
  }
  return units;
};
function flashSkus(ctx: Ctx) {
  const set = new Set<string>();
  const { promotions, campaigns, usage } = ctx.rules();
  for (const p of promotions) {
    if (p.benefit.type !== 'Flash Sale') continue;
    const c = campaigns.find((x) => x.id === p.campaignId);
    const parent = c && { status: campaignStatus(c, campaignSpent(c, promotions, usage), ctx.at) };
    if (effectiveStatus(p, usage.get(p.id) ?? noUsage(), ctx.at, parent) !== 'Active') continue;
    for (const i of p.benefit.items) set.add(i.skuId);
  }
  return set;
}
export { productRows };
export function productsOf(ctx: Ctx, c: ProductCollection): Row[] {
  let rows = productRows(ctx);
  const byId = new Map(rows.map((r) => [r.id, r]));
  switch (c.type) {
    case 'Manually Selected Products':
      rows = c.productIds.flatMap((id) => byId.get(id) ?? []);
      break;
    case 'Featured Products':
      rows = rows.filter((r) => r.featured);
      break;
    case 'Best Sellers':
    case 'Trending Products': {
      // Documented criterion: units on non-cancelled mock orders. Trending looks at the last 14 days.
      const units = unitsSold(
        ctx,
        c.type === 'Trending Products'
          ? new Date(Date.parse(ctx.at) - 14 * dayMs).toISOString()
          : undefined,
      );
      rows = rows
        .filter((r) => (units.get(r.id) ?? 0) > 0)
        .sort((a, b) => (units.get(b.id) ?? 0) - (units.get(a.id) ?? 0));
      break;
    }
    case 'New Arrivals':
      rows = rows.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      break;
    case 'Top-rated Products':
      rows = rows
        .filter((r) => r.rating !== null)
        .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || b.ratingCount - a.ratingCount);
      break;
    case 'Discounted Products':
      rows = price(ctx, rows).filter((r) => r.promoPrice !== null || r.mrp > r.price);
      break;
    case 'Flash Sale Products': {
      const flash = flashSkus(ctx);
      rows = rows.filter((r) => r.skuIds.some((id) => flash.has(id)));
      break;
    }
    default:
  }
  if (c.categoryIds.length) {
    const wanted = ctx.descendants(c.categoryIds);
    rows = rows.filter((r) => wanted.has(r.categoryId));
  }
  if (c.brandIds.length) rows = rows.filter((r) => c.brandIds.includes(r.brandId));
  if (c.sellerIds.length) rows = rows.filter((r) => c.sellerIds.includes(r.sellerId));
  const needsPrice =
    c.minPrice || c.maxPrice || c.promotion === 'Discounted only' || c.sort.startsWith('Price');
  if (needsPrice) price(ctx, rows);
  const cost = (r: Row) => r.promoPrice ?? r.price;
  if (c.minPrice) rows = rows.filter((r) => cost(r) >= c.minPrice);
  if (c.maxPrice) rows = rows.filter((r) => cost(r) <= c.maxPrice);
  if (c.minRating) rows = rows.filter((r) => (r.rating ?? 0) >= c.minRating);
  if (c.stock === 'In stock only') rows = rows.filter((r) => r.stock > 0);
  if (c.promotion === 'Discounted only') rows = rows.filter((r) => r.promoPrice !== null);
  if (c.sort === 'Newest')
    rows = rows.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  if (c.sort === 'Price: low to high') rows = rows.slice().sort((a, b) => cost(a) - cost(b));
  if (c.sort === 'Price: high to low') rows = rows.slice().sort((a, b) => cost(b) - cost(a));
  if (c.sort === 'Name') rows = rows.slice().sort((a, b) => a.name.localeCompare(b.name));
  return price(ctx, rows.slice(0, c.max));
}

// Destinations

type Found = { exists: boolean; key: string; label: string; reason: string };
function locate(ctx: Ctx, d: Destination): Found {
  const gone = (label: string): Found => ({
    exists: false,
    key: '',
    label,
    reason: label + ' no longer exists',
  });
  const ok = (key: string, label: string, reason = ''): Found => ({
    exists: true,
    key,
    label,
    reason,
  });
  const entryOf = (kind: Kind, noun: string, key: (e: Entry) => string): Found => {
    const e = ctx.entries.get(d.ref);
    if (!e || e.kind !== kind || e.status === 'Archived')
      return e ? ok(key(e), e.title, noun + ' is archived') : gone(noun);
    const live = ctx.mode === 'draft' ? true : snapshotOf(ctx.s, e) !== null;
    return ok(key(e), e.title, live ? '' : noun + ' is not published');
  };
  switch (d.type) {
    case 'Product': {
      const p = ctx.raw().find((x) => x.id === d.ref);
      if (!p) return gone('The product');
      const live = productRows(ctx).some((r) => r.id === p.id);
      return ok(
        p.seoSlug || p.slug,
        p.name,
        live ? '' : 'The product is not available in the storefront',
      );
    }
    case 'Product Category': {
      const c = ctx.categories().get(d.ref);
      return !c || !d.ref
        ? gone('The category')
        : ok(c.slug, c.name, c.visible ? '' : 'The category is not visible');
    }
    case 'Brand': {
      const b = ctx.brands().get(d.ref);
      return !b ? gone('The brand') : ok(b.slug, b.name, b.active ? '' : 'The brand is inactive');
    }
    case 'Seller Store': {
      const store = ctx.stores().get(d.ref);
      const seller = ctx.sellers().get(d.ref);
      return !store || !seller
        ? gone('The store')
        : ok(
            store.slug,
            store.name,
            seller.active && store.status === 'active' ? '' : 'The store is not active',
          );
    }
    case 'Promotional Campaign': {
      const c = storedPromotions().campaigns.find((x) => x.id === d.ref);
      return !c
        ? gone('The campaign')
        : ok(
            c.code.toLowerCase(),
            c.name,
            c.status === 'Archived' ? 'The campaign is archived' : '',
          );
    }
    case 'Product Collection':
      return entryOf('product-collection', 'The collection', (e) => e.id);
    case 'CMS Page':
      return entryOf('page', 'The page', (e) => e.key);
    case 'Blog Article':
      return entryOf('article', 'The article', (e) => e.key);
    case 'Internal Route':
      return safeInternal(d.ref) ? ok(d.ref, d.ref) : gone('The route');
    case 'External URL': {
      if (!safeExternal(d.ref)) return gone('The address');
      const { approvedDomains } = ctx.s.settings;
      const host = new URL(d.ref).hostname;
      return approvedDomains.length &&
        !approvedDomains.some((x) => host === x || host.endsWith('.' + x))
        ? ok(d.ref, host, 'The domain is not approved')
        : ok(d.ref, host);
    }
    default:
      return ok('', '');
  }
}
export function linkOf(ctx: Ctx, d: Destination, label = ''): RLink | null {
  if (d.type === 'None') return null;
  const f = locate(ctx, d);
  const external = d.type === 'External URL';
  return {
    href: f.exists && !f.reason ? storefrontHref(d.type, f.key) : '',
    label: label || f.label,
    available: f.exists && !f.reason,
    reason: f.reason,
    external,
    newTab: external,
  };
}

// Resolution of single records

const dev = (list: Device[], at: Device | undefined) => !at || list.includes(at);
export function bannerOf(ctx: Ctx, id: string): RBanner | null {
  const b = ctx.content('banner', id);
  if (!b || !dev(b.devices, ctx.device)) return null;
  const e = ctx.entries.get(id)!;
  const src = (r: string) => ctx.media(r);
  return {
    id,
    name: b.name,
    code: e.key,
    images: {
      desktop: src(b.desktopImage),
      tablet: src(b.tabletImage || b.desktopImage),
      mobile: src(b.mobileImage || b.tabletImage || b.desktopImage),
    },
    alt: b.alt || ctx.mediaAsset(b.desktopImage)?.alt || '',
    focal: b.focal,
    heading: b.heading,
    subtitle: b.subtitle,
    description: b.description,
    ctaLabel: b.ctaLabel,
    cta: linkOf(ctx, b.cta, b.ctaLabel),
    textPosition: b.textPosition,
    textAlign: b.textAlign,
    background: b.background,
    textColor: b.textColor,
    overlayColor: b.overlayColor,
    overlayOpacity: b.overlayOpacity,
    fit: b.fit,
    aspect: b.aspect,
    devices: b.devices,
  };
}
export function sliderOf(ctx: Ctx, id: string): RSlider | null {
  const x = ctx.content('slider', id);
  if (!x) return null;
  const slides = x.items
    .filter((i) => i.enabled && within(ctx.at, i.from, i.to) && dev(i.devices, ctx.device))
    .sort((a, b) => a.order - b.order)
    .flatMap((i) => bannerOf(ctx, i.bannerId) ?? []);
  return {
    id,
    name: x.name,
    autoplay: x.autoplay,
    interval: x.interval,
    transition: x.transition,
    arrows: x.arrows,
    dots: x.dots,
    pauseOnHover: x.pauseOnHover,
    height: x.height,
    slides,
  };
}
const categoryOf = (ctx: Ctx, id: string): RCategory | null => {
  const c = ctx.categories().get(id);
  return c && id && c.visible
    ? {
        id,
        name: c.name,
        slug: c.slug,
        image: c.image,
        href: storefrontHref('Product Category', c.slug),
      }
    : null;
};
export function categoryCollectionOf(ctx: Ctx, id: string): RCategoryCollection | null {
  const c = ctx.content('category-collection', id);
  if (!c) return null;
  return {
    id,
    title: c.title,
    layout: c.layout,
    columns: c.columns,
    imageStyle: c.imageStyle,
    categories: c.categoryIds.flatMap((x) => categoryOf(ctx, x) ?? []),
  };
}
export function productCollectionOf(ctx: Ctx, id: string): RProductCollection | null {
  const c = ctx.content('product-collection', id);
  if (!c) return null;
  return {
    id,
    title: c.title,
    description: c.description,
    layout: c.layout,
    columns: c.columns,
    products: productsOf(ctx, c).map(publicProduct),
  };
}
export function promoOf(ctx: Ctx, id: string): RPromo | null {
  const p = ctx.content('promo-section', id);
  if (!p) return null;
  const { promotions, campaigns, usage } = ctx.rules();
  const offers = p.promotionIds.flatMap((pid) => {
    const x = promotions.find((y) => y.id === pid);
    if (!x) return [];
    const c = campaigns.find((y) => y.id === x.campaignId);
    const status = effectiveStatus(
      x,
      usage.get(x.id) ?? noUsage(),
      ctx.at,
      c && { status: campaignStatus(c, campaignSpent(c, promotions, usage), ctx.at) },
    );
    const u = usage.get(x.id) ?? noUsage();
    const remaining =
      x.benefit.type === 'Flash Sale'
        ? Math.max(
            0,
            x.benefit.items.reduce((n, i) => n + i.quota - (u.skuUnits[i.skuId] ?? 0), 0),
          )
        : x.totalLimit
          ? Math.max(0, x.totalLimit - u.count)
          : null;
    return [
      { id: x.id, name: x.name, code: x.code, type: x.benefit.type, status, ends: x.to, remaining },
    ];
  });
  const live = offers.filter((o) => o.status === 'Active');
  // CMS dates only hide content. An offer that the engine rejects is never shown as available.
  const available = !p.promotionIds.length || live.length > 0;
  if (!available && p.policy === 'Hide when unavailable') return null;
  const first = live[0] ?? offers[0];
  const campaign = campaigns.find((c) => c.id === p.campaignId);
  return {
    id,
    kind: p.kind,
    title: p.title,
    text: p.text,
    layout: p.layout,
    available,
    reason: available
      ? ''
      : offers.length
        ? 'This offer is ' + (first?.status ?? 'not available').toLowerCase() + '.'
        : 'No offer is linked.',
    countdownFrom: '',
    countdownTo: p.countdown ? (first?.ends ?? campaign?.to ?? '') : '',
    ctaLabel: p.ctaLabel,
    cta: linkOf(ctx, p.cta, p.ctaLabel),
    banners: p.bannerIds.flatMap((b) => bannerOf(ctx, b) ?? []),
    offers: available ? live : offers,
    products: p.productCollectionId ? productCollectionOf(ctx, p.productCollectionId) : null,
  };
}
const menuTree = (ctx: Ctx, m: Menu): RMenuItem[] => {
  const build = (parent: string): RMenuItem[] =>
    m.items
      .filter((i) => i.parentId === parent && i.visible && dev(i.devices, ctx.device))
      .sort((a, b) => a.order - b.order)
      .map((i) => ({
        id: i.id,
        label: i.label,
        link: linkOf(ctx, i.destination, i.label) ?? {
          href: '',
          label: i.label,
          available: true,
          reason: '',
          external: false,
        },
        badge: i.badge,
        icon: ctx.media(i.icon),
        devices: i.devices,
        categories: i.categoryIds.flatMap((c) => categoryOf(ctx, c) ?? []),
        children: build(i.id),
      }));
  return build('');
};
export function menuOf(ctx: Ctx, id: string): RMenu | null {
  const m = ctx.content('menu', id);
  return m
    ? {
        id,
        name: m.name,
        location: m.location,
        megaColumns: m.megaColumns,
        items: menuTree(ctx, m),
      }
    : null;
}
export function footerOf(ctx: Ctx): RFooter | null {
  const f = ctx.content('footer', 'footer');
  if (!f) return null;
  return {
    logo: ctx.media(f.logo),
    description: f.description,
    contact: f.contact,
    layout: f.layout,
    mobileAccordion: f.mobileAccordion,
    columns: f.columns
      .filter((c) => c.enabled)
      .map((c) => {
        const fromMenu = c.menuId
          ? (menuOf(ctx, c.menuId)?.items ?? []).map((i) => ({
              id: i.id,
              label: i.label,
              link: i.link,
            }))
          : [];
        const own = c.links.map((l) => ({
          id: l.id,
          label: l.label,
          link: linkOf(ctx, l.destination, l.label) ?? {
            href: '',
            label: l.label,
            available: true,
            reason: '',
            external: false,
          },
        }));
        return { id: c.id, title: c.title, links: [...fromMenu, ...own] };
      }),
    social: f.social.filter((x) => safeExternal(x.url)),
    newsletter: f.newsletter,
    paymentMethods: f.showPayments ? f.paymentMethods : [],
    shippingInfo: f.shippingInfo,
    copyright: f.copyright,
  };
}
function blockOf(ctx: Ctx, b: SimpleBlock): RSimple {
  const out: RSimple = { ...b };
  switch (b.type) {
    case 'rich':
      return { ...b, html: sanitizeRich(b.html) };
    case 'image':
      out.src = ctx.media(b.mediaId);
      return out;
    case 'gallery':
      out.srcs = b.mediaIds.map((m) => ctx.media(m));
      return out;
    case 'video': {
      const m = ctx.mediaAsset(b.mediaId);
      out.src = m?.ref ?? '';
      out.mime = m?.mime ?? '';
      return out;
    }
    case 'button':
    case 'link':
      out.link = linkOf(ctx, b.destination, b.label);
      return out;
    case 'faq':
      return { ...b, items: b.items.filter((i) => i.enabled) };
    case 'banner':
      out.banner = bannerOf(ctx, b.bannerId);
      return out;
    case 'products':
      out.products = productCollectionOf(ctx, b.collectionId);
      return out;
    case 'categories':
      out.categories = categoryCollectionOf(ctx, b.collectionId);
      return out;
    default:
      return out;
  }
}
const blocksOf = (ctx: Ctx, blocks: Block[]): RBlock[] =>
  blocks.map((b) =>
    b.type === 'columns'
      ? {
          ...b,
          left: b.left.map((x) => blockOf(ctx, x)),
          right: b.right.map((x) => blockOf(ctx, x)),
        }
      : blockOf(ctx, b),
  );
export function pageOf(ctx: Ctx, id: string): RPage | null {
  const p = ctx.content('page', id);
  const e = ctx.entries.get(id);
  return p && e
    ? {
        id,
        title: p.title,
        slug: p.slug,
        type: p.type,
        shortDescription: p.shortDescription,
        blocks: blocksOf(ctx, p.blocks),
        featuredImage: ctx.media(p.featuredImage),
        template: p.template,
        demoContent: p.demoContent,
        publishedAt: e.publishedAt,
      }
    : null;
}
export function articleOf(ctx: Ctx, id: string): RArticle | null {
  const a = ctx.content('article', id);
  const e = ctx.entries.get(id);
  if (!a || !e) return null;
  const rows = productRows(ctx);
  return {
    id,
    title: a.title,
    slug: a.slug,
    excerpt: a.excerpt,
    blocks: blocksOf(ctx, a.blocks),
    featuredImage: ctx.media(a.featuredImage),
    author: authors.find((x) => x.id === a.authorId)?.name ?? 'Editorial Team',
    category: ctx.s.blogCategories.find((c) => c.id === a.categoryId)?.name ?? '',
    tags: a.tags,
    readingMinutes: readingMinutes(a.blocks),
    publishedAt: e.publishedAt,
    demoContent: a.demoContent,
    relatedProducts: a.relatedProductIds
      .flatMap((p) => rows.find((r) => r.id === p) ?? [])
      .map(publicProduct),
    relatedArticles: a.relatedArticleIds.flatMap((x) => {
      const c = ctx.content('article', x);
      return c ? [{ id: x, title: c.title, slug: c.slug }] : [];
    }),
  };
}
export const liveArticles = (ctx: Ctx) =>
  ctx.s.entries
    .filter((e) => e.kind === 'article')
    .flatMap((e) => articleOf(ctx, e.id) ?? [])
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));

// Homepage

const sectionData = (ctx: Ctx, x: Section): unknown => {
  switch (x.type) {
    case 'hero-slider':
      return { slider: x.config.sliderId ? sliderOf(ctx, x.config.sliderId) : null };
    case 'full-width-banner':
      return { banners: [bannerOf(ctx, x.config.bannerId)].flatMap((b) => b ?? []) };
    case 'split-banner':
      return { banners: x.config.bannerIds.flatMap((b) => bannerOf(ctx, b) ?? []) };
    case 'category-grid':
    case 'category-carousel':
      return {
        collection: x.config.collectionId ? categoryCollectionOf(ctx, x.config.collectionId) : null,
      };
    case 'featured-products':
    case 'trending-products':
    case 'best-sellers':
    case 'new-arrivals':
    case 'recommendations':
      return {
        collection: x.config.collectionId ? productCollectionOf(ctx, x.config.collectionId) : null,
      };
    case 'flash-sale-products':
    case 'promotional-campaign':
      return { promo: x.config.promoSectionId ? promoOf(ctx, x.config.promoSectionId) : null };
    case 'brand-showcase':
      return {
        brands: x.config.brandIds
          .flatMap((id) => {
            const b = ctx.brands().get(id);
            return b?.active
              ? [{ id, name: b.name, logo: b.logo ?? '', href: storefrontHref('Brand', b.slug) }]
              : [];
          })
          .slice(0, x.config.max),
      };
    case 'featured-sellers':
      return {
        sellers: x.config.sellerIds.flatMap((id) => {
          const st = ctx.stores().get(id);
          const se = ctx.sellers().get(id);
          return st && se?.active && st.status === 'active'
            ? [
                {
                  id,
                  name: st.name,
                  logo: st.logo ?? '',
                  banner: st.banner ?? '',
                  href: storefrontHref('Seller Store', st.slug),
                },
              ]
            : [];
        }),
      };
    case 'image-text':
      return {
        src: ctx.media(x.config.image),
        alt: x.config.alt,
        body: x.config.body,
        side: x.config.imageSide,
      };
    case 'rich-text':
      return { html: sanitizeRich(x.config.html) };
    case 'benefits':
    case 'testimonials':
      return { items: x.config.items };
    case 'blog-highlights':
      return {
        articles: liveArticles(ctx)
          .filter(
            (a) =>
              !x.config.categoryId ||
              a.category === ctx.s.blogCategories.find((c) => c.id === x.config.categoryId)?.name,
          )
          .slice(0, x.config.count),
      };
    case 'newsletter':
      return { buttonLabel: x.config.buttonLabel };
    case 'spacer':
      return { height: x.config.height };
  }
};
/** In a published render, a section outside its dates or devices is dropped. In a preview it is marked. */
export function homepageOf(ctx: Ctx, preview = false): RHomepage {
  const e = ctx.entries.get('homepage');
  const h = (e ? (ctx.mode === 'draft' ? e.draft : snapshotOf(ctx.s, e)) : null) as
    Contents['homepage'] | null;
  const sections: RSection[] = [];
  for (const x of h?.sections ?? []) {
    const reason = !x.enabled
      ? 'Disabled'
      : !within(ctx.at, x.from, x.to)
        ? 'Outside its dates'
        : !dev(x.devices, ctx.device)
          ? 'Hidden on this device'
          : '';
    if (reason && !preview) continue;
    sections.push({
      id: x.id,
      type: x.type,
      name: x.name,
      title: x.title,
      subtitle: x.subtitle,
      description: x.description,
      spacing: x.spacing,
      container: x.container,
      background: x.background,
      align: x.align,
      columns: x.columns,
      devices: x.devices,
      ctaLabel: x.ctaLabel,
      cta: linkOf(ctx, x.cta, x.ctaLabel),
      data: sectionData(ctx, x),
      ...(reason ? { hidden: reason } : {}),
    });
  }
  return { mode: ctx.mode, at: ctx.at, sections, version: e?.publishedVersion ?? null };
}

// Validation

const err = (path: string, message: string): Issue => ({ severity: 'error', path, message });
const warn = (path: string, message: string): Issue => ({ severity: 'warning', path, message });
/** Parse errors first, then references. Nothing here changes a record. */
export function validate(ctx: Ctx, kind: Kind, data: unknown, entryId = ''): Validation {
  const issues: Issue[] = [];
  const parsed = contentSchemas[kind].safeParse(data);
  if (!parsed.success) {
    for (const i of parsed.error.issues) issues.push(err(i.path.join('.'), i.message));
    return summary(issues);
  }
  const s = ctx.s;
  const settings = s.settings;
  const image = (ref: string, path: string, needAlt = '', required = false) => {
    if (!ref) return required ? issues.push(err(path, 'An image is required')) : undefined;
    if (ref.startsWith('med-') && !s.media.some((m) => m.id === ref))
      issues.push(err(path, 'The media file no longer exists'));
    if (needAlt === 'missing')
      issues.push((settings.requireAlt ? err : warn)(path, 'Add alternative text for this image'));
  };
  const dest = (d: Destination, path: string) => {
    if (d.type === 'None') return;
    const f = locate(ctx, d);
    if (!f.exists) issues.push(err(path, f.reason));
    else if (f.reason) issues.push(warn(path, f.reason));
  };
  const reference = (refKind: Kind, id: string, path: string) => {
    if (!id) return;
    const e = ctx.entries.get(id);
    if (!e || e.kind !== refKind)
      return void issues.push(
        err(path, 'The referenced ' + refKind.replace('-', ' ') + ' no longer exists'),
      );
    if (e.status === 'Archived') issues.push(warn(path, e.title + ' is archived'));
    else if (e.publishedVersion === null)
      issues.push(
        warn(path, e.title + ' is not published yet, so it will not show on the storefront'),
      );
  };
  const products = (ids: string[], path: string) => {
    const known = new Set(ctx.raw().map((p) => p.id));
    const live = new Set(productRows(ctx).map((r) => r.id));
    for (const id of ids) {
      if (!known.has(id)) issues.push(err(path, 'A selected product no longer exists'));
      else if (!live.has(id))
        issues.push(
          warn(
            path,
            ctx.raw().find((p) => p.id === id)!.name + ' is not eligible for the storefront',
          ),
        );
    }
  };
  const categories = (ids: string[], path: string) => {
    for (const id of ids) {
      const c = ctx.categories().get(id);
      if (!c || !id) issues.push(err(path, 'A selected category no longer exists'));
      else if (!c.visible) issues.push(warn(path, c.name + ' is not visible on the storefront'));
    }
  };
  const window = (from: string, to: string, path: string) => {
    if (from && to && from >= to) issues.push(err(path, 'The end must be after the start'));
    if (to && to < ctx.at)
      issues.push(warn(path, 'The end date has passed, so the content will not show'));
  };
  const blocks = (list: Block[], path: string) => {
    const flat = list.flatMap((b) => (b.type === 'columns' ? [...b.left, ...b.right] : [b]));
    flat.forEach((b, n) => {
      const at = path + '.' + n;
      if (b.type === 'image') {
        image(b.mediaId, at, b.alt || ctx.mediaAsset(b.mediaId)?.alt ? '' : 'missing', true);
      }
      if (b.type === 'gallery') b.mediaIds.forEach((m) => image(m, at));
      if (b.type === 'video' && !s.media.some((m) => m.id === b.mediaId && m.type === 'Video'))
        issues.push(err(at, 'Choose a video from the media library'));
      if (b.type === 'button' || b.type === 'link') dest(b.destination, at);
      if (b.type === 'banner') reference('banner', b.bannerId, at);
      if (b.type === 'products') reference('product-collection', b.collectionId, at);
      if (b.type === 'categories') reference('category-collection', b.collectionId, at);
      if (b.type === 'rich' && /<\s*(script|iframe)|\son[a-z]+=|javascript:/i.test(b.html))
        issues.push(err(at, 'Rich text contains markup that is not allowed'));
    });
  };
  const slugTaken = (slug: string, k: 'page' | 'article') =>
    s.entries.some(
      (e) => e.kind === k && e.id !== entryId && e.key === slug && e.status !== 'Archived',
    );
  switch (kind) {
    case 'banner': {
      const b = parsed.data as Banner;
      image(
        b.desktopImage,
        'desktopImage',
        b.alt || ctx.mediaAsset(b.desktopImage)?.alt ? '' : 'missing',
        true,
      );
      image(b.tabletImage, 'tabletImage');
      image(b.mobileImage, 'mobileImage');
      if (!b.tabletImage || !b.mobileImage)
        issues.push(warn('mobileImage', 'No tablet or mobile image: the desktop image is used'));
      dest(b.cta, 'cta');
      window(b.from, b.to, 'to');
      if (s.entries.some((e) => e.kind === 'banner' && e.id !== entryId && e.key === b.code))
        issues.push(err('code', 'This banner code is already in use'));
      if (b.campaignId && !storedPromotions().campaigns.some((c) => c.id === b.campaignId))
        issues.push(err('campaignId', 'The campaign no longer exists'));
      break;
    }
    case 'slider': {
      const x = parsed.data as Slider;
      if (!x.items.some((i) => i.enabled))
        issues.push(err('items', 'Add at least one enabled slide'));
      x.items.forEach((i, n) => {
        reference('banner', i.bannerId, 'items.' + n);
        window(i.from, i.to, 'items.' + n + '.to');
      });
      break;
    }
    case 'category-collection': {
      const x = parsed.data as CategoryCollection;
      if (!x.categoryIds.length) issues.push(err('categoryIds', 'Select at least one category'));
      categories(x.categoryIds, 'categoryIds');
      window(x.from, x.to, 'to');
      break;
    }
    case 'product-collection': {
      const x = parsed.data as ProductCollection;
      products(x.productIds, 'productIds');
      categories(x.categoryIds, 'categoryIds');
      x.brandIds.forEach(
        (b) =>
          !ctx.brands().has(b) && issues.push(err('brandIds', 'A selected brand no longer exists')),
      );
      x.sellerIds.forEach((id) => {
        const se = ctx.sellers().get(id);
        if (!se) issues.push(err('sellerIds', 'A selected seller no longer exists'));
        else if (!se.active) issues.push(warn('sellerIds', se.name + ' is not active'));
      });
      window(x.from, x.to, 'to');
      if (!productsOf(ctx, x).length)
        issues.push(warn('', 'No product matches this collection right now'));
      break;
    }
    case 'promo-section': {
      const x = parsed.data as PromoSection;
      const { promotions, campaigns, usage } = ctx.rules();
      if (x.campaignId && !campaigns.some((c) => c.id === x.campaignId))
        issues.push(err('campaignId', 'The campaign no longer exists'));
      for (const id of x.promotionIds) {
        const p = promotions.find((y) => y.id === id);
        if (!p) issues.push(err('promotionIds', 'A linked promotion no longer exists'));
        else {
          const st = effectiveStatus(p, usage.get(p.id) ?? noUsage(), ctx.at);
          if (st !== 'Active' && st !== 'Scheduled')
            issues.push(
              warn(
                'promotionIds',
                p.name + ' is ' + st.toLowerCase() + ', so the offer will not show as available',
              ),
            );
        }
      }
      x.bannerIds.forEach((b, n) => reference('banner', b, 'bannerIds.' + n));
      reference('product-collection', x.productCollectionId, 'productCollectionId');
      dest(x.cta, 'cta');
      window(x.from, x.to, 'to');
      if (!x.promotionIds.length && !x.campaignId)
        issues.push(
          warn(
            'promotionIds',
            'No promotion is linked, so there is nothing to validate the offer against',
          ),
        );
      break;
    }
    case 'menu': {
      const x = parsed.data as Menu;
      if (!x.items.length) issues.push(err('items', 'Add at least one menu item'));
      const byId = new Map(x.items.map((i) => [i.id, i]));
      x.items.forEach((i, n) => {
        let depth = 1;
        for (let p = byId.get(i.parentId); p && depth < 50; p = byId.get(p.parentId)) depth++;
        if (depth > settings.menuDepth)
          issues.push(
            err(
              'items.' + n,
              '"' + i.label + '" is deeper than the allowed ' + settings.menuDepth + ' levels',
            ),
          );
        dest(i.destination, 'items.' + n + '.destination');
        categories(i.categoryIds, 'items.' + n + '.categoryIds');
      });
      break;
    }
    case 'footer': {
      const x = parsed.data as Footer;
      image(x.logo, 'logo');
      x.columns.forEach((c, n) => {
        reference('menu', c.menuId, 'columns.' + n + '.menuId');
        c.links.forEach((l, m) => dest(l.destination, 'columns.' + n + '.links.' + m));
      });
      x.social.forEach(
        (so, n) =>
          so.url &&
          !safeExternal(so.url) &&
          issues.push(err('social.' + n, 'Use a full https:// address')),
      );
      break;
    }
    case 'page': {
      const x = parsed.data as Page;
      if (slugTaken(x.slug, 'page'))
        issues.push(err('slug', 'This slug is already used by another page'));
      if (!x.blocks.length) issues.push(err('blocks', 'Add at least one content block'));
      image(x.featuredImage, 'featuredImage');
      blocks(x.blocks, 'blocks');
      break;
    }
    case 'article': {
      const x = parsed.data as Article;
      if (slugTaken(x.slug, 'article'))
        issues.push(err('slug', 'This slug is already used by another article'));
      if (!x.blocks.length) issues.push(err('blocks', 'Add at least one content block'));
      if (!x.excerpt)
        issues.push(warn('excerpt', 'Add a short excerpt for lists and search results'));
      image(x.featuredImage, 'featuredImage', '');
      if (x.featuredImage && !plain(x.title))
        issues.push(warn('featuredImage', 'Add alternative text'));
      products(x.relatedProductIds, 'relatedProductIds');
      categories(x.relatedCategoryIds, 'relatedCategoryIds');
      x.relatedArticleIds.forEach((id) => reference('article', id, 'relatedArticleIds'));
      if (x.categoryId && !s.blogCategories.some((c) => c.id === x.categoryId))
        issues.push(err('categoryId', 'The blog category no longer exists'));
      blocks(x.blocks, 'blocks');
      break;
    }
    case 'homepage': {
      const x = parsed.data as Contents['homepage'];
      if (x.sections.length > settings.maxSections)
        issues.push(err('sections', 'The homepage can have ' + settings.maxSections + ' sections'));
      if (!x.sections.some((y) => y.enabled))
        issues.push(err('sections', 'Enable at least one section'));
      x.sections.forEach((y, n) => {
        const at = 'sections.' + n;
        window(y.from, y.to, at + '.to');
        dest(y.cta, at + '.cta');
        const c = y.config as Record<string, unknown>;
        const one = (k: Kind, field: string) =>
          typeof c[field] === 'string' && c[field]
            ? reference(k, c[field] as string, at + '.' + field)
            : issues.push(warn(at, '"' + y.name + '" has nothing selected yet'));
        if (y.type === 'hero-slider') one('slider', 'sliderId');
        if (y.type === 'full-width-banner') one('banner', 'bannerId');
        if (y.type === 'split-banner')
          if (y.config.bannerIds.length)
            y.config.bannerIds.forEach((b) => reference('banner', b, at));
          else issues.push(warn(at, '"' + y.name + '" has no banner'));
        if (y.type === 'category-grid' || y.type === 'category-carousel')
          one('category-collection', 'collectionId');
        if (
          [
            'featured-products',
            'trending-products',
            'best-sellers',
            'new-arrivals',
            'recommendations',
          ].includes(y.type)
        )
          one('product-collection', 'collectionId');
        if (y.type === 'flash-sale-products' || y.type === 'promotional-campaign')
          one('promo-section', 'promoSectionId');
        if (y.type === 'image-text')
          image(y.config.image, at + '.image', y.config.alt ? '' : 'missing', true);
        if (y.type === 'brand-showcase')
          y.config.brandIds.forEach(
            (b) =>
              !ctx.brands().has(b) && issues.push(err(at, 'A selected brand no longer exists')),
          );
        if (y.type === 'featured-sellers')
          y.config.sellerIds.forEach((id) =>
            ctx.sellers().get(id)?.active
              ? undefined
              : issues.push(warn(at, 'A selected seller is not active')),
          );
      });
      break;
    }
  }
  return summary(issues);
}
const summary = (issues: Issue[]): Validation => ({
  ok: !issues.some((i) => i.severity === 'error'),
  errors: issues.filter((i) => i.severity === 'error'),
  warnings: issues.filter((i) => i.severity === 'warning'),
});
export const allDevicesList = allDevices;
