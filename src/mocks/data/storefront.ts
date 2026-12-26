import { env } from '@/config/env';
import { flatten, type Category, type Product, type StoreData } from '@/modules/customer/types';
import { listBrands, seedBrandRecords } from './brands';
import { readBrandSnapshot } from './brand-storage';
import { deriveCategories, readCategories } from './categories';
import { catalog } from './order-catalog';
import { allProducts } from './products';

// Explicit public projections. Never serialize administrative objects or order choices.
function tree() {
  const visible = deriveCategories(readCategories())
    .filter((x) => x.storefrontVisible)
    .sort((a, b) => a.displayOrder - b.displayOrder || a.name.localeCompare(b.name));
  function branch(parent: string | null): Category[] {
    return visible
      .filter((x) => x.parentId === parent)
      .map(({ id, name, slug, image, icon, featured }) => ({
        name,
        slug,
        image,
        icon,
        featured,
        children: branch(id),
      }));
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
export async function products(active?: Awaited<ReturnType<typeof brands>>) {
  const enabled = active ?? (await brands()),
    categories = deriveCategories(readCategories()).filter((c) => c.storefrontVisible);
  const choices = catalog();
  const results: Product[] = [];
  for (const p of allProducts().sort((a, b) => Number(b.featured) - Number(a.featured))) {
    const category = categories.find((c) => c.id === p.categoryId),
      brand = enabled.find((b) => b.id === p.brandId);
    if (!category || (p.brandId && !brand)) continue;
    const items = choices
      .filter((x) => x.productId === p.id && x.sites.some((site) => site.available > 0))
      .sort((a, b) => a.price - b.price);
    const first = items[0];
    if (!first) continue;
    const sku = p.skus.find((s) => s.id === first.skuId)!;
    const media = p.media.find((m) => m.src === first.image);
    const max = items[items.length - 1].price;
    results.push({
      name: p.name,
      slug: p.slug,
      category: category.name,
      categorySlug: category.slug,
      brand: brand?.name ?? '',
      store: first.store,
      image: first.image,
      alt: media?.alt || p.name,
      art: p.id === 'product-classic-cotton-tee' ? 9 : first.index,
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
    });
  }
  return results;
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
