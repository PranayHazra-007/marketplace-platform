import { categories, products } from './catalog';
import { readPersistedProductRecords } from './product-read';
import { maxCategoryDepth } from '@/modules/admin/categories/constants';
import { categoryRecordSchema } from '@/modules/admin/categories/schemas/category';
import { initialCategory, makeSlug } from '@/modules/admin/categories/utils/categories';
import type {
  Category,
  CategoryBulkRequest,
  CategoryIcon,
  CategoryInput,
  CategoryRecord,
} from '@/modules/admin/categories/types';

const storageKey = 'commerce-admin-categories-v1';
const stamp = '2026-07-01T08:30:00.000Z';
const icons: CategoryIcon[] = ['devices', 'shirt', 'home', 'beauty', 'sport', 'grocery'];
const branches: [root: number, path: string[]][] = [
  [0, ['Mobiles']],
  [0, ['Mobiles', 'Smartphones']],
  [0, ['Mobiles', 'Accessories']],
  [0, ['Computers']],
  [0, ['Computers', 'Laptops']],
  [0, ['Computers', 'Desktops']],
  [0, ['Televisions']],
  [0, ['Audio']],
  [0, ['Wearables']],
  [1, ['Men']],
  [1, ['Men', 'Clothing']],
  [1, ['Men', 'Footwear']],
  [1, ['Women']],
  [1, ['Kids']],
  [1, ['Accessories']],
  [2, ['Lighting']],
  [2, ['Home Décor']],
  [3, ['Skincare']],
  [3, ['Hair Care']],
  [4, ['Yoga']],
  [4, ['Hydration']],
  [5, ['Coffee & Tea']],
  [5, ['Pantry']],
];
const productCategoryBySku: Record<string, string> = {
  'EL-1042': 'electronics/audio',
  'FA-2063': 'fashion/men/footwear',
  'HL-3021': 'home-living/lighting',
  'BE-4055': 'beauty-personal-care/skincare',
  'SP-5072': 'sports/yoga',
  'GR-6084': 'grocery/coffee-tea',
  'EL-1091': 'electronics/wearables',
  'FA-2093': 'fashion/accessories',
  'SP-5095': 'sports/hydration',
};
const idFor = (path: string) => 'cat-' + path.replaceAll('/', '--');

function seedCategories(): CategoryRecord[] {
  const roots = categories.map((name, index) => ({
    ...initialCategory,
    id: idFor(makeSlug(name)),
    name,
    slug: makeSlug(name),
    description: 'Browse the ' + name.toLowerCase() + ' marketplace assortment.',
    icon: icons[index],
    displayOrder: (index + 1) * 10,
    featured: index < 3,
    createdAt: stamp,
    updatedAt: stamp,
  }));
  return [
    ...roots,
    ...branches
      .filter(([, path]) => path.length < maxCategoryDepth)
      .map(([root, path], index) => {
        const parts = [roots[root].slug, ...path.map(makeSlug)];
        return {
          ...initialCategory,
          id: idFor(parts.join('/')),
          name: path.at(-1)!,
          slug: parts.join('-'),
          parentId: idFor(parts.slice(0, -1).join('/')),
          icon: icons[root],
          displayOrder: (index + 1) * 10,
          active: path.at(-1) !== 'Hair Care',
          createdAt: stamp,
          updatedAt: stamp,
        };
      }),
  ];
}

export class CategoryRuleError extends Error {
  constructor(
    message: string,
    public status = 409,
    public field?: keyof CategoryInput,
  ) {
    super(message);
  }
}

let seeded: CategoryRecord[] | undefined;
export function readCategories(): CategoryRecord[] {
  const saved = localStorage.getItem(storageKey);
  if (saved === null) return (seeded ??= seedCategories()).map((record) => ({ ...record }));
  const parsed = categoryRecordSchema.array().safeParse(JSON.parse(saved));
  if (!parsed.success)
    throw new CategoryRuleError('The saved demo categories could not be read.', 500);
  return parsed.data;
}

export function getCategory<T extends CategoryRecord>(records: T[], id: string) {
  const record = records.find((item) => item.id === id);
  if (!record) throw new CategoryRuleError('This category could not be found.', 404);
  return record;
}

