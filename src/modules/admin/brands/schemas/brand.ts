import { z } from 'zod';
import { brandActions, brandSorts } from '../constants';

const image = z
  .string()
  .max(600_000)
  .regex(
    /^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/,
    'Upload a JPG, PNG, or WebP image.',
  )
  .nullable();

export const brandSchema = z.object({
  name: z.string().trim().min(1, 'Enter a brand name.').max(100),
  slug: z
    .string()
    .trim()
    .min(1, 'Enter a brand slug.')
    .max(120)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase letters, numbers, and single hyphens.'),
  code: z.string().trim().max(40),
  description: z.string().trim().max(1500),
  website: z
    .string()
    .trim()
    .max(500)
    .refine((value) => {
      if (!value) return true;
      try {
        const url = new URL(value);
        return (
          /^https?:\/\//i.test(value) &&
          ['http:', 'https:'].includes(url.protocol) &&
          !url.username &&
          !url.password
        );
      } catch {
        return false;
      }
    }, 'Enter a valid website URL starting with https:// or http://.'),
  country: z.string().trim().max(100),
  categoryIds: z
    .array(z.string().min(1))
    .refine((ids) => new Set(ids).size === ids.length, 'Each category can be selected only once.'),
  logo: image,
  banner: image,
  displayOrder: z
    .number({ error: 'Enter a non-negative whole number.' })
    .int()
    .nonnegative('Display order cannot be negative.'),
  active: z.boolean(),
  featured: z.boolean(),
  metaTitle: z.string().trim().max(60),
  metaDescription: z.string().trim().max(160),
});

export const brandListSchema = z.object({
  search: z.string().max(120).default(''),
  status: z.enum(['all', 'active', 'inactive']).default('all'),
  category: z.string().default(''),
  country: z.string().default(''),
  featured: z.enum(['all', 'yes', 'no']).default('all'),
  sort: z.enum(brandSorts).default('name'),
  direction: z.enum(['asc', 'desc']).default('asc'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(10),
});
export const brandActionSchema = z.object({
  ids: z.array(z.string().min(1)).min(1),
  action: z.enum(brandActions),
});
export const brandStatusSchema = z.object({ active: z.boolean() });
export const brandFeaturedSchema = z.object({ featured: z.boolean() });
