import { brandService } from '../services/brands';
import type { BrandListRequest } from '../types';

const quote = (value: string | number) => {
  const safe = typeof value === 'string' && /^\s*[=+@-]/.test(value) ? "'" + value : String(value);
  return '"' + safe.replaceAll('"', '""') + '"';
};

export async function exportBrands(request: BrandListRequest) {
  const filters = { ...request, page: 1, pageSize: 100 };
  const first = await brandService.list(filters);
  const rows = [...first.items];
  for (let page = 2; page <= Math.ceil(first.total / filters.pageSize); page++) {
    rows.push(...(await brandService.list({ ...filters, page })).items);
  }
  const data = [
    [
      'ID',
      'Brand name',
      'Slug',
      'Code',
      'Categories',
      'Country',
      'Website',
      'Products',
      'Active products',
      'Sellers',
      'Display order',
      'Status',
      'Featured',
      'Storefront featured',
      'Created',
      'Updated',
    ],
    ...rows.map((brand) => [
      brand.id,
      brand.name,
      brand.slug,
      brand.code,
      brand.categoryNames,
      brand.country,
      brand.website,
      brand.totalProducts,
      brand.activeProducts,
      brand.associatedSellers,
      brand.displayOrder,
      brand.active ? 'Active' : 'Inactive',
      brand.featured ? 'Yes' : 'No',
      brand.storefrontFeatured ? 'Yes' : 'No',
      brand.createdAt,
      brand.updatedAt,
    ]),
  ];
  const url = URL.createObjectURL(
    new Blob(['\uFEFF' + data.map((row) => row.map(quote).join(',')).join('\r\n') + '\r\n'], {
      type: 'text/csv;charset=utf-8',
    }),
  );
  const link = document.createElement('a');
  link.href = url;
  link.download = 'commerce-brands.csv';
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
