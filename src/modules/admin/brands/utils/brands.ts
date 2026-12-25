import type { Brand, BrandInput, BrandListRequest } from '../types';

export const initialBrand: BrandInput = {
  name: '',
  slug: '',
  code: '',
  logo: null,
  banner: null,
  description: '',
  website: '',
  country: '',
  categoryIds: [],
  displayOrder: 0,
  active: true,
  featured: false,
  metaTitle: '',
  metaDescription: '',
};
export const initialBrandList: BrandListRequest = {
  search: '',
  status: 'all',
  category: '',
  country: '',
  featured: 'all',
  sort: 'name',
  direction: 'asc',
  page: 1,
  pageSize: 10,
};

export function brandFields(brand: Brand): BrandInput {
  const {
    name,
    slug,
    code,
    logo,
    banner,
    description,
    website,
    country,
    categoryIds,
    displayOrder,
    featured,
    active,
    metaTitle,
    metaDescription,
  } = brand;
  return {
    name,
    slug,
    code,
    logo,
    banner,
    description,
    website,
    country,
    categoryIds,
    displayOrder,
    featured,
    active,
    metaTitle,
    metaDescription,
  };
}

export const isBrandAssignable = ({ active }: Pick<BrandInput, 'active'>) => active;
export const isBrandStorefrontFeatured = ({
  active,
  featured,
}: Pick<BrandInput, 'active' | 'featured'>) => active && featured;

export function matchesBrand(brand: Brand, filter: BrandListRequest) {
  const search = filter.search.trim().toLowerCase();
  return (
    (!search ||
      [brand.name, brand.slug, brand.code].some((value) => value.toLowerCase().includes(search))) &&
    (filter.status === 'all' || brand.active === (filter.status === 'active')) &&
    (!filter.category || brand.categoryIds.includes(filter.category)) &&
    (!filter.country || brand.country.toLowerCase() === filter.country.toLowerCase()) &&
    (filter.featured === 'all' || brand.featured === (filter.featured === 'yes'))
  );
}
