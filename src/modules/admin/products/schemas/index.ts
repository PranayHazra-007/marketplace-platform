import { z } from 'zod';
import { maxProductImages } from '../constants';

const skuSchema = z
  .object({
    skuId: z.string().optional(),
    code: z.string().trim().min(2, 'SKU is required.').max(64),
    barcode: z.string().trim().max(64),
    combination: z.record(z.string(), z.string()),
    costMinor: z.number().int().nonnegative().nullable(),
    mrpMinor: z.number().int().nonnegative(),
    sellingMinor: z.number().int().nonnegative(),
    currency: z.literal('INR'),
    image: z.string().nullable(),
    active: z.boolean(),
    trackInventory: z.boolean(),
    lowStockThreshold: z.number().int().nonnegative(),
    backorder: z.boolean(),
    weightGrams: z.number().int().nonnegative().nullable(),
    dimensionsMm: z
      .object({
        length: z.number().nonnegative(),
        width: z.number().nonnegative(),
        height: z.number().nonnegative(),
      })
      .nullable(),
    openingStock: z.number().int().nonnegative(),
  })
  .refine((sku) => !sku.mrpMinor || sku.sellingMinor <= sku.mrpMinor, {
    message: 'Selling price cannot exceed MRP.',
    path: ['sellingMinor'],
  });

export const productSchema = z
  .object({
    name: z.string().trim().min(2, 'Enter a product name.').max(140),
    slug: z
      .string()
      .trim()
      .min(2)
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use a lowercase URL slug.'),
    code: z.string().trim().min(2, 'Enter a product code.').max(64),
    shortDescription: z.string().max(240),
    description: z.string().max(6000),
    type: z.enum(['simple', 'variable']),
    sellerId: z.string().nullable(),
    categoryId: z.string().min(1, 'Choose an active category.'),
    brandId: z.string().nullable(),
    tags: z.array(z.string().trim().min(1)).max(20),
    media: z
      .array(
        z.object({
          id: z.string(),
          src: z.string(),
          alt: z.string().max(180),
          order: z.number().int().nonnegative(),
        }),
      )
      .max(maxProductImages),
    videoUrl: z.string().url('Enter a valid video URL.').or(z.literal('')),
    attributeValues: z.record(
      z.string(),
      z.union([z.string(), z.number(), z.boolean(), z.array(z.string())]),
    ),
    variantAttributeIds: z.array(z.string()),
    approval: z.enum(['not-submitted', 'pending-review', 'under-review', 'approved', 'rejected']),
    publication: z.enum(['draft', 'published', 'unpublished', 'archived']),
    featured: z.boolean(),
    visibility: z.enum(['public', 'hidden', 'scheduled']),
    rejectionReason: z.string(),
    scheduledAt: z.string(),
    metaTitle: z.string().max(70),
    metaDescription: z.string().max(180),
    seoSlug: z.string(),
    socialImage: z.string().nullable(),
    physical: z.boolean(),
    weightGrams: z.number().int().nonnegative().nullable(),
    dimensionsMm: z
      .object({
        length: z.number().nonnegative(),
        width: z.number().nonnegative(),
        height: z.number().nonnegative(),
      })
      .nullable(),
    fragile: z.boolean(),
    shippingClass: z.string(),
    handlingDays: z.number().int().nonnegative(),
    freeShipping: z.boolean(),
    returnEligible: z.boolean(),
    returnDays: z.number().int().nonnegative(),
    replacementEligible: z.boolean(),
    replacementDays: z.number().int().nonnegative(),
    refundEligible: z.boolean(),
    cancellationEligible: z.boolean(),
    warrantyType: z.string(),
    warrantyDuration: z.string(),
    warranty: z.string(),
    taxClass: z.string(),
    taxInclusive: z.boolean(),
    hsn: z.string(),
    skus: z.array(skuSchema).min(1, 'Add at least one purchasable SKU.'),
  })
  .superRefine((product, ctx) => {
    if (product.type === 'simple' && product.skus.length !== 1)
      ctx.addIssue({
        code: 'custom',
        path: ['skus'],
        message: 'Simple products have exactly one SKU.',
      });
    if (product.type === 'variable' && product.skus.length < 1)
      ctx.addIssue({ code: 'custom', path: ['skus'], message: 'Add at least one variant.' });
    if (product.type === 'variable' && product.variantAttributeIds.length === 0)
      ctx.addIssue({
        code: 'custom',
        path: ['variantAttributeIds'],
        message: 'Choose variant attributes.',
      });
    if (product.publication === 'published' && product.approval !== 'approved' && product.sellerId)
      ctx.addIssue({
        code: 'custom',
        path: ['publication'],
        message: 'Seller products must be approved before publishing.',
      });
    for (const sku of product.skus) {
      if (sku.barcode && !/^\d{8,14}$/.test(sku.barcode))
        ctx.addIssue({
          code: 'custom',
          path: ['skus'],
          message: 'Barcodes must contain 8 to 14 digits.',
        });
    }
  });
