import { variantHardLimit } from '../constants';
import type {
  AttributeInput,
  AttributeValue,
  FieldConfig,
  InputType,
  ProductFieldValue,
  VariantChoice,
  VariantCombination,
} from '../types';

export const isChoice = (type: InputType) =>
  ['select', 'multiselect', 'radio', 'checkbox', 'color'].includes(type);
export const isMultiple = (type: InputType) => type === 'multiselect' || type === 'checkbox';
export const isVariantType = (type: InputType) => isChoice(type);
export const normalizeValue = (value: string) =>
  value.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
export const dataType = (type: InputType) => {
  if (isChoice(type)) return isMultiple(type) ? 'Option IDs' : 'Option ID';
  if (type === 'boolean') return 'Boolean';
  if (type === 'date') return 'Date';
  if (type === 'number') return 'Integer';
  if (type === 'decimal' || type === 'measurement') return 'Decimal';
  return 'String';
};
export function defaultConfig(type: InputType): FieldConfig {
  if (isChoice(type)) return { kind: 'choice', placeholder: '' };
  if (type === 'boolean') return { kind: 'boolean' };
  if (type === 'date') return { kind: 'date' };
  if (type === 'number' || type === 'decimal' || type === 'measurement')
    return {
      kind: 'number',
      unit: '',
      placeholder: '',
      ...(type === 'number' ? {} : { precision: 2 }),
    };
  return { kind: 'text', placeholder: '' };
}

export function validDate(value: string) {
  if (!/^\d{4}-\d\d-\d\d$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function validateProductField(
  attribute: Pick<AttributeInput, 'config' | 'inputType'>,
  value: ProductFieldValue,
  required: boolean,
  options: Pick<AttributeValue, 'id'>[] = [],
): string | undefined {
  if (value === '' || (Array.isArray(value) && !value.length))
    return required ? 'This field is required.' : undefined;
  const { config, inputType } = attribute;
  if (config.kind === 'choice') {
    if (Array.isArray(value) !== isMultiple(inputType))
      return 'Choose the appropriate number of options.';
    const ids = Array.isArray(value) ? value : [String(value)];
    return new Set(ids).size !== ids.length ||
      ids.some((id) => !options.some((item) => item.id === id))
      ? 'Choose available options.'
      : undefined;
  }
  if (config.kind === 'boolean')
    return typeof value === 'boolean' ? undefined : 'Choose Yes or No.';
  if (typeof value !== 'string') return 'Enter a valid value.';
  if (config.kind === 'text') {
    if (config.minLength !== undefined && value.length < config.minLength)
      return 'Enter at least ' + config.minLength + ' characters.';
    if (config.maxLength !== undefined && value.length > config.maxLength)
      return 'Enter at most ' + config.maxLength + ' characters.';
  }
  if (config.kind === 'number') {
    const number = Number(value);
    if (
      !value.trim() ||
      !Number.isFinite(number) ||
      (inputType === 'number' && !Number.isSafeInteger(number))
    )
      return inputType === 'number' ? 'Enter a whole number.' : 'Enter a valid number.';
    if (config.min !== undefined && number < config.min)
      return 'Enter a value of at least ' + config.min + '.';
    if (config.max !== undefined && number > config.max)
      return 'Enter a value of at most ' + config.max + '.';
    if (config.precision !== undefined) {
      const [mantissa, exponent = '0'] = value.toLowerCase().split('e');
      if (Math.max(0, (mantissa.split('.')[1]?.length ?? 0) - Number(exponent)) > config.precision)
        return 'Use at most ' + config.precision + ' decimal places.';
    }
  }
  if (config.kind === 'date') {
    if (!validDate(value)) return 'Enter a valid date.';
    if (config.min && value < config.min) return 'Choose a date on or after ' + config.min + '.';
    if (config.max && value > config.max) return 'Choose a date on or before ' + config.max + '.';
  }
}

export function fieldDefault(
  attribute: Pick<AttributeInput, 'config' | 'inputType'>,
  values: AttributeValue[],
): ProductFieldValue {
  const { config, inputType } = attribute;
  if (config.kind === 'choice') {
    const selected = values.filter((value) => value.active && value.default).map(({ id }) => id);
    return isMultiple(inputType) ? selected : (selected[0] ?? '');
  }
  if (config.kind === 'boolean') return config.default ?? '';
  return config.default === undefined ? '' : String(config.default);
}

export function combinationCount(choices: VariantChoice[]) {
  if (!choices.length) return 0;
  return choices.reduce((count, { values }) => count * new Set(values.map(({ id }) => id)).size, 1);
}

export function generateCombinations(
  choices: VariantChoice[],
  maximum: number,
  prefix: string,
): VariantCombination[] {
  if (new Set(choices.map(({ attributeId }) => attributeId)).size !== choices.length)
    throw new Error('Select each attribute only once.');
  const count = combinationCount(choices);
  if (!count)
    throw new Error('Select at least one attribute and one value for every selected attribute.');
  if (
    !Number.isSafeInteger(maximum) ||
    maximum < 1 ||
    maximum > variantHardLimit ||
    count > maximum
  ) {
    throw new Error('The selection exceeds the allowed combination limit.');
  }
  const sorted = choices.slice().sort((a, b) => a.attributeId.localeCompare(b.attributeId));
  let combinations: VariantCombination[] = [
    { key: '', label: '', sku: prefix.trim().toUpperCase() || 'DEMO' },
  ];
  sorted.forEach(({ attributeId, attributeName, attributeCode, values }) => {
    const unique = new Map(values.map((value) => [value.id, value]));
    combinations = combinations.flatMap((row) =>
      [...unique.values()].map(({ id, label, code }) => ({
        key: row.key + '|' + encodeURIComponent(attributeId) + ':' + encodeURIComponent(id),
        label: [row.label, attributeName + ': ' + label].filter(Boolean).join(' / '),
        sku: row.sku + '--' + attributeCode.toUpperCase() + '--' + code.toUpperCase(),
      })),
    );
  });
  return combinations;
}
