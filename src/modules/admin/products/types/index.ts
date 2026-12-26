export type ProductType = 'simple' | 'variable';
export type ApprovalStatus =
  'not-submitted' | 'pending-review' | 'under-review' | 'approved' | 'rejected';
export type PublicationStatus = 'draft' | 'published' | 'unpublished' | 'archived';
export type Visibility = 'public' | 'hidden' | 'scheduled';
export type ProductFieldValue = string | number | boolean | string[];
export type ProductMedia = { id: string; src: string; alt: string; order: number };
export type Sku = {
  id: string;
  productId: string;
  code: string;
  barcode: string;
  combination: Record<string, string>;
  costMinor: number | null;
  mrpMinor: number;
  sellingMinor: number;
  currency: 'INR';
  image: string | null;
  active: boolean;
  trackInventory: boolean;
  lowStockThreshold: number;
  backorder: boolean;
  weightGrams: number | null;
  dimensionsMm: { length: number; width: number; height: number } | null;
  createdAt: string;
  updatedAt: string;
  stockQuantity?: number;
};
export type StockRecord = { skuId: string; quantity: number; location: string; updatedAt: string };
export type ProductRecord = {
  id: string;
  name: string;
  slug: string;
  code: string;
  shortDescription: string;
  description: string;
  type: ProductType;
  sellerId: string | null;
  categoryId: string;
  brandId: string | null;
  tags: string[];
  media: ProductMedia[];
  videoUrl: string;
  attributeValues: Record<string, ProductFieldValue>;
  variantAttributeIds: string[];
  skuIds: string[];
  approval: ApprovalStatus;
  publication: PublicationStatus;
  featured: boolean;
  visibility: Visibility;
  rejectionReason: string;
  scheduledAt: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  publishedAt: string | null;
  metaTitle: string;
  metaDescription: string;
  seoSlug: string;
  socialImage: string | null;
  physical: boolean;
  weightGrams: number | null;
  dimensionsMm: { length: number; width: number; height: number } | null;
  fragile: boolean;
  shippingClass: string;
  handlingDays: number;
  freeShipping: boolean;
  returnEligible: boolean;
  returnDays: number;
  replacementEligible: boolean;
  replacementDays: number;
  refundEligible: boolean;
  cancellationEligible: boolean;
  warrantyType: string;
  warrantyDuration: string;
  warranty: string;
  taxClass: string;
  taxInclusive: boolean;
  hsn: string;
};
export type Product = ProductRecord & {
  skus: Sku[];
  totalStock: number;
  availableStock: number;
  variantCount: number;
  minSellingMinor: number;
  maxSellingMinor: number;
  stockStatus: 'in-stock' | 'low-stock' | 'out-of-stock';
  categoryName: string;
  brandName: string;
  sellerName: string;
  sellerStore: string;
};
export type ProductInput = Omit<
  ProductRecord,
  'id' | 'skuIds' | 'createdBy' | 'createdAt' | 'updatedAt' | 'publishedAt'
> & {
  skus: (Omit<Sku, 'id' | 'productId' | 'createdAt' | 'updatedAt' | 'stockQuantity'> & {
    skuId?: string;
    openingStock: number;
  })[];
};
export type ProductFilters = {
  search: string;
  category: string;
  brand: string;
  seller: string;
  type: 'all' | ProductType;
  publication: 'all' | PublicationStatus;
  approval: 'all' | ApprovalStatus;
  stock: 'all' | Product['stockStatus'];
  featured: 'all' | 'yes' | 'no';
  minPrice: string;
  maxPrice: string;
  updatedFrom: string;
  updatedTo: string;
  sort:
    | 'name'
    | 'code'
    | 'category'
    | 'brand'
    | 'seller'
    | 'type'
    | 'price'
    | 'stock'
    | 'approval'
    | 'publication'
    | 'featured'
    | 'updatedAt';
  direction: 'asc' | 'desc';
  page: number;
  pageSize: number;
};
export type ProductList = { items: Product[]; total: number; page: number; pageSize: number };
export type ProductSummary = {
  total: number;
  published: number;
  draft: number;
  pending: number;
  underReview: number;
  approved: number;
  rejected: number;
  outOfStock: number;
  lowStock: number;
  featured: number;
};
export type ProductAction =
  | 'submit'
  | 'approve'
  | 'reject'
  | 'request-changes'
  | 'review'
  | 'publish'
  | 'unpublish'
  | 'feature'
  | 'unfeature'
  | 'archive'
  | 'delete';
export type ApprovalEvent = {
  id: string;
  action: string;
  actor: string;
  reason: string;
  at: string;
};
export type ProductImportRow = ProductInput;
