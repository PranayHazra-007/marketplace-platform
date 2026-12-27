import { catalogRows, publicSources } from './storefront';
import { listStores } from '@/modules/admin/sellers/shared/services/repository';
import { orderVersion } from './order-store';
import { defaults, type Store } from '@/modules/admin/orders/shared/domain';
// Browsing should never seed an order ledger.
export function orderSettings() {
  const raw = orderVersion();
  return raw ? (JSON.parse(raw) as Store).settings : defaults;
}
import { fallback } from './home-config';
import { dealItems } from './home';
import { visible } from '@/modules/customer/home/model';
import { validQuantity } from '@/modules/customer/products/domain';
import type {
  Details,
  Delivery,
  DeliveryRequest,
  Spec,
  Variant,
  Media,
} from '@/modules/customer/products/model';
import type { Category } from '@/modules/customer/types';
type Row = Awaited<ReturnType<typeof catalogRows>>[number];
function path(nodes: Category[], slug: string): Details['path'] {
  for (const { name, slug: key, children } of nodes) {
    const sub = path(children, slug);
    if (key === slug || sub.length) return [{ name, slug: key }, ...sub];
  }
  return [];
}
export function availability(sites: { available: number }[], multiple: boolean, cap: number) {
  const available = sites.reduce(
    (n, s) => (multiple ? n + s.available : Math.max(n, s.available)),
    0,
  );
  return { limit: Math.max(0, Math.min(available, cap)), available };
}
function specifications({ effective, record }: Row) {
  return effective.flatMap(({ attribute: a, group, values }): Spec[] => {
    if (!a.specifications || group?.active === false || record.variantAttributeIds.includes(a.id))
      return [];
    const raw = record.attributeValues[a.id];
    const value = (Array.isArray(raw) ? raw : [raw])
      .flatMap((x) => {
        if (x == null || x === '') return [];
        if (a.config.kind === 'choice') return values.find((v) => v.id === x)?.label ?? [];
        if (typeof x === 'boolean') return x ? 'Yes' : 'No';
        return [
          String(x) + (a.config.kind === 'number' && a.config.unit ? ' ' + a.config.unit : ''),
        ];
      })
      .join(', ');
    return value ? [{ name: a.name, value, group: group?.name || 'General' }] : [];
  });
}
function dimensions(weight: number | null, size: Row['record']['dimensionsMm']): Spec[] {
  const group = 'Dimensions';
  return [
    ...(weight ? [{ group, name: 'Weight', value: weight + ' g' }] : []),
    ...(size
      ? [
          {
            group,
            name: 'Length × width × height',
            value: [size.length, size.width, size.height].join(' × ') + ' mm',
          },
        ]
      : []),
  ];
}
function policies(p: Row['record']) {
  const info: Record<string, string> = {
    Returns: p.returnEligible ? 'Eligible for ' + p.returnDays + ' days' : 'Non-returnable',
    Replacement: p.replacementEligible
      ? 'Eligible for ' + p.replacementDays + ' days'
      : 'Not eligible',
    Refund: p.refundEligible ? 'Eligible' : 'Not eligible',
    Cancellation: p.cancellationEligible ? 'Eligible' : 'Not eligible',
    Warranty: [p.warrantyType, p.warrantyDuration, p.warranty].filter(Boolean).join(' · '),
  };
  if (p.physical)
    info.Shipping = [
      p.shippingClass,
      p.freeShipping ? 'Free shipping eligible' : 'Charges subject to destination',
      'Handling time: ' + p.handlingDays + ' days',
    ]
      .filter(Boolean)
      .join(' · ');
  return Object.entries(info)
    .filter(([, value]) => !!value)
    .map(([name, value]) => ({ group: 'Policies', name, value }));
}
export function recommendations(row: Row, rows: Row[], exclude: Set<string>, limit = 4) {
  const p = row.record;
  return rows
    .filter((x) => x.record.id !== p.id && !exclude.has(x.product.slug))
    .map((x) => {
      const r = x.record;
      const score =
        Number(r.categoryId === p.categoryId) * 5 +
        Number(!!p.brandId && r.brandId === p.brandId) * 3 +
        Number(!!p.sellerId && p.sellerId === r.sellerId) * 2 +
        Number(Math.abs(x.product.min - row.product.min) <= row.product.min * 0.35);
      return { score, item: x.product };
    })
    .filter((x) => x.score)
    .sort((a, b) => b.score - a.score || a.item.slug.localeCompare(b.item.slug))
    .slice(0, limit)
    .map((x) => x.item);
}
export function productOffer(
  product: Row['product'],
  signed: boolean,
  mobile: boolean,
  now: number,
) {
  const slug = product.slug;
  const campaigns = fallback.campaigns
    .filter((c) => c.automatic && c.start && c.end && Object.hasOwn(c.prices, slug))
    .sort((a, b) => a.order - b.order);
  const campaign = campaigns.find(
    (c) => visible(c, signed, mobile, now) && dealItems([product], c).length,
  );
  const changes = campaigns
    .flatMap((c) => [c.start, c.end])
    .map((t) => Date.parse(t || ''))
    .filter((t) => t > now);
  return { campaign, changes };
}
export async function productDetails(
  slug: string,
  history: string[] = [],
  signed = false,
  mobile = false,
  now = Date.now(),
): Promise<Details | null> {
  const rows = await catalogRows(),
    row = rows.find((r) => r.product.slug === slug);
  if (!row) return null;
  const { product, record: p, effective, valid, items } = row;
  const settings = orderSettings();
  const seller = listStores({ status: 'active' }).find((s) => s.sellerId === p.sellerId);
  const { campaign, changes } = productOffer(product, signed, mobile, now);
  const specs = specifications(row);
  const skus = p.skus.filter(
    (s) =>
      s.active && valid.has(s.id) && Number.isSafeInteger(s.sellingMinor) && s.sellingMinor >= 0,
  );
  const axes = p.variantAttributeIds.flatMap((id) => {
    const a = effective.find((x) => x.attribute.id === id);
    return a
      ? [
          {
            id,
            name: a.attribute.name,
            group: a.group?.name || 'General',
            options: a.values
              .filter((v) => skus.some((s) => s.combination[id] === v.id))
              .sort((a, b) => a.order - b.order)
              .map(({ id, label, hex, image, default: initial }) => ({
                id,
                label,
                hex,
                image,
                default: initial,
              })),
          },
        ]
      : [];
  });
  const variants = skus.map((sku): Variant => {
    const item = items.find((x) => x.skuId === sku.id);
    const { limit, available } = availability(
      item?.sites ?? [],
      settings.multipleLocations,
      settings.maximumQuantity,
    );
    const price = campaign && item ? campaign.prices[slug] : sku.sellingMinor;
    const original = Number.isSafeInteger(sku.mrpMinor)
      ? Math.max(sku.mrpMinor, sku.sellingMinor)
      : sku.sellingMinor;
    return {
      id: sku.id,
      sku: sku.code,
      choice: sku.combination,
      limit,
      low: !!limit && available <= sku.lowStockThreshold,
      price,
      mrp: original > price ? original : null,
      image: sku.image,
      specs: [
        ...axes.map((a) => ({
          group: a.group,
          name: a.name,
          value: a.options.find((o) => o.id === sku.combination[a.id])!.label,
        })),
        ...dimensions(sku.weightGrams ?? p.weightGrams, sku.dimensionsMm ?? p.dimensionsMm),
      ],
    };
  });
  if (!variants.some((v) => v.limit)) return null;
  const gallery: Media[] = p.media
    .filter((m) => m.src)
    .sort((a, b) => a.order - b.order)
    .map((m) => ({ src: m.src, alt: m.alt || p.name }));
  const art = product.art;
  if (!gallery.length) gallery.push({ src: '', art, alt: p.name });
  if (/^https?:\/\/[^\s]+\.(mp4|webm|ogv)(?:[?#].*)?$/i.test(p.videoUrl))
    gallery.push({ src: p.videoUrl, alt: p.name + ' video', video: true });
  const recent = [...new Set(history)]
    .filter((x) => x !== slug)
    .flatMap((x) => rows.find((r) => r.product.slug === x)?.product ?? [])
    .slice(0, 4);
  return {
    id: p.id,
    product: { ...product, image: p.media[0]?.src || '', art },
    model: p.code,
    brandSlug: row.brandSlug,
    path: path(await publicSources.categories(), product.categorySlug),
    description: p.description,
    gallery,
    axes,
    variants,
    specs,
    store: {
      reference: seller?.slug ?? 'platform',
      name: product.store,
      logo: seller?.logo,
      description: seller?.description,
    },
    taxInclusive: p.taxInclusive,
    policies: policies(p),
    physical: p.physical,
    handling: p.handlingDays,
    freeShipping: p.freeShipping,
    offers: campaign
      ? [
          {
            title: campaign.title,
            terms: campaign.description,
            expires: campaign.end,
            variantIds: items.map((i) => i.skuId),
          },
        ]
      : [],
    refreshAt: changes.length ? Math.min(...changes) : undefined,
    reviews: [],
    related: recommendations(row, rows, new Set(recent.map((p) => p.slug))),
    recent,
    seo: {
      title: p.metaTitle || p.name,
      description: p.metaDescription || p.shortDescription,
      image: p.socialImage,
    },
  };
}
export type Zone = { pins: string[]; days: [number, number]; charge: number; cod: boolean };
export async function delivery(d: DeliveryRequest, zones: Zone[] = []): Promise<Delivery> {
  const row = (await catalogRows()).find((x) => x.product.slug === d.slug);
  const sku = row?.items.find((i) => i.skuId === d.skuId);
  const settings = orderSettings();
  if (
    !row?.record.physical ||
    !sku ||
    !validQuantity(
      d.quantity,
      availability(sku.sites, settings.multipleLocations, settings.maximumQuantity).limit,
    )
  )
    return { status: 'unavailable' };
  const zone = zones.find((z) => z.pins.includes(d.pin));
  if (!zone) return { status: zones.length ? 'unavailable' : 'unknown' };
  const handling = row.record.handlingDays;
  return {
    status: 'available',
    days: [zone.days[0] + handling, zone.days[1] + handling],
    charge: row.record.freeShipping ? 0 : zone.charge,
    cod: settings.allowCOD && zone.cod,
  };
}
