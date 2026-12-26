import { hasOrderReferences } from './order-store';
import { readCategories } from './categories';
import { seedBrandRecords } from './brands';
import { readBrandSnapshot } from './brand-storage';
import { readAttributeState, categoryConfiguration } from './attributes';
import { validateProductField } from '@/modules/admin/attributes/utils/domain';
import { productSellers } from '@/modules/admin/products/constants';
import {
  sellerAccountExists,
  sellerCanAcceptCatalogWork,
  sellerOptions,
} from '@/mocks/data/sellers';
import { productSchema } from '@/modules/admin/products/schemas';
import type {
  ApprovalEvent,
  Product,
  ProductAction,
  ProductFilters,
  ProductInput,
  ProductRecord,
  ProductSummary,
  Sku,
  StockRecord,
} from '@/modules/admin/products/types';
import { demoCatalog, mediaFor, seedArt, upgradeProductPhotos } from './products-demo';
import type { CategoryRecord } from '@/modules/admin/categories/types';
import type { Brand } from '@/modules/admin/brands/types';

const storageKey = 'commerce-admin-products-v1';
export class ProductRuleError extends Error {
  constructor(
    message: string,
    public status = 400,
    public field?: string,
  ) {
    super(message);
    this.name = 'ProductRuleError';
  }
}
type State = {
  products: ProductRecord[];
  skus: Sku[];
  stock: StockRecord[];
  history: Record<string, ApprovalEvent[]>;
  /** Set once the 500 extra demo products were added, so deleting them stays final. */
  demoCatalog?: boolean;
};
const stamp = '2026-11-20T10:00:00.000Z';
const cats = readCategories();
const cat = (name: string) => cats.find((item) => item.name === name)?.id ?? cats[0].id;
const brands = seedBrandRecords();
const brand = (slug: string) => brands.find((item) => item.slug === slug)?.id ?? null;

