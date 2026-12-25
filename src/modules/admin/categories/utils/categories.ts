import type { Category, CategoryFilters, CategoryInput } from '../types';

export { makeSlug } from '@/lib/slug';

export const initialCategory: CategoryInput = {
  name: '',
  slug: '',
  parentId: null,
  description: '',
  image: null,
  icon: 'folder',
  displayOrder: 0,
  active: true,
  featured: false,
  metaTitle: '',
  metaDescription: '',
};

export function matchesCategory(category: Category, filters: CategoryFilters) {
  const search = filters.search.trim().toLowerCase();
  return (
    (!search || category.name.toLowerCase().includes(search) || category.slug.includes(search)) &&
    (filters.status === 'all' || category.active === (filters.status === 'active')) &&
    (!filters.parent ||
      category.parentId === (filters.parent === ':root' ? null : filters.parent)) &&
    (filters.featured === 'all' || category.featured === (filters.featured === 'yes'))
  );
}

export function categoryFields(category: Category): CategoryInput {
  const {
    name,
    slug,
    parentId,
    description,
    image,
    icon,
    displayOrder,
    active,
    featured,
    metaTitle,
    metaDescription,
  } = category;
  return {
    name,
    slug,
    parentId,
    description,
    image,
    icon,
    displayOrder,
    active,
    featured,
    metaTitle,
    metaDescription,
  };
}
