import { env } from '@/config/env';
import { flatten, type Category, type Product, type StoreData } from '@/modules/customer/types';
import { listBrands, seedBrandRecords } from './brands';
import { readBrandSnapshot } from './brand-storage';
import { deriveCategories, readCategories } from './categories';
import { categoryConfiguration, readAttributeState } from './attributes';
import { catalog } from './order-catalog';
import { allProducts } from './products';

// Explicit public projections. Never serialize administrative objects or order choices.
// Ignore malformed branches without repairing or overwriting the admin repository.
function reachableCategories() {
  const records = readCategories();
  const byId = new Map(records.map((c) => [c.id, c]));
  return deriveCategories(
    records.filter((c) => {
      const visited = new Set([c.id]);
      let parent = c.parentId;
      while (parent) {
        const node = byId.get(parent);
        if (!node || visited.has(parent)) return false;
        visited.add(parent);
        parent = node.parentId;
      }
      return true;
    }),
  );
}
function tree() {
  const visible = reachableCategories()
    .filter((x) => x.storefrontVisible)
    .sort((a, b) => a.displayOrder - b.displayOrder || a.name.localeCompare(b.name));
  function branch(parent: string | null): Category[] {
    return visible
      .filter((x) => x.parentId === parent)
      .map(
        ({ id, name, slug, image, icon, featured, description, metaTitle, metaDescription }) => ({
          name,
          slug,
          image,
          icon,
          featured,
          description,
          metaTitle,
          metaDescription,
          children: branch(id),
        }),
      );
  }
  return branch(null);
}
export async function brands() {
  const records =
    typeof indexedDB === 'undefined'
      ? (readBrandSnapshot() ?? seedBrandRecords())
      : await listBrands();
  return records.filter((b) => b.active).sort((a, b) => a.displayOrder - b.displayOrder);
}
export async function catalogRows(
  active?: Awaited<ReturnType<typeof brands>>,
  outOfStock?: Set<string>,
) {
  const enabled = active ?? (await brands()),
    categories = reachableCategories().filter((c) => c.storefrontVisible);
  const choices = catalog(),
    state = readAttributeState();
  const configs = new Map<string, ReturnType<typeof categoryConfiguration>>();
  const results: {
    valid: Set<string>;
    product: Product;
    effective: ReturnType<typeof categoryConfiguration>['effective'];
    record: ReturnType<typeof allProducts>[number];
    items: typeof choices;
    brandSlug: string;
  }[] = [];
  for (const p of allProducts().sort((a, b) => Number(b.featured) - Number(a.featured))) {
    const category = categories.find((c) => c.id === p.categoryId),
      brand = enabled.find((b) => b.id === p.brandId);
    if (!category || (p.brandId && !brand)) continue;
    if (!configs.has(category.id))
      configs.set(category.id, categoryConfiguration(state, category.id, categories));
    const effective = configs.get(category.id)!.effective;
    const valid = new Set(
      p.skus
        .filter(
          (s) =>
            p.type === 'simple' ||
            (p.variantAttributeIds.length > 0 &&
              Object.keys(s.combination).length === p.variantAttributeIds.length &&
              p.variantAttributeIds.every((id) =>
                effective.some(
                  (a) =>
                    a.attribute.id === id &&
                    a.flags.variant &&
                    a.group?.active !== false &&
                    a.values.some((v) => v.id === s.combination[id]),
                ),
              )),
        )
        .map((s) => s.id),
    );
    const items = choices
      .filter(
        (x) =>
          Number.isSafeInteger(x.price) &&
          x.price >= 0 &&
          x.productId === p.id &&
          valid.has(x.skuId) &&
          x.sites.some((site) => site.available > 0),
      )
      .sort((a, b) => a.price - b.price);
    const first = items[0];
    if (!first) {
      if (
        choices.some(
          (x) =>
            x.productId === p.id &&
            valid.has(x.skuId) &&
            Number.isSafeInteger(x.price) &&
            x.price >= 0,
        )
      )
        outOfStock?.add(p.id);
      continue;
    }
    const sku = p.skus.find((s) => s.id === first.skuId)!;
    const media = p.media.find((m) => m.src === first.image);
    const max = items[items.length - 1].price;
    results.push({
      valid,
      effective,
      record: p,
      items,
      brandSlug: brand?.slug ?? '',
      product: {
        publicId: p.id,
        name: p.name,
        slug: p.slug,
        category: category.name,
        categorySlug: category.slug,
        brand: brand?.name ?? '',
        store: first.store,
        image: first.image,
        alt: media?.alt || p.name,
        art:
          p.id === 'product-classic-cotton-tee'
            ? 9
            : /^product-(studio-headphones|terra-lamp|stride-sneakers|glow-serum|form-yoga-mat|harvest-coffee|axis-watch|canvas-tote|flow-bottle)$/.test(
                  p.id,
                )
              ? first.index
              : null,
        min: first.price,
        max,
        mrp:
          max === first.price &&
          items.every((x) => p.skus.find((s) => s.id === x.skuId)?.mrpMinor === sku.mrpMinor)
            ? sku.mrpMinor
            : null,
        secondary: p.media.find((m) => m.src !== first.image)?.src ?? '',
        featured: p.featured,
        publishedAt: p.publishedAt,
        variants: p.type === 'variable' ? items.length : 0,
        rating: null,
        available: true,
        summary: p.shortDescription,
      },
    });
  }
  return results;
}
export async function products(active?: Awaited<ReturnType<typeof brands>>) {
  return (await catalogRows(active)).map((row) => row.product);
}
export const publicSources: { [K in keyof StoreData]: () => StoreData[K] | Promise<StoreData[K]> } =
  {
    config: () => ({
      name: env.appName.replace(/\s+Admin$/i, '') || 'Commerce',
      currency: 'INR',
      locale: 'en-IN',
      timeZone: 'Asia/Kolkata',
    }),
    categories: tree,
    products,
    brands: async () => (await brands()).map(({ name, slug, logo }) => ({ name, slug, logo })),
    navigation: () => tree().map((c) => ({ title: c.name, to: '/category/' + c.slug })),
    // No published CMS or business settings repository in this checkout.
    banners: () => [],
    announcements: () => [],
    footer: () => ({ groups: [], payments: [], social: [] }),
  };
export function categoryBySlug(slug: string) {
  return flatten(tree()).find((c) => c.slug === slug);
}