function seed(): State {
  const rows: {
    id: string;
    name: string;
    category: string;
    brandId: string | null;
    seller: string | null;
    type?: 'simple' | 'variable';
    approval: ProductRecord['approval'];
    publication: ProductRecord['publication'];
    featured?: boolean;
    sku: string;
    price: number;
    mrp?: number;
    stock: number;
  }[] = [
    {
      id: 'product-studio-headphones',
      name: 'Studio Wireless Headphones',
      category: 'Audio',
      brandId: brand('acoustic-vale'),
      seller: 'seller-techorbit',
      approval: 'approved',
      publication: 'published',
      featured: true,
      sku: 'EL-1042',
      price: 349900,
      mrp: 399900,
      stock: 34,
    },
    {
      id: 'product-stride-sneakers',
      name: 'Stride Everyday Sneakers',
      category: 'Footwear',
      brandId: brand('thread-tandem'),
      seller: 'seller-urban-thread',
      approval: 'pending-review',
      publication: 'draft',
      sku: 'FA-2063',
      price: 219900,
      mrp: 269900,
      stock: 8,
    },
    {
      id: 'product-terra-lamp',
      name: 'Terra Table Lamp',
      category: 'Lighting',
      brandId: brand('ember-dwelling'),
      seller: null,
      approval: 'approved',
      publication: 'published',
      sku: 'HL-3021',
      price: 159900,
      stock: 18,
    },
    {
      id: 'product-glow-serum',
      name: 'Glow Barrier Serum',
      category: 'Skincare',
      brandId: brand('petal-current'),
      seller: 'seller-pure-ritual',
      approval: 'rejected',
      publication: 'draft',
      sku: 'BE-4055',
      price: 89900,
      stock: 0,
    },
    {
      id: 'product-form-yoga-mat',
      name: 'Form Grip Yoga Mat',
      category: 'Yoga',
      brandId: brand('pace-orbit'),
      seller: 'seller-motion-studio',
      approval: 'approved',
      publication: 'unpublished',
      sku: 'SP-5072',
      price: 119900,
      stock: 3,
    },
    {
      id: 'product-harvest-coffee',
      name: 'Harvest Blend Coffee',
      category: 'Coffee & Tea',
      brandId: brand('roast-terrace'),
      seller: 'seller-daily-pantry',
      approval: 'under-review',
      publication: 'draft',
      sku: 'GR-6084',
      price: 59900,
      stock: 58,
    },
    {
      id: 'product-axis-watch',
      name: 'Axis Watch',
      category: 'Wearables',
      brandId: brand('lumen-drift'),
      seller: null,
      approval: 'approved',
      publication: 'archived',
      sku: 'EL-1091',
      price: 499900,
      stock: 0,
    },
    {
      id: 'product-canvas-tote',
      name: 'Canvas Market Tote',
      category: 'Accessories',
      brandId: brand('thread-tandem'),
      seller: 'seller-urban-thread',
      approval: 'not-submitted',
      publication: 'draft',
      sku: 'FA-2093',
      price: 74900,
      stock: 20,
    },
    {
      id: 'product-flow-bottle',
      name: 'Flow Insulated Bottle',
      category: 'Hydration',
      brandId: brand('pace-orbit'),
      seller: 'seller-motion-studio',
      approval: 'approved',
      publication: 'published',
      sku: 'SP-5095',
      price: 129900,
      stock: 12,
    },
  ];
  const products: ProductRecord[] = [];
  const skus: Sku[] = [];
  const stock: StockRecord[] = [];
  for (const [index, row] of rows.entries()) {
    const productId = row.id,
      skuId = 'sku-' + row.sku.toLowerCase();
    products.push({
      id: productId,
      name: row.name,
      slug: row.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, ''),
      code: row.sku,
      shortDescription: 'Thoughtfully designed for everyday use.',
      description: row.name + ' brings together reliable quality and considered details.',
      type: row.type ?? 'simple',
      sellerId: row.seller,
      categoryId: cat(row.category),
      brandId: row.brandId,
      tags: ['bestseller'],
      media: [],
      videoUrl: '',
      attributeValues: {},
      variantAttributeIds: [],
      skuIds: [skuId],
      approval: row.approval,
      publication: row.publication,
      featured: Boolean(row.featured),
      visibility: 'public',
      rejectionReason:
        row.approval === 'rejected'
          ? 'Please provide clearer product specifications and care information.'
          : '',
      scheduledAt: '',
      createdBy: row.seller ? 'seller' : 'Super Admin',
      createdAt: new Date(Date.parse(stamp) - index * 86400000 * 7).toISOString(),
      updatedAt: stamp,
      publishedAt: row.publication === 'published' ? stamp : null,
      metaTitle: row.name,
      metaDescription: row.name + ' available from the marketplace.',
      seoSlug: row.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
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
    });
    skus.push({
      id: skuId,
      productId,
      code: row.sku,
      barcode: '',
      combination: {},
      costMinor: null,
      mrpMinor: row.mrp ?? row.price,
      sellingMinor: row.price,
      currency: 'INR',
      image: null,
      active: true,
      trackInventory: true,
      lowStockThreshold: 10,
      backorder: false,
      weightGrams: null,
      dimensionsMm: null,
      createdAt: stamp,
      updatedAt: stamp,
    });
    stock.push({ skuId, quantity: row.stock, location: 'Central demo store', updatedAt: stamp });
  }
  const variableId = 'product-classic-cotton-tee';
  const size = ['size', 'size-xs', 'size-s', 'size-m', 'size-l'].map((id) => id);
  const color = ['color', 'color-black', 'color-white'].map((id) => id);
  const attrState = readAttributeState();
  const findId = (pattern: RegExp) =>
    attrState.attributes.find((a) => pattern.test(a.name) || pattern.test(a.id))?.id;
  const sizeAttr = findId(/^size$/i),
    colorAttr = findId(/^color$/i);
  const sizes = attrState.values
    .filter((v) => v.attributeId === sizeAttr && ['S', 'M', 'L', 'XL'].includes(v.label))
    .slice(0, 4);
  const colors = attrState.values
    .filter((v) => v.attributeId === colorAttr && ['Black', 'White'].includes(v.label))
    .slice(0, 2);
  const variableSkus: Sku[] = [];
  if (sizeAttr && colorAttr && sizes.length >= 2 && colors.length >= 2) {
    for (const c of colors)
      for (const s of sizes) {
        const code = 'CT-' + c.label.slice(0, 1).toUpperCase() + '-' + s.label.toUpperCase();
        const id = 'sku-' + code.toLowerCase();
        variableSkus.push({
          id,
          productId: variableId,
          code,
          barcode: '',
          combination: { [sizeAttr]: s.id, [colorAttr]: c.id },
          costMinor: 79900,
          mrpMinor: 199900,
          sellingMinor: 149900,
          currency: 'INR',
          image: null,
          active: true,
          trackInventory: true,
          lowStockThreshold: 5,
          backorder: false,
          weightGrams: 280,
          dimensionsMm: null,
          createdAt: stamp,
          updatedAt: stamp,
        });
        stock.push({ skuId: id, quantity: 12, location: 'Central demo store', updatedAt: stamp });
      }
    products.push({
      id: variableId,
      name: 'Classic Cotton T-Shirt',
      slug: 'classic-cotton-t-shirt',
      code: 'CT-001',
      shortDescription: 'Soft everyday cotton tee.',
      description: 'A versatile cotton T-shirt in core colors and sizes.',
      type: 'variable',
      sellerId: 'seller-urban-thread',
      categoryId: cat('Fashion'),
      brandId: brand('thread-tandem'),
      tags: ['cotton', 'basics'],
      media: [],
      videoUrl: '',
      attributeValues: {},
      variantAttributeIds: [colorAttr, sizeAttr],
      skuIds: variableSkus.map((sku) => sku.id),
      approval: 'approved',
      publication: 'published',
      featured: true,
      visibility: 'public',
      rejectionReason: '',
      scheduledAt: '',
      createdBy: 'Super Admin',
      createdAt: stamp,
      updatedAt: stamp,
      publishedAt: stamp,
      metaTitle: 'Classic Cotton T-Shirt',
      metaDescription: 'Soft cotton T-shirt in multiple sizes and colors.',
      seoSlug: 'classic-cotton-t-shirt',
      socialImage: null,
      physical: true,
      weightGrams: 280,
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
    });
    skus.push(...variableSkus);
  }
  void size;
  void color;
  return withDemoCatalog({ products, skus, stock, history: {} });
}
/** Adds the extra demo products once and gives the first demo products a picture. */
function withDemoCatalog(state: State): State {
  const known = new Set(state.products.map((item) => item.id));
  const extra = demoCatalog(
    (id) => cats.find((item) => item.id === id)?.id,
    (slug) => brand(slug),
  );
  const fresh = extra.products.filter((item) => !known.has(item.id));
  const skuIds = new Set(fresh.flatMap((item) => item.skuIds));
  state.products.push(...fresh);
  state.skus.push(...extra.skus.filter((item) => skuIds.has(item.id)));
  state.stock.push(...extra.stock.filter((item) => skuIds.has(item.skuId)));
  for (const product of state.products) {
    const art = seedArt[product.id];
    if (art && !product.media.length) product.media = mediaFor(product.id, product.name, art);
  }
  state.demoCatalog = true;
  return state;
}
function read(): State {
  try {
    const stored = localStorage.getItem(storageKey);
    if (stored) {
      const state = JSON.parse(stored) as State;
      let migrated = false;
      state.products = state.products.map((product) => {
        const record = product as ProductRecord & Record<string, unknown>;
        if (upgradeProductPhotos(product) || record.weightGrams === undefined) migrated = true;
        return {
          ...product,
          weightGrams: (record.weightGrams as number | null | undefined) ?? null,
          dimensionsMm: (record.dimensionsMm as ProductRecord['dimensionsMm'] | undefined) ?? null,
          replacementDays: (record.replacementDays as number | undefined) ?? 7,
          refundEligible: (record.refundEligible as boolean | undefined) ?? true,
          cancellationEligible: (record.cancellationEligible as boolean | undefined) ?? true,
          warrantyType: (record.warrantyType as string | undefined) ?? '',
          warrantyDuration: (record.warrantyDuration as string | undefined) ?? '',
        };
      });
      if (!state.demoCatalog) {
        withDemoCatalog(state);
        migrated = true;
      }
      if (migrated) write(state);
      return state;
    }
  } catch {
    /* malformed browser state is replaced with seed data */
  }
  const value = seed();
  write(value);
  return value;
}
function write(value: State) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(value));
  } catch {
    throw new ProductRuleError(
      'Product changes could not be saved. Browser storage may be full; use smaller images or remove older mock records.',
      507,
    );
  }
}
export function readProductState() {
  return read();
}
const stockStatus = (quantity: number, threshold: number): Product['stockStatus'] =>
  quantity <= 0 ? 'out-of-stock' : quantity <= threshold ? 'low-stock' : 'in-stock';
