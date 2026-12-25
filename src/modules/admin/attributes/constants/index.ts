export const attributesPath = '/admin/attributes';
export const inputTypes = [
  'text',
  'textarea',
  'number',
  'decimal',
  'select',
  'multiselect',
  'radio',
  'checkbox',
  'boolean',
  'color',
  'date',
  'measurement',
] as const;
export const inputLabels: Record<(typeof inputTypes)[number], string> = {
  text: 'Single-line text',
  textarea: 'Multi-line text',
  number: 'Number',
  decimal: 'Decimal',
  select: 'Single select',
  multiselect: 'Multi select',
  radio: 'Radio button',
  checkbox: 'Checkbox group',
  boolean: 'Boolean',
  color: 'Color swatch',
  date: 'Date',
  measurement: 'Measurement',
};
export const flags = ['required', 'filterable', 'comparable', 'variant'] as const;
export const flagLabels = {
  required: 'Required',
  filterable: 'Filterable',
  comparable: 'Comparable',
  variant: 'Variant eligible',
};
export const attributeActions = [
  'activate',
  'deactivate',
  'enable-filter',
  'disable-filter',
  'delete',
] as const;
export const attributeActionLabels = {
  activate: 'Activate',
  deactivate: 'Deactivate',
  'enable-filter': 'Enable filtering',
  'disable-filter': 'Disable filtering',
  delete: 'Delete',
};
export const attributeSorts = [
  'name',
  'code',
  'groupName',
  'inputType',
  'valuesCount',
  'categoryCount',
  'required',
  'filterable',
  'variant',
  'active',
  'order',
  'updatedAt',
] as const;
export const variantHardLimit = 500;
