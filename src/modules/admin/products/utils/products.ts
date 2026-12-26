import { makeSlug } from '@/lib/slug';
import type { ProductFilters, ProductInput, Product } from '../types';
export const initialProductFilters: ProductFilters = {
  search: '',
  category: '',
  brand: '',
  seller: '',
  type: 'all',
  publication: 'all',
  approval: 'all',
  stock: 'all',
  featured: 'all',
  minPrice: '',
  maxPrice: '',
  updatedFrom: '',
  updatedTo: '',
  sort: 'updatedAt',
  direction: 'desc',
  page: 1,
  pageSize: 10,
};
export const inr = (minor: number) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(minor / 100);
export const statusLabel = (value: string) =>
  value
    .split('-')
    .map((word) => word[0]?.toUpperCase() + word.slice(1))
    .join(' ');
export function productSpriteIndex(product: { id: string; categoryId: string; name: string }) {
  const productText = (product.id + ' ' + product.name).toLowerCase();
  if (/headphone|audio/.test(productText)) return 0;
  if (/sneaker|shoe|footwear/.test(productText)) return 1;
  if (/lamp|home|lighting/.test(productText)) return 2;
  if (/serum|beauty|skin/.test(productText)) return 3;
  if (/yoga|sport|fitness/.test(productText)) return 4;
  if (/coffee|grocery|pantry/.test(productText)) return 5;
  if (/watch/.test(productText)) return 6;
  if (/tote|fashion|shirt|apparel/.test(productText)) return 7;
  if (/bottle/.test(productText)) return 8;
  const category = product.categoryId.toLowerCase();
  if (/audio|electronic/.test(category)) return 0;
  if (/footwear/.test(category)) return 1;
  if (/home|lighting/.test(category)) return 2;
  if (/beauty/.test(category)) return 3;
  if (/sport/.test(category)) return 4;
  if (/grocery/.test(category)) return 5;
  if (/fashion|apparel/.test(category)) return 7;
  return 6;
}
export function productGalleryImages(product: Pick<Product, 'name' | 'media' | 'skus'>) {
  const images = [
    ...product.media.map((item) => ({ id: item.id, src: item.src, alt: item.alt || product.name })),
    ...product.skus.flatMap((sku) =>
      sku.image ? [{ id: 'sku-image-' + sku.id, src: sku.image, alt: product.name + ' ' + sku.code }] : [],
    ),
  ];
  return images.filter((item, index) => images.findIndex((candidate) => candidate.src === item.src) === index);
}
export const csvCell = (value: unknown) => {
  const text = String(value ?? '').replaceAll('"', '""');
  return /^[=+\-@\t\r]/.test(text) ? '"\t' + text + '"' : '"' + text + '"';
};
export function downloadCsv(name: string, headers: string[], rows: unknown[][]) {
  const content =
    '\ufeff' + [headers, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  URL.revokeObjectURL(url);
}
export function blankProduct(): ProductInput {
  return {
    name: '',
    slug: '',
    code: '',
    shortDescription: '',
    description: '',
    type: 'simple',
    sellerId: null,
    categoryId: '',
    brandId: null,
    tags: [],
    media: [],
    videoUrl: '',
    attributeValues: {},
    variantAttributeIds: [],
    approval: 'not-submitted',
    publication: 'draft',
    featured: false,
    visibility: 'public',
    rejectionReason: '',
    scheduledAt: '',
    metaTitle: '',
    metaDescription: '',
    seoSlug: '',
    socialImage: null,
    physical: true,
    weightGrams: null,
    dimensionsMm: null,
    fragile: false,
    shippingClass: 'standard',
    handlingDays: 2,
    freeShipping: false,
    returnEligible: true,
    returnDays: 7,
    replacementEligible: true,
    replacementDays: 7,
    refundEligible: true,
    cancellationEligible: true,
    warrantyType: '',
    warrantyDuration: '',
    warranty: '',
    taxClass: 'standard',
    taxInclusive: true,
    hsn: '',
    skus: [
      {
        code: '',
        barcode: '',
        combination: {},
        costMinor: null,
        mrpMinor: 0,
        sellingMinor: 0,
        currency: 'INR',
        image: null,
        active: true,
        trackInventory: true,
        lowStockThreshold: 5,
        backorder: false,
        weightGrams: null,
        dimensionsMm: null,
        openingStock: 0,
      },
    ],
  };
}
export const makeProductSlug = makeSlug;
export const productPrice = (item: Product) =>
  item.minSellingMinor === item.maxSellingMinor
    ? inr(item.minSellingMinor)
    : inr(item.minSellingMinor) + ' – ' + inr(item.maxSellingMinor);
