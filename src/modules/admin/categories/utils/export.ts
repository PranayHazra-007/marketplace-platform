import { categoryService } from '../services/categories';
import type { CategoryListRequest } from '../types';

const cell = (value: string | number) => {
  const safe =
    typeof value === 'string' && /^[\s]*[=+\-@]/.test(value) ? "'" + value : String(value);
  return '"' + safe.replaceAll('"', '""') + '"';
};

export async function exportCategories(request: CategoryListRequest) {
  const filter = { ...request, page: 1, pageSize: 100 };
  const first = await categoryService.list(filter);
  const pages = [first];
  for (let page = 2; page <= Math.ceil(first.total / filter.pageSize); page++) {
    pages.push(await categoryService.list({ ...filter, page }));
  }
  const lines = [
    [
      'ID',
      'Name',
      'Slug',
      'Parent',
      'Path',
      'Depth',
      'Subcategories',
      'Products',
      'Order',
      'Featured',
      'Status',
      'Storefront visible',
      'Updated',
    ],
    ...pages.flatMap(({ items }) =>
      items.map((item) => [
        item.id,
        item.name,
        item.slug,
        item.parentName,
        item.path.map(({ name }) => name).join(' > '),
        item.depth,
        item.childCount,
        item.productCount,
        item.displayOrder,
        item.featured ? 'Yes' : 'No',
        item.active ? 'Active' : 'Inactive',
        item.storefrontVisible ? 'Yes' : 'No',
        item.updatedAt,
      ]),
    ),
  ];
  const csv = '\uFEFF' + lines.map((line) => line.map(cell).join(',')).join('\r\n') + '\r\n';
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'commerce-categories.csv';
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