export function deriveCategories(records: CategoryRecord[]): Category[] {
  const lookup = new Map(records.map((record) => [record.id, record]));
  const productCounts = new Map<string, number>();
  const childCounts = new Map<string, number>();
  const persisted = readPersistedProductRecords();
  if (persisted) {
    for (const product of persisted)
      if (product.categoryId && lookup.has(product.categoryId))
        productCounts.set(product.categoryId, (productCounts.get(product.categoryId) ?? 0) + 1);
  } else
    for (const product of products) {
      const assigned = productCategoryBySku[product.sku];
      let id = idFor(assigned ?? makeSlug(categories[product.category]));
      if (!lookup.has(id)) id = idFor(makeSlug(categories[product.category]));
      productCounts.set(id, (productCounts.get(id) ?? 0) + 1);
    }
  for (const { parentId } of records) {
    if (parentId) childCounts.set(parentId, (childCounts.get(parentId) ?? 0) + 1);
  }
  return records.map((category) => {
    const ancestors: CategoryRecord[] = [category];
    const seen = new Set([category.id]);
    let parent = category.parentId ? lookup.get(category.parentId) : undefined;
    while (parent) {
      if (seen.has(parent.id))
        throw new CategoryRuleError('The saved category hierarchy contains a cycle.', 500);
      seen.add(parent.id);
      ancestors.push(parent);
      parent = parent.parentId ? lookup.get(parent.parentId) : undefined;
    }
    return {
      ...category,
      parentName: ancestors[1]?.name ?? '',
      depth: ancestors.length,
      path: ancestors.reverse().map(({ id, name }) => ({ id, name })),
      childCount: childCounts.get(category.id) ?? 0,
      productCount: productCounts.get(category.id) ?? 0,
      storefrontVisible: ancestors.every((entry) => entry.active),
    };
  });
}

function save(records: CategoryRecord[]) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(records));
  } catch {
    throw new CategoryRuleError(
      'Category changes could not be saved in this browser. Try a smaller image or free up browser storage.',
      507,
    );
  }
}

export function saveCategory(input: CategoryInput, id?: string) {
  const records = readCategories();
  const current = id ? getCategory(records, id) : undefined;
  const categories = deriveCategories(records);
  if (records.some((item) => item.id !== id && item.slug === input.slug)) {
    throw new CategoryRuleError('This category slug is already in use.', 409, 'slug');
  }
  if (
    records.some(
      (item) =>
        item.id !== id &&
        item.parentId === input.parentId &&
        item.name.toLowerCase() === input.name.toLowerCase(),
    )
  ) {
    throw new CategoryRuleError(
      'A category with this name already exists under the selected parent.',
      409,
      'name',
    );
  }
  if (input.parentId && input.parentId === id)
    throw new CategoryRuleError('A category cannot be its own parent.', 409, 'parentId');
  const parent = categories.find((entry) => entry.id === input.parentId);
  if (input.parentId && !parent)
    throw new CategoryRuleError('The selected parent category no longer exists.', 409, 'parentId');
  if (id && parent?.path.some((entry) => entry.id === id)) {
    throw new CategoryRuleError(
      'A category cannot be moved beneath one of its descendants.',
      409,
      'parentId',
    );
  }
  const subtreeDepth = categories.reduce((depth, item) => {
    const position = item.path.findIndex((entry) => entry.id === id);
    return position < 0 ? depth : Math.max(depth, item.depth - position);
  }, 1);
  if ((parent?.depth ?? 0) + subtreeDepth > maxCategoryDepth) {
    throw new CategoryRuleError(
      'This category and its children exceed the maximum depth of ' + maxCategoryDepth + '.',
      409,
      'parentId',
    );
  }
  const now = new Date().toISOString();
  const record: CategoryRecord = {
    ...input,
    id: current?.id ?? crypto.randomUUID(),
    createdAt: current?.createdAt ?? now,
    updatedAt: now,
  };
  save(current ? records.map((item) => (item.id === id ? record : item)) : [...records, record]);
  return record;
}

export function applyCategoryAction({ ids, action }: CategoryBulkRequest) {
  const records = readCategories();
  const selection = new Set(ids);
  for (const id of selection) getCategory(records, id);
  if (action === 'delete') {
    const blocked = deriveCategories(records).filter(
      (item) => selection.has(item.id) && (item.childCount || item.productCount),
    );
    if (blocked.length) {
      const names = blocked
        .map(
          ({ name, childCount, productCount }) =>
            name + ' (' + childCount + ' child categories, ' + productCount + ' products)',
        )
        .join('; ');
      throw new CategoryRuleError('Remove dependencies before deleting: ' + names + '.');
    }
    save(records.filter((record) => !selection.has(record.id)));
  } else {
    const active = action === 'activate';
    const updatedAt = new Date().toISOString();
    save(
      records.map((record) =>
        selection.has(record.id) && record.active !== active
          ? { ...record, active, updatedAt }
          : record,
      ),
    );
  }
  return { count: selection.size };
}
