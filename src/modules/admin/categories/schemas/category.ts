import { z } from 'zod';
import { categoryIcons, categorySorts } from '../constants';

export const categorySchema = z.object({
  name: z.string().trim().min(1, 'Enter a category name.').max(100),
  slug: z
    .string()
    .trim()
    .min(1, 'Enter a slug.')
    .max(120)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase letters, numbers, and single hyphens.'),
  parentId: z.string().min(1).nullable(),
  description: z.string().trim().max(1000),
  image: z
    .string()
    .max(600_000)
    .regex(
      /^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/,
      'Upload a supported category image.',
    )
    .nullable(),
  icon: z.enum(categoryIcons),
  displayOrder: z
    .number({ error: 'Enter a whole number from 0 to 9999.' })
    .int()
    .min(0, 'Display order cannot be negative.')
    .max(9999),
  active: z.boolean(),
  featured: z.boolean(),
  metaTitle: z.string().trim().max(60),
  metaDescription: z.string().trim().max(160),
});

export const categoryListSchema = z.object({
  search: z.string().max(120).default(''),
  status: z.enum(['all', 'active', 'inactive']).default('all'),
  parent: z.string().default(''),
  featured: z.enum(['all', 'yes', 'no']).default('all'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(10),
  sort: z.enum(categorySorts).default('displayOrder'),
  direction: z.enum(['asc', 'desc']).default('asc'),
});
export const categoryRecordSchema = categorySchema.extend({
  id: z.string().min(1),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export const categoryBulkSchema = z.object({
  ids: z.array(z.string().min(1)).min(1),
  action: z.enum(['activate', 'deactivate', 'delete']),
});
export const categoryStatusSchema = z.object({ active: z.boolean() });
