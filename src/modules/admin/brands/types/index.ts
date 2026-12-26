import type { brandActions, brandSorts } from '../constants';

export type BrandInput = {
  name: string;
  slug: string;
  code: string;
  logo: string | null;
  banner: string | null;
  description: string;
  website: string;
  country: string;
  categoryIds: string[];
  displayOrder: number;
  active: boolean;
  featured: boolean;
  metaTitle: string;
  metaDescription: string;
};
export type BrandRecord = BrandInput & { id: string; createdAt: string; updatedAt: string };
export type Brand = BrandRecord & {
  categories: { id: string; name: string }[];
  categoryNames: string;
  totalProducts: number;
  activeProducts: number;
  associatedSellers: number;
  assignable: boolean;
  storefrontFeatured: boolean;
};
export type BrandSort = (typeof brandSorts)[number];
export type BrandAction = (typeof brandActions)[number];
export type BrandListRequest = {
  search: string;
  status: 'all' | 'active' | 'inactive';
  category: string;
  country: string;
  featured: 'all' | 'yes' | 'no';
  sort: BrandSort;
  direction: 'asc' | 'desc';
  page: number;
  pageSize: number;
};
export type BrandList = { items: Brand[]; total: number; page: number; pageSize: number };
export type BrandSummary = {
  total: number;
  active: number;
  inactive: number;
  featured: number;
  withProducts: number;
  countries: string[];
};
export type BrandActionRequest = { ids: string[]; action: BrandAction };
export type BrandActionResult = { count: number };
