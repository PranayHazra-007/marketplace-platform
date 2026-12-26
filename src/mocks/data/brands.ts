import { brandSchema } from '@/modules/admin/brands/schemas/brand';
import { makeSlug } from '@/lib/slug';
import type {
  Brand,
  BrandActionRequest,
  BrandInput,
  BrandRecord,
} from '@/modules/admin/brands/types';
import {
  initialBrand,
  isBrandAssignable,
  isBrandStorefrontFeatured,
} from '@/modules/admin/brands/utils/brands';
import { products, sellers } from './catalog';
import { readCategories } from './categories';
import { accessBrandRecords } from './brand-storage';
import { readPersistedProductRecords } from './product-read';

const seeds = [
  [
    'acoustic-vale',
    'Acoustic Vale',
    'ACV',
    'India',
    ['electronics', 'electronics--audio'],
    true,
    true,
  ],
  [
    'lumen-drift',
    'Lumen Drift',
    'LMD',
    'Japan',
    ['electronics', 'electronics--wearables'],
    true,
    false,
  ],
  [
    'thread-tandem',
    'Thread Tandem',
    'TTD',
    'India',
    ['fashion', 'fashion--accessories', 'fashion--men--footwear'],
    true,
    true,
  ],
  ['field-stitch', 'Field Stitch', 'FST', 'Portugal', ['fashion'], true, false],
  [
    'ember-dwelling',
    'Ember Dwelling',
    'EMD',
    'Denmark',
    ['home-living', 'home-living--lighting'],
    true,
    true,
  ],
  ['still-willow', 'Still Willow', 'STW', 'Sweden', ['home-living'], false, false],
  [
    'petal-current',
    'Petal Current',
    'PTC',
    'South Korea',
    ['beauty-personal-care', 'beauty-personal-care--skincare'],
    true,
    true,
  ],
  ['vernal-mist', 'Vernal Mist', 'VNM', 'France', ['beauty-personal-care'], false, true],
  [
    'pace-orbit',
    'Pace Orbit',
    'PAO',
    'India',
    ['sports', 'sports--yoga', 'sports--hydration'],
    true,
    false,
  ],
  ['summit-weft', 'Summit Weft', 'SMW', 'Canada', ['sports'], true, false],
  [
    'roast-terrace',
    'Roast Terrace',
    'RST',
    'India',
    ['grocery', 'grocery--coffee-tea'],
    true,
    true,
  ],
  ['orchard-measure', 'Orchard Measure', 'ORM', 'New Zealand', ['grocery'], true, false],
  [
    'copper-brook',
    'Copper Brook',
    'CPB',
    'United Kingdom',
    ['home-living', 'grocery'],
    true,
    false,
  ],
  ['everyday-meridian', 'Everyday Meridian', 'EVM', 'Vietnam', ['fashion', 'sports'], false, false],
] as const;

const brandBySku: Record<string, { brandId: string; active: boolean }> = {
  'EL-1042': { brandId: 'acoustic-vale', active: true },
  'EL-1091': { brandId: 'lumen-drift', active: true },
  'FA-2063': { brandId: 'thread-tandem', active: true },
  'FA-2093': { brandId: 'thread-tandem', active: true },
  'HL-3021': { brandId: 'ember-dwelling', active: true },
  'BE-4055': { brandId: 'petal-current', active: true },
  'SP-5072': { brandId: 'pace-orbit', active: true },
  'SP-5095': { brandId: 'pace-orbit', active: false },
  'GR-6084': { brandId: 'roast-terrace', active: true },
};

function seedBrands(): BrandRecord[] {
  const valid = new Set(readCategories().map(({ id }) => id));
  return seeds.map(([id, name, code, country, categories, active, featured], index) => {
    const createdAt = new Date(Date.UTC(2026, 4, 2 + index * 2, 9)).toISOString();
    return {
      ...initialBrand,
      id,
      name,
      slug: makeSlug(name),
      code,
      country,
      active,
      featured,
      categoryIds: categories.map((key) => 'cat-' + key).filter((key) => valid.has(key)),
      description: name + ' is a fictional marketplace brand based in ' + country + '.',
      displayOrder: (index + 1) * 10,
      createdAt,
      updatedAt: createdAt,
    };
  });
}

export const seedBrandRecords = () => seedBrands();

export class BrandRuleError extends Error {
  constructor(
    message: string,
    public status = 409,
    public field?: keyof BrandInput,
  ) {
    super(message);
  }
}

function getBrand<T extends BrandRecord>(records: T[], id: string) {
  const record = records.find((brand) => brand.id === id);
  if (!record) throw new BrandRuleError('This brand could not be found.', 404);
  return record;
}

