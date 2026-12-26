import { listStores } from '@/modules/admin/sellers/shared/services/repository';
import { flatten, type Product } from '@/modules/customer/types';
import {
  visible,
  type HomeResponse,
  type Block,
  type Visibility,
  type Campaign,
} from '@/modules/customer/home/model';
import { fallback, type HomepageConfig } from './home-config';
import { customerData } from './customers';
import { readOrders, historicalProductId } from './order-store';
import { brands, products, publicSources } from './storefront';
import { allProducts } from './products';
import { todayKey, shiftDay } from '@/modules/admin/dashboard/utils/dates';

export function sales(customer?: string) {
  const lines: { date: string; id: string; units: number; mine: boolean }[] = [];
  for (const r of customerData().orders)
    if (!r.managed && r.status === 'Delivered' && !r.refund)
      lines.push({
        date: r.date,
        id: historicalProductId(r.productIndex),
        units: r.quantity,
        mine: String(r.customerId) === customer,
      });
  for (const o of readOrders().orders)
    for (const i of o.items) {
      const delivered = o.shipments
        .filter((x) => x.itemId === i.id && x.stage === 'Delivered')
        .reduce((n, x) => n + x.quantity, 0);
      const cancelled = o.cancellations
        .filter((x) => ['Approved', 'Completed'].includes(x.status))
        .flatMap((x) => x.lines)
        .reduce((n, x) => (x.itemId === i.id ? n + x.quantity : n), 0);
      const units = Math.min(delivered, i.quantity - cancelled) - i.returned;
      if (units > 0)
        lines.push({
          date: todayKey(new Date(o.created)),
          id: i.productId,
          units,
          mine: o.customerId === customer,
        });
    }
  return lines;
}
export function dealItems(pool: Product[], offer: Campaign) {
  return pool.flatMap((p) => {
    const price = offer.prices[p.slug];
    if (
      !offer.automatic ||
      !p.available ||
      !Number.isSafeInteger(price) ||
      price < 0 ||
      price >= p.min ||
      p.max !== p.min
    )
      return [];
    return [{ ...p, min: price, max: price, mrp: p.mrp && p.mrp > p.min ? p.mrp : p.min }];
  });
}
export function salesTotals(rows: ReturnType<typeof sales>, days: number, day = todayKey()) {
  const from = shiftDay(day, 1 - days),
    totals = new Map<string, number>();
  for (const x of rows)
    if (x.date >= from && x.date <= day) totals.set(x.id, (totals.get(x.id) || 0) + x.units);
  return totals;
}
export function isArrival(p: Product, now = Date.now(), days = 30) {
  return (
    !!p.publishedAt &&
    Date.parse(p.publishedAt) <= now &&
    Date.parse(p.publishedAt) >= now - days * 86400000
  );
}
export async function homepage(
  customer?: string,
  history: string[] = [],
  mobile = false,
  config: HomepageConfig = fallback,
  now = Date.now(),
): Promise<HomeResponse> {
  const enabled = await brands(),
    pool = await products(enabled),
    records = new Map(allProducts().map((p) => [p.slug, p]));
  const categories = flatten(await publicSources.categories());
  const bySlug = new Map(pool.map((p) => [p.slug, p]));
  const recent = Array.from(new Set(history)).flatMap((x) => bySlug.get(x) ?? []);
  const active = (x: Visibility) => visible(x, !!customer, mobile, now);
  const ordered = <T extends Visibility>(list: T[]) =>
    list.filter(active).sort((a, b) => a.order - b.order);
  const day = todayKey(new Date(now));
  let rows: ReturnType<typeof sales> | undefined;
  const sold = () => (rows ??= sales(customer));
  const rank = (items: Product[], days: number) => {
    const totals = salesTotals(sold(), days, day);
    const count = (p: Product) => totals.get(records.get(p.slug)!.id) || 0;
    return items.filter(count).sort((a, b) => count(b) - count(a));
  };
  const sections: Block[] = [],
    seen = new Set<string>();
  const defaults = config.sections.some((s) => s.status === 'published')
    ? config.sections
    : fallback.sections;
  for (const s of ordered(defaults)) {
    const b: Block = { ...s },
      n = s.limit;
    if (n <= 0) continue;
    try {
      const category = categories.find((c) => c.slug === s.category);
      const slugs = category ? flatten([category]).map((c) => c.slug) : [];
      const items = pool.filter(
        (p) =>
          (!s.category || slugs.includes(p.categorySlug)) &&
          (!s.selection || s.selection.includes(p.slug)),
      );
      let list: Product[] = [];
      switch (s.kind) {
        case 'hero': {
          const banners = ordered(config.hero);
          b.banners = (
            banners.length
              ? banners
              : items.map((p, i) => ({
                  id: p.slug,
                  status: 'published' as const,
                  order: i,
                  heading: p.name,
                  label: s.title,
                  message: p.brand || p.category,
                  product: p,
                  image: p.image,
                  cta: { title: 'View product', to: '/product/' + p.slug },
                  secondary: { title: 'Explore all', to: '/products' },
                }))
          ).slice(0, n);
          break;
        }
        case 'promos':
          b.banners = ordered(config.promos).slice(0, n);
          break;
        case 'services':
          b.highlights = config.services.slice(0, n);
          break;
        case 'deals': {
          for (const campaign of ordered(config.campaigns)) {
            if (!campaign.start || !campaign.end) continue;
            list = dealItems(items, campaign);
            if (list.length) {
              b.title = campaign.title;
              b.subtitle = campaign.description;
              b.end = s.end && Date.parse(s.end) < Date.parse(campaign.end) ? s.end : campaign.end;
              break;
            }
          }
          break;
        }
        case 'trending':
          list = rank(items, s.days ?? 7);
          if (!list.length) {
            list = items.filter((p) => p.featured);
            b.title = 'Featured products';
          }
          break;
        case 'best':
          list = rank(items, s.days ?? 30);
          break;
        case 'arrivals':
          list = items
            .filter((p) => isArrival(p, now, s.days))
            .sort((a, b) => Date.parse(b.publishedAt!) - Date.parse(a.publishedAt!));
          break;
        case 'recommended': {
          const favorite = new Set(recent.map((x) => x.categorySlug));
          if (customer)
            for (const row of sold())
              if (row.mine) {
                const match = pool.find((p) => records.get(p.slug)?.id === row.id);
                if (match) favorite.add(match.categorySlug);
              }
          list = Array.from(
            new Set([
              ...items.filter((p) => favorite.has(p.categorySlug)),
              ...rank(items, 90),
              ...items,
            ]),
          ).filter((p) => !recent.includes(p));
          if (!favorite.size) b.title = 'More to explore';
          break;
        }
        case 'recent':
          list = recent;
          break;
        case 'brands':
          b.brands = enabled
            .filter((x) => (s.selection ? s.selection.includes(x.slug) : x.featured))
            .slice(0, n)
            .map(({ slug, name, logo }) => ({ slug, name, logo }));
          break;
        case 'sellers':
          b.stores = listStores({ status: 'active' })
            .sort((a, b) => Number(b.featured) - Number(a.featured))
            .flatMap((x) => {
              const items = pool.filter((p) => records.get(p.slug)?.sellerId === x.sellerId);
              return items.length && (!s.selection || s.selection.includes(x.slug))
                ? [
                    {
                      name: x.name,
                      logo: x.logo,
                      banner: x.banner,
                      count: items.length,
                      items: items.slice(0, 3),
                    },
                  ]
                : [];
            })
            .slice(0, n);
          break;
        case 'collection': {
          const root =
            category ??
            categories.find(
              (c) =>
                items.filter((p) => flatten([c]).some((sub) => sub.slug === p.categorySlug))
                  .length >= 2,
            );
          if (root) {
            list = items.filter((p) => flatten([root]).some((c) => c.slug === p.categorySlug));
            if (!category) b.title = root.name;
            b.cta = s.cta ?? { title: 'Explore category', to: '/category/' + root.slug };
            b.banners = ordered(config.promos)
              .filter((x) => x.cta.to === b.cta?.to)
              .slice(0, 1);
          }
          break;
        }
        case 'newsletter':
          if (!customerData().state.settings.promotions) continue;
      }
      if (list.length) {
        b.items = list.slice(0, n);
        const signature = b.items
          .map((p) => p.slug)
          .sort()
          .join(',');
        if (
          config === fallback &&
          seen.has(signature) &&
          ['recommended', 'collection'].includes(s.kind)
        )
          continue;
        if (s.kind === 'best' && config === fallback && seen.has(signature)) {
          const trending = sections.find((x) => x.kind === 'trending');
          if (
            trending?.items
              ?.map((p) => p.slug)
              .sort()
              .join(',') === signature &&
            trending.title === 'Popular this week'
          ) {
            trending.title = 'Best sellers';
            trending.subtitle = 'Popular this week and over the past 30 days';
            continue;
          }
        }
        seen.add(signature);
      }
      sections.push(b);
    } catch {
      sections.push({ ...s, failed: true });
    }
  }
  const future = [...defaults, ...config.hero, ...config.promos, ...config.campaigns]
    .flatMap((v) => [v.start, v.end])
    .map((x) => Date.parse(x || ''))
    .filter((t) => t > now);
  return { sections, seo: config.seo, refreshAt: future.length ? Math.min(...future) : undefined };
}