function enrich(
  state: State,
  record: ProductRecord,
  categoryRecords: CategoryRecord[],
  brandRecords: Brand[],
  inventoryQuantities = inventoryQuantitiesBySku(),
  sellers = sellerOptions(),
): Product {
  const skus = state.skus
    .filter((item) => record.skuIds.includes(item.id))
    .map((sku) => ({
      ...sku,
      stockQuantity:
        inventoryQuantities.get(sku.id) ??
        state.stock.find((entry) => entry.skuId === sku.id)?.quantity ??
        0,
    }));
  const quantities = skus.map((sku) => sku.stockQuantity ?? 0);
  const totalStock = quantities.reduce((sum, value) => sum + value, 0);
  const threshold = skus.reduce((sum, sku) => sum + sku.lowStockThreshold, 0);
  const category = categoryRecords.find((item) => item.id === record.categoryId);
  const brand = brandRecords.find((item) => item.id === record.brandId);
  const seller =
    sellers.find((item) => item.id === record.sellerId) ??
    productSellers.find((item) => item.id === record.sellerId);
  return {
    ...record,
    skus,
    totalStock,
    availableStock: skus.reduce((sum, sku, index) => sum + (sku.active ? quantities[index] : 0), 0),
    variantCount: skus.length,
    minSellingMinor: Math.min(...skus.map((sku) => sku.sellingMinor)),
    maxSellingMinor: Math.max(...skus.map((sku) => sku.sellingMinor)),
    stockStatus: stockStatus(totalStock, threshold),
    categoryName: category?.name ?? 'Unknown category',
    brandName: brand?.name ?? 'Unbranded',
    sellerName: seller?.name ?? 'Platform',
    sellerStore: seller?.store ?? 'Platform store',
  };
}
function inventoryQuantitiesBySku() {
  const result = new Map<string, number>();
  try {
    const raw = localStorage.getItem('commerce-admin-inventory-v1');
    if (!raw) return result;
    const parsed = JSON.parse(raw) as {
      records?: { skuId?: string; onHand?: number; reserved?: number; unavailable?: number }[];
    };
    for (const record of parsed.records ?? []) {
      if (!record.skuId) continue;
      const available = Math.max(
        0,
        (record.onHand ?? 0) - (record.reserved ?? 0) - (record.unavailable ?? 0),
      );
      result.set(record.skuId, (result.get(record.skuId) ?? 0) + available);
    }
  } catch {
    // The catalog falls back to its legacy stock snapshot until inventory data is readable.
  }
  return result;
}
function hasInventoryDependencies(skuIds: string[]) {
  if (hasOrderReferences(skuIds)) return true;
  try {
    const raw = localStorage.getItem('commerce-admin-inventory-v1');
    if (!raw) return false;
    const parsed = JSON.parse(raw) as {
      records?: { skuId?: string; onHand?: number; reserved?: number; unavailable?: number }[];
      movements?: { skuId?: string }[];
      reservations?: { skuId?: string; status?: string }[];
    };
    return skuIds.some(
      (skuId) =>
        (parsed.records ?? []).some(
          (item) =>
            item.skuId === skuId &&
            ((item.onHand ?? 0) > 0 || (item.reserved ?? 0) > 0 || (item.unavailable ?? 0) > 0),
        ) ||
        (parsed.movements ?? []).some((item) => item.skuId === skuId) ||
        (parsed.reservations ?? []).some(
          (item) =>
            item.skuId === skuId && ['active', 'partially-fulfilled'].includes(item.status ?? ''),
        ),
    );
  } catch {
    return false;
  }
}
export function allProducts() {
  const state = read(),
    categoryRecords = readCategories(),
    brandRecords = (readBrandSnapshot() ?? seedBrandRecords()) as unknown as Brand[],
    quantities = inventoryQuantitiesBySku(),
    sellers = sellerOptions();
  return state.products.map((record) =>
    enrich(state, record, categoryRecords, brandRecords, quantities, sellers),
  );
}
export function listProducts(filters: ProductFilters) {
  let items = allProducts();
  const search = filters.search.trim().toLowerCase();
  if (search)
    items = items.filter((product) =>
      [product.name, product.slug, product.code, ...product.skus.map((sku) => sku.code)].some(
        (value) => value.toLowerCase().includes(search),
      ),
    );
  if (filters.category) items = items.filter((item) => item.categoryId === filters.category);
  if (filters.brand) items = items.filter((item) => item.brandId === filters.brand);
  if (filters.seller)
    items = items.filter((item) =>
      filters.seller === 'platform' ? !item.sellerId : item.sellerId === filters.seller,
    );
  if (filters.type !== 'all') items = items.filter((item) => item.type === filters.type);
  if (filters.publication !== 'all')
    items = items.filter((item) => item.publication === filters.publication);
  if (filters.approval !== 'all')
    items = items.filter((item) => item.approval === filters.approval);
  if (filters.stock !== 'all') items = items.filter((item) => item.stockStatus === filters.stock);
  if (filters.featured !== 'all')
    items = items.filter((item) => item.featured === (filters.featured === 'yes'));
  if (filters.minPrice)
    items = items.filter(
      (item) => item.minSellingMinor >= Math.round(Number(filters.minPrice) * 100),
    );
  if (filters.maxPrice)
    items = items.filter(
      (item) => item.maxSellingMinor <= Math.round(Number(filters.maxPrice) * 100),
    );
  if (filters.updatedFrom)
    items = items.filter((item) => item.updatedAt.slice(0, 10) >= filters.updatedFrom);
  if (filters.updatedTo)
    items = items.filter((item) => item.updatedAt.slice(0, 10) <= filters.updatedTo);
  const sign = filters.direction === 'asc' ? 1 : -1;
  items.sort((a, b) => {
    const sortValue = (product: Product) => {
      switch (filters.sort) {
        case 'price':
          return product.minSellingMinor;
        case 'stock':
          return product.totalStock;
        case 'code':
          return product.code;
        case 'category':
          return product.categoryName;
        case 'brand':
          return product.brandName;
        case 'seller':
          return product.sellerStore;
        case 'type':
          return product.type;
        case 'approval':
          return product.approval;
        case 'publication':
          return product.publication;
        case 'featured':
          return Number(product.featured);
        case 'updatedAt':
          return product.updatedAt;
        case 'name':
          return product.name;
      }
    };
    const av = sortValue(a);
    const bv = sortValue(b);
    return (
      (typeof av === 'number' && typeof bv === 'number'
        ? av - bv
        : String(av).localeCompare(String(bv))) * sign
    );
  });
  const total = items.length,
    page = Math.max(1, filters.page),
    pageSize = Math.min(100, Math.max(1, filters.pageSize));
  return { items: items.slice((page - 1) * pageSize, page * pageSize), total, page, pageSize };
}
export function productSummary(): ProductSummary {
  const all = allProducts();
  return {
    total: all.length,
    published: all.filter((p) => p.publication === 'published').length,
    draft: all.filter((p) => p.publication === 'draft').length,
    pending: all.filter((p) => p.approval === 'pending-review' || p.approval === 'under-review')
      .length,
    underReview: all.filter((p) => p.approval === 'under-review').length,
    approved: all.filter((p) => p.approval === 'approved').length,
    rejected: all.filter((p) => p.approval === 'rejected').length,
    outOfStock: all.filter((p) => p.stockStatus === 'out-of-stock').length,
    lowStock: all.filter((p) => p.stockStatus === 'low-stock').length,
    featured: all.filter((p) => p.featured).length,
  };
}
export function getProduct(id: string) {
  const state = read(),
    record = state.products.find((item) => item.id === id);
  if (!record) throw new ProductRuleError('Product not found.', 404);
  return {
    product: enrich(
      state,
      record,
      readCategories(),
      (readBrandSnapshot() ?? seedBrandRecords()) as unknown as Brand[],
    ),
    history: state.history[id] ?? [],
  };
}
function slugify(value: string) {
  return value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}