function deriveBrands(records: BrandRecord[]): Brand[] {
  const categories = new Map(readCategories().map(({ id, name }) => [id, name]));
  const persisted = readPersistedProductRecords();
  const relationships = persisted
    ? persisted.flatMap((product) =>
        product.brandId
          ? [
              {
                brandId: product.brandId,
                active: product.publication === 'published',
                seller: product.sellerId,
              },
            ]
          : [],
      )
    : products.flatMap((product, index) => {
        const relation = brandBySku[product.sku];
        return relation ? [{ ...relation, seller: sellers[index]?.store }] : [];
      });
  return records.map((brand) => {
    const associations = brand.categoryIds.flatMap((id) => {
      const name = categories.get(id);
      return name === undefined ? [] : [{ id, name }];
    });
    const linked = relationships.filter((rel) => rel.brandId === brand.id);
    return {
      ...brand,
      categoryIds: associations.map(({ id }) => id),
      categories: associations,
      categoryNames: associations.map(({ name }) => name).join(', '),
      totalProducts: linked.length,
      activeProducts: linked.filter((rel) => rel.active).length,
      associatedSellers: new Set(linked.flatMap(({ seller }) => (seller ? [seller] : []))).size,
      assignable: isBrandAssignable(brand),
      storefrontFeatured: isBrandStorefrontFeatured(brand),
    };
  });
}

export const listBrands = () =>
  accessBrandRecords(seedBrands, (records) => ({ value: deriveBrands(records) }));
export const readBrand = (id: string) =>
  accessBrandRecords(seedBrands, (records) => ({ value: getBrand(deriveBrands(records), id) }));

export function saveBrand(input: unknown, id?: string) {
  return accessBrandRecords(
    seedBrands,
    (records) => {
      const current = id ? getBrand(records, id) : undefined;
      const parsed = brandSchema.safeParse(current ? { ...current, ...(input as object) } : input);
      if (!parsed.success) {
        const issue = parsed.error.issues[0];
        throw new BrandRuleError(issue.message, 400, issue.path[0] as keyof BrandInput);
      }
      const values = parsed.data;
      if (
        records.some(
          (record) => record.id !== id && record.name.toLowerCase() === values.name.toLowerCase(),
        )
      ) {
        throw new BrandRuleError('A brand with this name already exists.', 409, 'name');
      }
      if (records.some((record) => record.id !== id && record.slug === values.slug)) {
        throw new BrandRuleError('This brand slug is already in use.', 409, 'slug');
      }
      if (
        values.code &&
        records.some(
          (record) => record.id !== id && record.code.toLowerCase() === values.code.toLowerCase(),
        )
      ) {
        throw new BrandRuleError('This brand code is already in use.', 409, 'code');
      }
      const available = new Set(readCategories().map(({ id }) => id));
      if (values.categoryIds.some((key) => !available.has(key))) {
        throw new BrandRuleError(
          'One or more selected categories no longer exist. Review the category selection.',
          409,
          'categoryIds',
        );
      }
      const now = new Date().toISOString();
      const record: BrandRecord = {
        ...values,
        id: current?.id ?? crypto.randomUUID(),
        createdAt: current?.createdAt ?? now,
        updatedAt: now,
      };
      return {
        value: record,
        records: current
          ? records.map((item) => (item.id === id ? record : item))
          : [...records, record],
      };
    },
    'readwrite',
  );
}

export function applyBrandAction({ ids, action }: BrandActionRequest) {
  return accessBrandRecords(
    seedBrands,
    (records) => {
      const selection = new Set(ids);
      for (const id of selection) getBrand(records, id);
      if (action === 'delete') {
        const blocked = deriveBrands(records).filter(
          (brand) => selection.has(brand.id) && brand.totalProducts,
        );
        if (blocked.length) {
          throw new BrandRuleError(
            'Remove product assignments before deleting: ' +
              blocked.map((item) => item.name + ' (' + item.totalProducts + ')').join(', ') +
              '.',
          );
        }
        return {
          value: { count: selection.size },
          records: records.filter((record) => !selection.has(record.id)),
        };
      }
      const updatedAt = new Date().toISOString();
      const changes =
        action === 'activate' || action === 'deactivate'
          ? { active: action === 'activate' }
          : { featured: action === 'feature' };
      return {
        value: { count: selection.size },
        records: records.map((record) =>
          selection.has(record.id) ? { ...record, ...changes, updatedAt } : record,
        ),
      };
    },
    'readwrite',
  );
}
