import type { categoryIcons, categorySorts } from '../constants';

export type CategoryIcon = (typeof categoryIcons)[number];
export type CategorySort = (typeof categorySorts)[number];
export type CategoryInput = {
  name: string;
  slug: string;
  parentId: string | null;
  description: string;
  image: string | null;
  icon: CategoryIcon;
  displayOrder: number;
  active: boolean;
  featured: boolean;
  metaTitle: string;
  metaDescription: string;
};
export type CategoryRecord = CategoryInput & { id: string; createdAt: string; updatedAt: string };
export type CategoryRef = Pick<CategoryRecord, 'id' | 'name'>;
export type Category = CategoryRecord & {
  path: CategoryRef[];
  depth: number;
  parentName: string;
  childCount: number;
  productCount: number;
  storefrontVisible: boolean;
};
export type CategorySummary = {
  total: number;
  roots: number;
  subcategories: number;
  active: number;
  inactive: number;
};
export type CategoryFilters = {
  search: string;
  status: 'all' | 'active' | 'inactive';
  parent: string;
  featured: 'all' | 'yes' | 'no';
};
export type CategoryListRequest = CategoryFilters & {
  page: number;
  pageSize: number;
  sort: CategorySort;
  direction: 'asc' | 'desc';
};
export type CategoryList = { items: Category[]; total: number; page: number; pageSize: number };
export type CategoryAction = 'activate' | 'deactivate' | 'delete';
export type CategoryBulkRequest = { ids: string[]; action: CategoryAction };
export type CategoryBulkResult = { count: number };
export type CategoryDetails = { category: Category; children: Category[] };