export function saveProduct(input: ProductInput, id?: string) {
  const parsed = productSchema.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new ProductRuleError(issue.message, 400, issue.path.join('.'));
  }
  const value = parsed.data;
  const state = read();
  const existing = id ? state.products.find((item) => item.id === id) : undefined;
  if (id && !existing) throw new ProductRuleError('Product not found.', 404);
  const slug = slugify(value.slug),
    code = value.code.trim().toUpperCase();
  if (state.products.some((item) => item.id !== id && item.slug.toLowerCase() === slug))
    throw new ProductRuleError('Product slug is already in use.', 409, 'slug');
  if (
    state.products.some((item) => item.id !== id && item.code.toLowerCase() === code.toLowerCase())
  )
    throw new ProductRuleError('Product code is already in use.', 409, 'code');
  const category = readCategories().find((item) => item.id === value.categoryId);
  if (!category)
    throw new ProductRuleError('Selected category no longer exists.', 400, 'categoryId');
  if (!category.active && (!existing || existing.categoryId !== category.id))
    throw new ProductRuleError('Choose an active category for a new product.', 400, 'categoryId');
  const brand = value.brandId
    ? (readBrandSnapshot() ?? seedBrandRecords()).find((item) => item.id === value.brandId)
    : undefined;
  const brandChanged = Boolean(existing && existing.brandId !== value.brandId);
  const categoryChanged = Boolean(existing && existing.categoryId !== value.categoryId);
  const needsBrandAssignmentValidation = !existing || brandChanged || categoryChanged;
  if (
    value.brandId &&
    (!brand ||
      (needsBrandAssignmentValidation &&
        (!brand.active || !brand.categoryIds.includes(value.categoryId))))
  )
    throw new ProductRuleError(
      'Choose an active brand associated with the selected category.',
      400,
      'brandId',
    );
  if (value.sellerId && !sellerAccountExists(value.sellerId))
    throw new ProductRuleError('Selected seller does not exist.', 400, 'sellerId');
  if (
    value.sellerId &&
    existing?.sellerId !== value.sellerId &&
    !sellerCanAcceptCatalogWork(value.sellerId)
  )
    throw new ProductRuleError(
      'Only active, verified sellers can receive new product assignments.',
      409,
      'sellerId',
    );
  const effective = categoryConfiguration(readAttributeState(), value.categoryId).effective;
  for (const item of effective) {
    const configured = value.attributeValues[item.attribute.id] ?? '';
    const validation = validateProductField(
      item.attribute,
      configured as import('@/modules/admin/attributes/types').ProductFieldValue,
      item.flags.required,
      item.values.filter(
        (option) => !item.valueRestriction || item.valueRestriction.includes(option.id),
      ),
    );
    if (validation)
      throw new ProductRuleError(
        item.attribute.name + ': ' + validation,
        400,
        'attributeValues.' + item.attribute.id,
      );
  }
  const variantAttributes = new Set(value.variantAttributeIds);
  if (value.type === 'variable') {
    if (
      !variantAttributes.size ||
      [...variantAttributes].some(
        (attributeId) =>
          !effective.some(
            (item) =>
              item.attribute.id === attributeId &&
              item.flags.variant &&
              item.values.some(
                (option) =>
                  option.active &&
                  (!item.valueRestriction || item.valueRestriction.includes(option.id)),
              ),
          ),
      )
    )
      throw new ProductRuleError(
        'Variable products need eligible mapped attributes with selectable values.',
        400,
        'variantAttributeIds',
      );
    const combinations = new Set<string>();
    for (const sku of value.skus) {
      const keys = Object.keys(sku.combination).sort();
      if (keys.length !== variantAttributes.size || keys.some((key) => !variantAttributes.has(key)))
        throw new ProductRuleError(
          'Every variant must define exactly the selected variant attributes.',
          400,
          'skus',
        );
      for (const [attributeId, valueId] of Object.entries(sku.combination)) {
        const definition = effective.find((item) => item.attribute.id === attributeId);
        if (
          !definition?.values.some(
            (option) =>
              option.id === valueId &&
              option.active &&
              (!definition.valueRestriction || definition.valueRestriction.includes(option.id)),
          )
        )
          throw new ProductRuleError(
            'A variant uses a value that is not allowed for this category.',
            400,
            'skus',
          );
      }
      const signature = JSON.stringify(Object.entries(sku.combination).sort());
      if (combinations.has(signature))
        throw new ProductRuleError('Variant combinations must be unique.', 409, 'skus');
      combinations.add(signature);
    }
  }
  const now = new Date().toISOString(),
    productId = id ?? 'product-' + crypto.randomUUID();
  const submittedMaterialChange = Boolean(
    existing?.sellerId &&
    existing.approval === 'approved' &&
    (existing.name !== value.name ||
      existing.categoryId !== value.categoryId ||
      existing.brandId !== value.brandId ||
      JSON.stringify(existing.attributeValues) !== JSON.stringify(value.attributeValues) ||
      existing.description !== value.description),
  );
  const nextApproval = submittedMaterialChange ? 'not-submitted' : value.approval;
  const nextPublication = submittedMaterialChange ? 'unpublished' : value.publication;
  if (existing) {
    const removedWithStock = state.skus.filter(
      (sku) =>
        sku.productId === productId &&
        !value.skus.some(
          (item) =>
            item.skuId === sku.id || item.code.trim().toLowerCase() === sku.code.toLowerCase(),
        ) &&
        (state.stock.some((stock) => stock.skuId === sku.id && stock.quantity > 0) ||
          hasInventoryDependencies([sku.id])),
    );
    if (removedWithStock.length)
      throw new ProductRuleError(
        'A SKU with stock or order history cannot be removed. Deactivate it or move stock through Inventory.',
        409,
        'skus',
      );
  }
  const skuCodes = new Set<string>();
  const barcodeValues = new Set<string>();
  const nextSkus: Sku[] = value.skus.map((item) => {
    const normalizedCode = item.code.trim().toLowerCase();
    if (skuCodes.has(normalizedCode))
      throw new ProductRuleError('SKU codes must be unique within a product.', 409, 'skus');
    skuCodes.add(normalizedCode);
    if (item.barcode && barcodeValues.has(item.barcode))
      throw new ProductRuleError('Barcode values must be unique within a product.', 409, 'skus');
    if (item.barcode) barcodeValues.add(item.barcode);
    const old =
      state.skus.find((sku) => sku.id === item.skuId) ??
      state.skus.find(
        (sku) => sku.productId === productId && sku.code.toLowerCase() === normalizedCode,
      );
    const skuId = old?.id ?? 'sku-' + crypto.randomUUID();
    if (
      state.skus.some(
        (sku) =>
          sku.productId !== productId && sku.code.toLowerCase() === item.code.trim().toLowerCase(),
      )
    )
      throw new ProductRuleError('SKU code is already used by another product.', 409, 'skus');
    if (
      item.barcode &&
      state.skus.some((sku) => sku.id !== old?.id && sku.barcode === item.barcode)
    )
      throw new ProductRuleError('Barcode is already in use.', 409, 'skus');
    if (!old)
      state.stock.push({
        skuId,
        quantity: item.openingStock,
        location: 'Central demo store',
        updatedAt: now,
      });
    const skuFields = Object.fromEntries(
      Object.entries(item).filter(([key]) => key !== 'skuId' && key !== 'openingStock'),
    ) as Omit<typeof item, 'skuId' | 'openingStock'>;
    return {
      ...skuFields,
      id: skuId,
      productId,
      code: item.code.trim().toUpperCase(),
      createdAt: old?.createdAt ?? now,
      updatedAt: now,
    };
  });
  const keptSkuIds = new Set(nextSkus.map((sku) => sku.id));
  state.skus = [
    ...state.skus.filter((sku) => sku.productId !== productId || keptSkuIds.has(sku.id)),
    ...nextSkus.filter((sku) => !state.skus.some((current) => current.id === sku.id)),
  ].map((sku) => nextSkus.find((next) => next.id === sku.id) ?? sku);
  const productFields = Object.fromEntries(
    Object.entries(value).filter(([key]) => key !== 'skus'),
  ) as Omit<ProductInput, 'skus'>;
  const attributeValues = Object.fromEntries(
    Object.entries(value.attributeValues).filter(([, field]) =>
      Array.isArray(field)
        ? field.length > 0
        : typeof field === 'string'
          ? field.trim() !== ''
          : true,
    ),
  );
  const record: ProductRecord = {
    ...productFields,
    attributeValues,
    id: productId,
    code,
    slug,
    seoSlug: slugify(value.seoSlug || slug),
    skuIds: nextSkus.map((sku) => sku.id),
    createdBy: existing?.createdBy ?? (value.sellerId ? 'seller' : 'Super Admin'),
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
    publishedAt: nextPublication === 'published' ? (existing?.publishedAt ?? now) : null,
    approval: nextApproval,
    publication: nextPublication,
  };
  if (submittedMaterialChange) record.rejectionReason = '';
  if (existing) state.products = state.products.map((item) => (item.id === id ? record : item));
  else state.products.unshift(record);
  if (submittedMaterialChange)
    addHistory(state, productId, 'Material edit requires resubmission', 'Super Admin', '');
  write(state);
  return enrich(
    state,
    record,
    readCategories(),
    (readBrandSnapshot() ?? seedBrandRecords()) as unknown as Brand[],
  );
}
function addHistory(state: State, id: string, action: string, actor: string, reason: string) {
  const event = {
    id: 'event-' + crypto.randomUUID(),
    action,
    actor,
    reason,
    at: new Date().toISOString(),
  };
  state.history[id] = [...(state.history[id] ?? []), event];
}
export function actOnProduct(id: string, action: ProductAction, reason = '') {
  const state = read(),
    product = state.products.find((item) => item.id === id);
  if (!product) throw new ProductRuleError('Product not found.', 404);
  if (action === 'delete') {
    if (product.publication === 'published')
      throw new ProductRuleError(
        'Unpublish or archive a published product before deleting it.',
        409,
      );
    if (
      product.skuIds.some(
        (skuId) =>
          state.stock.some((stock) => stock.skuId === skuId && stock.quantity > 0) ||
          hasInventoryDependencies([skuId]),
      )
    )
      throw new ProductRuleError(
        'Products with stock or order history cannot be deleted. Archive the product and manage stock through Inventory.',
        409,
      );
    state.products = state.products.filter((item) => item.id !== id);
    state.skus = state.skus.filter((sku) => sku.productId !== id);
    state.stock = state.stock.filter((item) => !product.skuIds.includes(item.skuId));
    delete state.history[id];
    write(state);
    return { count: 1 };
  }
  if (action === 'reject' || action === 'request-changes') {
    if (!reason.trim()) throw new ProductRuleError('A review reason is required.', 400, 'reason');
    product.approval = 'rejected';
    product.rejectionReason = reason.trim();
  } else if (action === 'review') product.approval = 'under-review';
  else if (action === 'submit') {
    if (product.sellerId && !sellerCanAcceptCatalogWork(product.sellerId))
      throw new ProductRuleError('Only active, verified sellers can submit new products.', 409);
    product.approval = 'pending-review';
    product.rejectionReason = '';
  } else if (action === 'approve') {
    product.approval = 'approved';
    product.rejectionReason = '';
  } else if (action === 'publish') {
    if (product.sellerId && product.approval !== 'approved')
      throw new ProductRuleError('Approve seller products before publishing.', 409);
    if (product.sellerId && !sellerCanAcceptCatalogWork(product.sellerId))
      throw new ProductRuleError('Only active, verified sellers can publish products.', 409);
    if (product.type === 'variable' && product.skuIds.length === 0)
      throw new ProductRuleError('Add purchasable variants before publishing.', 409);
    product.publication = 'published';
    product.publishedAt = new Date().toISOString();
  } else if (action === 'unpublish') product.publication = 'unpublished';
  else if (action === 'feature') product.featured = true;
  else if (action === 'unfeature') product.featured = false;
  else if (action === 'archive') product.publication = 'archived';
  product.updatedAt = new Date().toISOString();
  addHistory(state, id, action, 'Super Admin', reason);
  write(state);
  return { count: 1 };
}
export function bulkAction(ids: string[], action: ProductAction, reason = '') {
  const state = read();
  const products = ids.map((id) => state.products.find((item) => item.id === id));
  if (products.some((item) => !item))
    throw new ProductRuleError('One or more selected products no longer exist.', 404);
  for (const product of products as ProductRecord[]) {
    if (action === 'submit' && product.sellerId && !sellerCanAcceptCatalogWork(product.sellerId))
      throw new ProductRuleError(
        'Every seller must be active and verified before submitting new products.',
        409,
      );
    if (action === 'publish' && product.sellerId && product.approval !== 'approved')
      throw new ProductRuleError(
        'Every seller product must be approved before this bulk publish.',
        409,
      );
    if (action === 'publish' && product.sellerId && !sellerCanAcceptCatalogWork(product.sellerId))
      throw new ProductRuleError('Only active, verified sellers can publish products.', 409);
    if (
      action === 'delete' &&
      (product.publication === 'published' ||
        product.skuIds.some(
          (skuId) =>
            state.stock.some((stock) => stock.skuId === skuId && stock.quantity > 0) ||
            hasInventoryDependencies([skuId]),
        ))
    )
      throw new ProductRuleError(
        'Bulk delete includes a published, stocked or ordered product. Archive it or manage stock first.',
        409,
      );
    if ((action === 'reject' || action === 'request-changes') && !reason.trim())
      throw new ProductRuleError('A rejection reason is required.', 400, 'reason');
  }
  for (const product of products as ProductRecord[]) actOnProduct(product.id, action, reason);
  return { count: products.length };
}
export function duplicateProduct(id: string) {
  const state = read();
  const source = state.products.find((item) => item.id === id);
  if (!source) throw new ProductRuleError('Product not found.', 404);
  const sourceSkus = state.skus.filter((sku) => source.skuIds.includes(sku.id));
  const now = new Date().toISOString();
  const newId = 'product-' + crypto.randomUUID();
  const copyToken = crypto.randomUUID().slice(0, 8).toUpperCase();
  const newSkus = sourceSkus.map((sku) => ({
    ...sku,
    id: 'sku-' + crypto.randomUUID(),
    productId: newId,
    code: sku.code.slice(0, 54) + '-C' + copyToken,
    barcode: '',
    createdAt: now,
    updatedAt: now,
  }));
  const uniqueCode = source.code.slice(0, 53) + '-C' + copyToken;
  const record: ProductRecord = {
    ...source,
    id: newId,
    name: source.name + ' copy',
    slug: source.slug.slice(0, 48) + '-copy-' + copyToken.toLowerCase(),
    code: uniqueCode,
    skuIds: newSkus.map((sku) => sku.id),
    approval: 'not-submitted',
    publication: 'draft',
    featured: false,
    rejectionReason: '',
    scheduledAt: '',
    createdAt: now,
    updatedAt: now,
    publishedAt: null,
    createdBy: 'Super Admin',
    media: source.media.map((m) => ({ ...m, id: 'media-' + crypto.randomUUID() })),
  };
  state.products.unshift(record);
  state.skus.push(...newSkus);
  state.stock.push(
    ...newSkus.map((sku) => ({
      skuId: sku.id,
      quantity: 0,
      location: 'Central demo store',
      updatedAt: now,
    })),
  );
  write(state);
  return enrich(
    state,
    record,
    readCategories(),
    (readBrandSnapshot() ?? seedBrandRecords()) as unknown as Brand[],
  );
}
export function exportProducts(filters: ProductFilters) {
  const first = listProducts({ ...filters, page: 1, pageSize: 100 });
  const pages = Math.ceil(first.total / first.pageSize);
  return [
    ...first.items,
    ...Array.from(
      { length: Math.max(0, pages - 1) },
      (_, index) => listProducts({ ...filters, page: index + 2, pageSize: 100 }).items,
    ).flat(),
  ];
}
export function validateProductBatch(inputs: unknown[]) {
  const before = localStorage.getItem(storageKey);
  const errors: { row: number; message: string }[] = [];
  inputs.forEach((input, index) => {
    try {
      saveProduct(input as ProductInput);
    } catch (error) {
      errors.push({
        row: index + 1,
        message: error instanceof Error ? error.message : 'Invalid product.',
      });
    }
  });
  if (before === null) localStorage.removeItem(storageKey);
  else localStorage.setItem(storageKey, before);
  return errors;
}
export function productActivity() {
  return allProducts()
    .slice(0, 8)
    .map((item) => ({
      id: item.id,
      title: 'Product updated',
      description: item.name + ' · ' + item.publication,
      at: item.updatedAt,
    }));
}
