import { z } from 'zod';
import { attributeActions, attributeSorts, inputTypes } from '../constants';
import { defaultConfig, isVariantType, validDate, validateProductField } from '../utils/domain';

const order = z.number({ error: 'Enter a non-negative whole number.' }).int().nonnegative();
const name = z.string().trim().min(1, 'Enter a name.').max(100);
const code = z
  .string()
  .trim()
  .min(1, 'Enter a code.')
  .max(42)
  .regex(/^[a-zA-Z0-9]+(?:[-_][a-zA-Z0-9]+)*$/, 'Use letters, numbers, hyphens or underscores.');
const slug = z
  .string()
  .trim()
  .min(1, 'Enter a slug.')
  .max(120)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase letters, numbers and single hyphens.');
const orderNumber = z.number().finite().optional();
const length = z.number().int().min(0).max(5000).optional();
const placeholder = z.string().max(140);
const date = z.string().refine(validDate, 'Enter a valid date.').optional();
export const fieldConfigSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('text'),
    default: z.string().max(5000).optional(),
    minLength: length,
    maxLength: length,
    placeholder,
  }),
  z.object({
    kind: z.literal('number'),
    default: orderNumber,
    min: orderNumber,
    max: orderNumber,
    precision: z.number().int().min(0).max(8).optional(),
    unit: z.string().max(25),
    placeholder,
  }),
  z.object({ kind: z.literal('choice'), placeholder }),
  z.object({ kind: z.literal('boolean'), default: z.boolean().optional() }),
  z.object({ kind: z.literal('date'), default: date, min: date, max: date }),
]);
export const attributeInputSchema = z
  .object({
    name,
    code,
    slug,
    description: z.string().trim().max(1200),
    groupId: z.string().min(1).nullable(),
    inputType: z.enum(inputTypes),
    config: fieldConfigSchema,
    help: z.string().max(350),
    required: z.boolean(),
    filterable: z.boolean(),
    searchable: z.boolean(),
    comparable: z.boolean(),
    variant: z.boolean(),
    specifications: z.boolean(),
    order,
    active: z.boolean(),
  })
  .superRefine((input, ctx) => {
    const { config, inputType } = input;
    const issue = (path: string[], message: string) =>
      ctx.addIssue({ code: 'custom', path, message });
    if (config.kind !== defaultConfig(inputType).kind) {
      issue(['inputType'], 'Configuration does not match the input type.');
      return;
    }
    if (input.variant && !isVariantType(inputType))
      issue(['variant'], 'Only predefined options can generate variants.');
    if (
      config.kind === 'text' &&
      config.minLength !== undefined &&
      config.maxLength !== undefined &&
      config.minLength > config.maxLength
    )
      issue(['config', 'maxLength'], 'Maximum length must be at least the minimum.');
    if (
      (config.kind === 'number' || config.kind === 'date') &&
      config.min !== undefined &&
      config.max !== undefined &&
      config.min > config.max
    )
      issue(['config', 'max'], 'Maximum must be at least the minimum.');
    if (config.kind === 'number') {
      if (inputType === 'measurement' && !config.unit.trim())
        issue(['config', 'unit'], 'Enter a measurement unit.');
      if (inputType === 'number') {
        if (config.precision !== undefined)
          issue(['config', 'precision'], 'Whole numbers do not use decimal precision.');
        for (const key of ['min', 'max'] as const)
          if (config[key] !== undefined && !Number.isSafeInteger(config[key]))
            issue(['config', key], 'Enter a whole number.');
      }
    }
    if ('default' in config && config.default !== undefined) {
      if (config.kind === 'text' && config.default === '') return;
      const error = validateProductField(
        input,
        typeof config.default === 'boolean' ? config.default : String(config.default),
        false,
      );
      if (error) issue(['config', 'default'], error);
    }
  });
export const groupInputSchema = z.object({
  name,
  code,
  description: z.string().trim().max(1200),
  order,
  active: z.boolean(),
});
export const valueInputSchema = z.object({
  label: name,
  code,
  hex: z.string().regex(/^(#[0-9a-fA-F]{6})?$/, 'Use a six-digit hex color.'),
  image: z
    .string()
    .max(600_000)
    .regex(
      /^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/,
      'Upload a supported swatch.',
    )
    .nullable(),
  order,
  active: z.boolean(),
  default: z.boolean(),
});
const uniqueIds = z
  .array(z.string().min(1))
  .refine((ids) => new Set(ids).size === ids.length, 'Duplicate IDs are not allowed.');
export const mappingsSchema = z.object({
  mappings: z.array(
    z.object({
      attributeId: z.string().min(1),
      excluded: z.boolean(),
      overrides: z.object({
        required: z.boolean().optional(),
        filterable: z.boolean().optional(),
        comparable: z.boolean().optional(),
        variant: z.boolean().optional(),
      }),
      allowedValueIds: uniqueIds.nullable(),
      order,
    }),
  ),
  groupIds: uniqueIds,
});
export const groupAssignmentSchema = z.object({ ids: uniqueIds });
export const valueBulkSchema = z.object({ values: z.array(valueInputSchema).min(1).max(200) });
export const actionSchema = z.object({ ids: uniqueIds.min(1), action: z.enum(attributeActions) });
export const attributeFiltersSchema = z.object({
  search: z.string().max(120).default(''),
  group: z.string().default(''),
  type: z.enum(['', ...inputTypes]).default(''),
  category: z.string().default(''),
  status: z.enum(['all', 'active', 'inactive']).default('all'),
  variant: z.enum(['all', 'yes', 'no']).default('all'),
  filterable: z.enum(['all', 'yes', 'no']).default('all'),
  sort: z.enum(attributeSorts).default('name'),
  direction: z.enum(['asc', 'desc']).default('asc'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(10),
});
