import { attributeService } from '../services/attributes';
import { inputLabels } from '../constants';
import type { AttributeFilters } from '../types';

const cell = (value: unknown) => {
  const text = String(value);
  return '"' + (/^[\s]*[=+@-]/.test(text) ? "'" + text : text).replaceAll('"', '""') + '"';
};
export async function exportAttributes(filters: AttributeFilters) {
  const request = { ...filters, page: 1, pageSize: 100 };
  const result = await attributeService.list(request);
  const items = [...result.items];
  for (let page = 2; page <= Math.ceil(result.total / 100); page++)
    items.push(...(await attributeService.list({ ...request, page })).items);
  const rows = [
    [
      'ID',
      'Name',
      'Code',
      'Slug',
      'Group',
      'Input type',
      'Values',
      'Categories',
      'Required',
      'Filterable',
      'Variant eligible',
      'Active',
      'Updated',
    ],
    ...items.map((a) => [
      a.id,
      a.name,
      a.code,
      a.slug,
      a.groupName,
      inputLabels[a.inputType],
      a.valuesCount,
      a.categories.map(({ name }) => name).join(' / '),
      a.required,
      a.filterable,
      a.variant,
      a.active,
      a.updatedAt,
    ]),
  ];
  const url = URL.createObjectURL(
    new Blob(['\uFEFF' + rows.map((row) => row.map(cell).join(',')).join('\r\n') + '\r\n'], {
      type: 'text/csv;charset=utf-8',
    }),
  );
  const link = document.createElement('a');
  link.href = url;
  link.download = 'commerce-attributes.csv';
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
