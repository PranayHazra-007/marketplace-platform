export const categoriesPath = '/admin/categories';
const configuredDepth = Number(import.meta.env.VITE_CATEGORY_MAX_DEPTH ?? 4);
export const maxCategoryDepth =
  Number.isSafeInteger(configuredDepth) && configuredDepth > 0 ? configuredDepth : 4;
export const categoryIcons = [
  'folder',
  'devices',
  'shirt',
  'home',
  'beauty',
  'sport',
  'grocery',
] as const;
export const categorySorts = [
  'name',
  'slug',
  'parentName',
  'childCount',
  'productCount',
  'displayOrder',
  'featured',
  'active',
  'updatedAt',
] as const;
export const categoryPageSizes = [5, 10, 25] as const;
export const categoryImageMaxBytes = 5 * 1024 * 1024;
export const categoryImageTypes = ['image/jpeg', 'image/png', 'image/webp'];

export const iconLabels: Record<(typeof categoryIcons)[number], string> = {
  folder: 'Folder',
  devices: 'Electronics',
  shirt: 'Fashion',
  home: 'Home',
  beauty: 'Beauty',
  sport: 'Sports',
  grocery: 'Grocery',
};
