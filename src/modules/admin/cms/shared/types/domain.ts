import { z } from 'zod';
import { paymentMethods } from '../../../dashboard/types';

export const root = '/admin/cms/';
export const kinds = [
  'homepage',
  'banner',
  'slider',
  'category-collection',
  'product-collection',
  'promo-section',
  'menu',
  'footer',
  'page',
  'article',
] as const;
export type Kind = (typeof kinds)[number];
export const statuses = [
  'Draft',
  'Pending Review',
  'Approved',
  'Scheduled',
  'Published',
  'Unpublished',
  'Archived',
] as const;
export type Status = (typeof statuses)[number];
export const kindNames: Record<Kind, string> = {
  homepage: 'Homepage',
  banner: 'Banner',
  slider: 'Hero slider',
  'category-collection': 'Category collection',
  'product-collection': 'Product collection',
  'promo-section': 'Promotional section',
  menu: 'Navigation menu',
  footer: 'Footer',
  page: 'Page',
  article: 'Article',
};
/** Where an administrator edits each kind of content. */
export const kindPaths: Record<Kind, string> = {
  homepage: 'homepage',
  banner: 'banners',
  slider: 'hero-sliders',
  'category-collection': 'featured-categories',
  'product-collection': 'featured-products',
  'promo-section': 'promotional-sections',
  menu: 'navigation',
  footer: 'footer',
  page: 'pages',
  article: 'blogs',
};
export const devices = ['Desktop', 'Tablet', 'Mobile'] as const;
export type Device = (typeof devices)[number];

const text = z.string().trim();
const required = text.min(1, 'Required');
const bool = z.boolean();
const count = z.number('Enter a whole number').int('Enter a whole number').nonnegative().max(1e9);
const optionalTime = z.union([z.literal(''), z.iso.datetime('Choose a date and time')]);
const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Use a colour such as #1a2b3c');
/** A media id, or an existing catalogue image. Never a script or an arbitrary scheme. */
export const imageRef = z
  .string()
  .max(400)
  .refine(
    (v) =>
      v === '' ||
      /^(med-[A-Za-z0-9-]+|\/product-photos\/[A-Za-z0-9._-]+|product-media:[A-Za-z0-9-]+|generated:[A-Za-z0-9:._-]+|data:image\/(png|jpe?g|webp);base64,[A-Za-z0-9+/=]+)$/.test(
        v,
      ),
    'Choose an image from the media library',
  );
const ids = z
  .array(required)
  .refine((v) => new Set(v).size === v.length, 'The same record is listed twice');

export const destinationTypes = [
  'None',
  'Product',
  'Product Category',
  'Brand',
  'Seller Store',
  'Promotional Campaign',
  'Product Collection',
  'CMS Page',
  'Blog Article',
  'Internal Route',
  'External URL',
] as const;
export type DestinationType = (typeof destinationTypes)[number];
export const reservedPaths = [
  'admin',
  'api',
  'login',
  'checkout',
  'cart',
  'account',
  'products',
  'category',
  'brands',
  'stores',
  'campaigns',
  'collections',
  'pages',
  'blog',
  'search',
  'assets',
];
export const safeInternal = (v: string) =>
  /^\/(?!\/)[A-Za-z0-9\-._~/?=&#%]*$/.test(v) && !v.includes('..');
export function safeExternal(v: string) {
  try {
    const u = new URL(v);
    return u.protocol === 'https:' && !u.username && !u.password && !!u.hostname.includes('.');
  } catch {
    return false;
  }
}
export const destinationSchema = z
  .object({ type: z.enum(destinationTypes), ref: text.max(500) })
  .superRefine((d, ctx) => {
    const bad = (message: string) => ctx.addIssue({ code: 'custom', path: ['ref'], message });
    if (d.type === 'None') return;
    if (!d.ref) return bad('Choose a destination');
    if (d.type === 'Internal Route' && !safeInternal(d.ref))
      bad('Use a relative path such as /offers');
    if (d.type === 'External URL' && !safeExternal(d.ref)) bad('Use a full https:// address');
  });
export type Destination = z.infer<typeof destinationSchema>;
export const noDestination: Destination = { type: 'None', ref: '' };

export const slugSchema = text
  .min(1, 'Enter a slug')
  .max(120)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase letters, numbers and single hyphens');

// Banners

export const placements = [
  'Homepage Hero',
  'Homepage Promotional Section',
  'Category Page',
  'Product Listing Page',
  'Product Details Page',
  'Seller Storefront',
  'Campaign Landing Page',
  'Header Announcement Bar',
] as const;
export const aspects = ['16:5', '16:9', '3:1', '4:3', '1:1'] as const;
const colSet = z.object({
  desktop: z.number().int().min(1).max(8),
  tablet: z.number().int().min(1).max(6),
  mobile: z.number().int().min(1).max(4),
});
export const bannerSchema = z
  .object({
    name: required.max(120),
    code: text
      .transform((v) => v.toUpperCase())
      .pipe(
        z
          .string()
          .regex(/^[A-Z0-9][A-Z0-9-]{2,29}$/, 'Use 3 to 30 capital letters, digits or hyphens'),
      ),
    placement: z.enum(placements),
    desktopImage: imageRef,
    tabletImage: imageRef,
    mobileImage: imageRef,
    alt: text.max(200),
    focal: z.object({ x: z.number().min(0).max(100), y: z.number().min(0).max(100) }),
    heading: text.max(120),
    subtitle: text.max(160),
    description: text.max(400),
    ctaLabel: text.max(40),
    cta: destinationSchema,
    textPosition: z.enum(['Left', 'Center', 'Right']),
    textAlign: z.enum(['Left', 'Center', 'Right']),
    background: hex,
    textColor: hex,
    overlayColor: hex,
    overlayOpacity: z.number('Enter a number').int().min(0).max(90),
    fit: z.enum(['Cover', 'Contain']),
    aspect: z.enum(aspects),
    order: count.max(999),
    devices: z.array(z.enum(devices)).min(1, 'Choose at least one device'),
    from: optionalTime,
    to: optionalTime,
    campaignId: text,
  })
  .superRefine((b, ctx) => {
    const issue = (path: string, message: string) =>
      ctx.addIssue({ code: 'custom', path: [path], message });
    if (!b.desktopImage) issue('desktopImage', 'Add a desktop image');
    if (b.ctaLabel && b.cta.type === 'None') issue('cta', 'Choose where the button goes');
    if (!b.ctaLabel && b.cta.type !== 'None') issue('ctaLabel', 'Add the button label');
    if (b.from && b.to && b.from >= b.to) issue('to', 'The end must be after the start');
  });
export type Banner = z.infer<typeof bannerSchema>;

export const sliderSchema = z.object({
  name: required.max(120),
  placement: z.enum(['Homepage Hero', 'Category Page', 'Campaign Landing Page']),
  autoplay: bool,
  interval: z.number('Enter seconds').int().min(3, 'At least 3 seconds').max(20),
  transition: z.enum(['Slide', 'Fade']),
  arrows: bool,
  dots: bool,
  pauseOnHover: bool,
  height: z.object({
    desktop: z.enum(['Short', 'Medium', 'Tall']),
    tablet: z.enum(['Short', 'Medium', 'Tall']),
    mobile: z.enum(['Short', 'Medium', 'Tall']),
  }),
  items: z
    .array(
      z.object({
        id: required,
        bannerId: required,
        order: count.max(999),
        enabled: bool,
        from: optionalTime,
        to: optionalTime,
        devices: z.array(z.enum(devices)).min(1),
      }),
    )
    .max(12, 'A slider can hold 12 slides'),
});
export type Slider = z.infer<typeof sliderSchema>;

export const categoryCollectionSchema = z.object({
  name: required.max(120),
  title: text.max(120),
  categoryIds: ids,
  layout: z.enum(['Grid', 'Carousel', 'Featured Tiles']),
  columns: colSet,
  imageStyle: z.enum(['Rounded', 'Square', 'Circle']),
  from: optionalTime,
  to: optionalTime,
});
export type CategoryCollection = z.infer<typeof categoryCollectionSchema>;

export const collectionTypes = [
  'Manually Selected Products',
  'Featured Products',
  'Best Sellers',
  'Trending Products',
  'New Arrivals',
  'Top-rated Products',
  'Category-specific Products',
  'Brand-specific Products',
  'Seller-specific Products',
  'Discounted Products',
  'Flash Sale Products',
] as const;
export const productSorts = [
  'Collection default',
  'Newest',
  'Price: low to high',
  'Price: high to low',
  'Name',
] as const;
export const productCollectionSchema = z
  .object({
    name: required.max(120),
    type: z.enum(collectionTypes),
    title: text.max(120),
    description: text.max(300),
    productIds: ids,
    categoryIds: ids,
    brandIds: ids,
    sellerIds: ids,
    minPrice: count,
    maxPrice: count,
    minRating: z.number('Enter a rating').min(0).max(5),
    stock: z.enum(['Any', 'In stock only']),
    promotion: z.enum(['Any', 'Discounted only']),
    sort: z.enum(productSorts),
    max: z.number('Enter a number').int().min(1).max(24),
    layout: z.enum(['Grid', 'Carousel']),
    columns: colSet,
    from: optionalTime,
    to: optionalTime,
  })
  .superRefine((c, ctx) => {
    const issue = (path: string, message: string) =>
      ctx.addIssue({ code: 'custom', path: [path], message });
    if (c.type === 'Manually Selected Products' && !c.productIds.length)
      issue('productIds', 'Select at least one product');
    if (c.type === 'Category-specific Products' && !c.categoryIds.length)
      issue('categoryIds', 'Select a category');
    if (c.type === 'Brand-specific Products' && !c.brandIds.length)
      issue('brandIds', 'Select a brand');
    if (c.type === 'Seller-specific Products' && !c.sellerIds.length)
      issue('sellerIds', 'Select a seller');
    if (c.maxPrice && c.minPrice > c.maxPrice)
      issue('maxPrice', 'The maximum price is below the minimum');
  });
export type ProductCollection = z.infer<typeof productCollectionSchema>;

export const promoKinds = [
  'Flash Sale',
  'Seasonal Campaign',
  'Festival Offer',
  'Category Discount',
  'Seller Promotion',
  'Coupon Highlight',
  'Free Shipping Offer',
  'BOGO Offer',
  'Limited-time Deal',
] as const;
export const promoSectionSchema = z.object({
  name: required.max(120),
  kind: z.enum(promoKinds),
  campaignId: text,
  promotionIds: ids,
  bannerIds: ids,
  productCollectionId: text,
  title: text.max(120),
  text: text.max(300),
  ctaLabel: text.max(40),
  cta: destinationSchema,
  countdown: bool,
  layout: z.enum(['Banner with products', 'Split banner', 'Offer cards']),
  policy: z.enum(['Hide when unavailable', 'Show as unavailable']),
  from: optionalTime,
  to: optionalTime,
});
export type PromoSection = z.infer<typeof promoSectionSchema>;

// Navigation and footer

export const menuLocations = [
  'Primary Header Menu',
  'Secondary Header Menu',
  'Mobile Navigation Menu',
  'Category Mega Menu',
  'Account Navigation Preview',
  'Footer Menu',
] as const;
export const menuItemSchema = z.object({
  id: required,
  parentId: text,
  label: required.max(60),
  destination: destinationSchema,
  icon: imageRef,
  badge: text.max(16),
  order: count.max(999),
  visible: bool,
  devices: z.array(z.enum(devices)).min(1),
  newTab: bool,
  categoryIds: ids,
});
export type MenuItem = z.infer<typeof menuItemSchema>;
export const menuSchema = z
  .object({
    name: required.max(120),
    location: z.enum(menuLocations),
    megaColumns: z.number().int().min(2).max(6),
    items: z.array(menuItemSchema).max(200),
  })
  .superRefine((m, ctx) => {
    const byId = new Map(m.items.map((i) => [i.id, i]));
    if (byId.size !== m.items.length)
      ctx.addIssue({ code: 'custom', path: ['items'], message: 'Two items share an identifier' });
    m.items.forEach((item, n) => {
      if (item.parentId && !byId.has(item.parentId))
        ctx.addIssue({
          code: 'custom',
          path: ['items', n, 'parentId'],
          message: 'The parent item does not exist',
        });
      const seen = new Set<string>();
      for (let x: MenuItem | undefined = item; x; x = byId.get(x.parentId)) {
        if (seen.has(x.id))
          return ctx.addIssue({
            code: 'custom',
            path: ['items', n, 'parentId'],
            message: 'A menu item cannot be its own ancestor',
          });
        seen.add(x.id);
      }
    });
  });
export type Menu = z.infer<typeof menuSchema>;
export const depthOf = (items: MenuItem[], id: string) => {
  let d = 1;
  const byId = new Map(items.map((i) => [i.id, i]));
  for (
    let x = byId.get(id);
    x?.parentId && byId.has(x.parentId) && d < 50;
    x = byId.get(x.parentId)
  )
    d++;
  return d;
};

export const socials = ['Facebook', 'Instagram', 'X', 'YouTube', 'LinkedIn'] as const;
export const footerSchema = z.object({
  logo: imageRef,
  description: text.max(300),
  contact: z.object({
    address: text.max(200),
    email: text.max(120),
    phone: text.max(40),
    hours: text.max(120),
  }),
  layout: z.enum(['Two columns', 'Three columns', 'Four columns']),
  mobileAccordion: bool,
  columns: z
    .array(
      z.object({
        id: required,
        title: required.max(60),
        enabled: bool,
        menuId: text,
        links: z
          .array(
            z.object({ id: required, label: required.max(60), destination: destinationSchema }),
          )
          .max(20),
      }),
    )
    .max(6),
  social: z.array(z.object({ network: z.enum(socials), url: text })).max(8),
  newsletter: z.object({ enabled: bool, title: text.max(80), text: text.max(200) }),
  paymentMethods: z.array(z.enum(paymentMethods)),
  showPayments: bool,
  shippingInfo: text.max(200),
  copyright: required.max(200),
});
export type Footer = z.infer<typeof footerSchema>;

// Content blocks

const blockBase = { id: required };
const simpleBlock = z.discriminatedUnion('type', [
  z.object({
    ...blockBase,
    type: z.literal('heading'),
    level: z.number().int().min(2).max(4),
    text: required.max(200),
  }),
  z.object({ ...blockBase, type: z.literal('paragraph'), text: text.max(5000) }),
  z.object({ ...blockBase, type: z.literal('rich'), html: text.max(20000) }),
  z.object({
    ...blockBase,
    type: z.literal('image'),
    mediaId: imageRef,
    alt: text.max(200),
    caption: text.max(200),
  }),
  z.object({ ...blockBase, type: z.literal('gallery'), mediaIds: z.array(imageRef).max(12) }),
  z.object({ ...blockBase, type: z.literal('video'), mediaId: text, caption: text.max(200) }),
  z.object({
    ...blockBase,
    type: z.literal('button'),
    label: required.max(40),
    destination: destinationSchema,
    style: z.enum(['Primary', 'Outline']),
  }),
  z.object({
    ...blockBase,
    type: z.literal('link'),
    label: required.max(80),
    destination: destinationSchema,
  }),
  z.object({ ...blockBase, type: z.literal('divider') }),
  z.object({
    ...blockBase,
    type: z.literal('faq'),
    items: z
      .array(
        z.object({
          id: required,
          question: required.max(200),
          answer: required.max(2000),
          category: text.max(60),
          enabled: bool,
        }),
      )
      .max(50),
  }),
  z.object({
    ...blockBase,
    type: z.literal('list'),
    ordered: bool,
    items: z.array(text.max(300)).max(30),
  }),
  z.object({
    ...blockBase,
    type: z.literal('table'),
    headers: z.array(text.max(60)).min(1).max(8),
    rows: z.array(z.array(text.max(200))).max(30),
  }),
  z.object({ ...blockBase, type: z.literal('banner'), bannerId: text }),
  z.object({ ...blockBase, type: z.literal('products'), collectionId: text }),
  z.object({ ...blockBase, type: z.literal('categories'), collectionId: text }),
]);
export type SimpleBlock = z.infer<typeof simpleBlock>;
export const blockSchema = z.union([
  simpleBlock,
  z.object({
    ...blockBase,
    type: z.literal('columns'),
    left: z.array(simpleBlock).max(10),
    right: z.array(simpleBlock).max(10),
  }),
]);
export type Block = z.infer<typeof blockSchema>;
export const blockTypes = [
  'heading',
  'paragraph',
  'rich',
  'image',
  'gallery',
  'video',
  'button',
  'link',
  'divider',
  'faq',
  'list',
  'table',
  'columns',
  'banner',
  'products',
  'categories',
] as const;
export const blockNames: Record<(typeof blockTypes)[number], string> = {
  heading: 'Heading',
  paragraph: 'Paragraph',
  rich: 'Rich text',
  image: 'Image',
  gallery: 'Image gallery',
  video: 'Video',
  button: 'Button',
  link: 'Link',
  divider: 'Divider',
  faq: 'FAQ accordion',
  list: 'List',
  table: 'Table',
  columns: 'Two columns',
  banner: 'Promotional banner',
  products: 'Product collection',
  categories: 'Category collection',
};
/** Rich text is stored after the sanitiser. Anything that could run code is refused, not repaired. */
export const unsafeMarkup =
  /<\s*(script|iframe|object|embed|style|link|meta|form|base|svg|math)\b|\son[a-z]+\s*=|javascript:|vbscript:|data:text\/html/i;

export const pageTypes = [
  'About',
  'Contact',
  'FAQ',
  'Help Center',
  'Policy',
  'Guidelines',
  'General',
] as const;
export const pageSchema = z.object({
  title: required.max(160),
  slug: slugSchema,
  type: z.enum(pageTypes),
  shortDescription: text.max(300),
  blocks: z.array(blockSchema).max(80),
  featuredImage: imageRef,
  template: z.enum(['Standard', 'Narrow', 'Full width']),
  demoContent: bool,
});
export type Page = z.infer<typeof pageSchema>;
export const articleSchema = z.object({
  title: required.max(160),
  slug: slugSchema,
  excerpt: text.max(300),
  blocks: z.array(blockSchema).max(80),
  featuredImage: imageRef,
  authorId: required,
  categoryId: text,
  tags: z.array(text.max(30)).max(12),
  relatedProductIds: ids,
  relatedCategoryIds: ids,
  relatedArticleIds: ids,
  demoContent: bool,
});
export type Article = z.infer<typeof articleSchema>;
/** Documented assumption: 200 words a minute, at least one minute. */
export const wordsPerMinute = 200;

// Homepage

const sectionBase = {
  id: required,
  name: required.max(80),
  title: text.max(120),
  subtitle: text.max(160),
  description: text.max(400),
  enabled: bool,
  devices: z.array(z.enum(devices)).min(1, 'Choose at least one device'),
  from: optionalTime,
  to: optionalTime,
  spacing: z.enum(['None', 'Compact', 'Comfortable', 'Spacious']),
  container: z.enum(['Narrow', 'Default', 'Wide', 'Full width']),
  background: z.enum(['Default', 'Muted', 'Primary', 'Dark']),
  align: z.enum(['Left', 'Center']),
  ctaLabel: text.max(40),
  cta: destinationSchema,
  columns: colSet,
};
const sect = <T extends string, C extends z.ZodType>(type: T, config: C) =>
  z.object({ ...sectionBase, type: z.literal(type), config });
const collection = z.object({ collectionId: text });
export const sectionSchema = z.discriminatedUnion('type', [
  sect('hero-slider', z.object({ sliderId: text })),
  sect('full-width-banner', z.object({ bannerId: text })),
  sect('split-banner', z.object({ bannerIds: z.array(text).max(2) })),
  sect('category-grid', collection),
  sect('category-carousel', collection),
  sect('featured-products', collection),
  sect('trending-products', collection),
  sect('best-sellers', collection),
  sect('new-arrivals', collection),
  sect('flash-sale-products', z.object({ promoSectionId: text })),
  sect('brand-showcase', z.object({ brandIds: ids, max: z.number().int().min(1).max(12) })),
  sect('featured-sellers', z.object({ sellerIds: ids })),
  sect('recommendations', collection),
  sect('promotional-campaign', z.object({ promoSectionId: text })),
  sect(
    'image-text',
    z.object({
      image: imageRef,
      alt: text.max(200),
      body: text.max(800),
      imageSide: z.enum(['Left', 'Right']),
    }),
  ),
  sect('rich-text', z.object({ html: text.max(8000) })),
  sect(
    'benefits',
    z.object({
      items: z
        .array(
          z.object({
            icon: z.enum(['Truck', 'Shield', 'Refresh', 'Headset', 'Tag']),
            title: required.max(60),
            text: text.max(160),
          }),
        )
        .max(6),
    }),
  ),
  sect(
    'testimonials',
    z.object({
      items: z
        .array(z.object({ quote: required.max(240), name: required.max(60), role: text.max(60) }))
        .max(6),
    }),
  ),
  sect('blog-highlights', z.object({ count: z.number().int().min(1).max(6), categoryId: text })),
  sect('newsletter', z.object({ buttonLabel: required.max(30) })),
  sect('spacer', z.object({ height: z.enum(['Small', 'Medium', 'Large']) })),
]);
export type Section = z.infer<typeof sectionSchema>;
export type SectionType = Section['type'];
export const homepageSchema = z
  .object({ sections: z.array(sectionSchema) })
  .superRefine((h, ctx) => {
    if (new Set(h.sections.map((s) => s.id)).size !== h.sections.length)
      ctx.addIssue({
        code: 'custom',
        path: ['sections'],
        message: 'Two sections share an identifier',
      });
  });
export type Homepage = z.infer<typeof homepageSchema>;

export const contentSchemas = {
  homepage: homepageSchema,
  banner: bannerSchema,
  slider: sliderSchema,
  'category-collection': categoryCollectionSchema,
  'product-collection': productCollectionSchema,
  'promo-section': promoSectionSchema,
  menu: menuSchema,
  footer: footerSchema,
  page: pageSchema,
  article: articleSchema,
} as const;
export type Contents = {
  homepage: Homepage;
  banner: Banner;
  slider: Slider;
  'category-collection': CategoryCollection;
  'product-collection': ProductCollection;
  'promo-section': PromoSection;
  menu: Menu;
  footer: Footer;
  page: Page;
  article: Article;
};

// Records

export type Entry<K extends Kind = Kind> = {
  id: string;
  kind: K;
  title: string;
  /** Page and article slugs, banner codes. Used for uniqueness and links. */
  key: string;
  status: Status;
  draft: Contents[K];
  publishedVersion: number | null;
  latest: number;
  /** Raised on every save. A stale editor sends the number it loaded. */
  revision: number;
  note: string;
  createdBy: string;
  updatedBy: string;
  createdAt: string;
  updatedAt: string;
  publishedAt: string;
  unpublishedAt: string;
};
export type Version = {
  id: string;
  entryId: string;
  kind: Kind;
  number: number;
  snapshot: unknown;
  notes: string;
  createdBy: string;
  createdAt: string;
  publishedAt: string;
};
export const mediaTypes = ['Image', 'Video', 'Document'] as const;
export type MediaAsset = {
  id: string;
  name: string;
  displayName: string;
  type: (typeof mediaTypes)[number];
  mime: string;
  size: number;
  width: number;
  height: number;
  duration: number;
  /** A catalogue image path or a reference into the browser media store. */
  ref: string;
  alt: string;
  caption: string;
  description: string;
  folderId: string;
  tags: string[];
  uploadedBy: string;
  uploadedAt: string;
  updatedAt: string;
};
export type Folder = { id: string; name: string; parentId: string };
export const seoTypes = [
  'Homepage',
  'CMS Page',
  'Product',
  'Category',
  'Brand',
  'Seller Storefront',
  'Blog Article',
  'Promotional Campaign',
] as const;
export type SeoType = (typeof seoTypes)[number];
export const seoSchema = z.object({
  entityType: z.enum(seoTypes),
  entityId: required,
  title: text.max(120),
  description: text.max(320),
  canonical: text
    .max(300)
    .refine(
      (v) => v === '' || safeInternal(v) || safeExternal(v),
      'Use a relative path or an https address',
    ),
  index: bool,
  follow: bool,
  ogTitle: text.max(120),
  ogDescription: text.max(320),
  ogImage: imageRef,
  structured: z.enum(['None', 'WebPage', 'Article', 'FAQPage', 'Product', 'Organization']),
});
export type Seo = z.infer<typeof seoSchema> & { id: string; updatedAt: string };
export const redirectSchema = z.object({
  source: text.regex(/^\/[A-Za-z0-9\-._~/]*$/, 'Use a path that starts with /').max(200),
  destination: text
    .max(300)
    .refine((v) => safeInternal(v) || safeExternal(v), 'Use a relative path or an https address'),
  type: z.enum(['Permanent (301)', 'Temporary (302)']),
  active: bool,
});
export type Redirect = z.infer<typeof redirectSchema> & {
  id: string;
  createdAt: string;
  updatedAt: string;
};
export type Schedule = {
  id: string;
  entryId: string;
  kind: Kind;
  title: string;
  version: number;
  publishAt: string;
  unpublishAt: string;
  timeZone: string;
  status: 'Pending' | 'Executed' | 'Cancelled' | 'Failed';
  error: string;
  createdBy: string;
  createdAt: string;
  executedAt: string;
};
export type Activity = {
  id: string;
  entityType: string;
  entityId: string;
  type: string;
  description: string;
  previous: string;
  next: string;
  by: string;
  date: string;
};
export type BlogCategory = { id: string; name: string; slug: string; description: string };
export const authors = [
  { id: 'author-editorial', name: 'Editorial Team' },
  { id: 'author-guides', name: 'Buying Guides Desk' },
] as const;

export const timeZones = [
  'Asia/Kolkata',
  'Asia/Dubai',
  'Asia/Singapore',
  'Europe/London',
  'America/New_York',
  'UTC',
] as const;
export const settingsSchema = z.object({
  language: z.enum(['English', 'Hindi']),
  timeZone: z.enum(timeZones),
  template: z.enum(['Standard', 'Narrow', 'Full width']),
  defaultStatus: z.enum(['Draft', 'Pending Review']),
  requireReview: bool,
  maxSections: z.number().int().min(1).max(60),
  container: z.enum(['Narrow', 'Default', 'Wide', 'Full width']),
  spacing: z.enum(['None', 'Compact', 'Comfortable', 'Spacious']),
  productColumns: z.number().int().min(1).max(6),
  categoryColumns: z.number().int().min(1).max(8),
  recommended: z.object({
    hero: text.max(20),
    promo: text.max(20),
    announcement: text.max(20),
    category: text.max(20),
  }),
  aspect: z.enum(aspects),
  maxImageMb: z.number().min(0.1).max(20),
  requireAlt: bool,
  overlayOpacity: z.number().int().min(0).max(90),
  autoplay: bool,
  interval: z.number().int().min(3).max(20),
  dots: bool,
  transition: z.enum(['Slide', 'Fade']),
  allowedTypes: z.array(z.string()).min(1),
  maxVideoMb: z.number().min(1).max(200),
  maxAttachments: z.number().int().min(1).max(40),
  storageWarningMb: z.number().min(1).max(5000),
  titlePattern: text.max(120).refine((v) => v.includes('{title}'), 'Include {title}'),
  defaultDescription: text.max(320),
  defaultOgImage: imageRef,
  defaultIndex: bool,
  schedules: bool,
  validateBeforePublish: bool,
  versionRetention: z.number().int().min(5).max(200),
  menuDepth: z.number().int().min(1).max(5),
  approvedDomains: z.array(text).max(30),
  latency: count.max(5000),
});
export type Settings = z.infer<typeof settingsSchema>;

export type Store = {
  version: 1;
  seeded: boolean;
  revision: number;
  sequence: number;
  entries: Entry[];
  versions: Version[];
  media: MediaAsset[];
  folders: Folder[];
  seo: Seo[];
  redirects: Redirect[];
  schedules: Schedule[];
  blogCategories: BlogCategory[];
  activity: Activity[];
  settings: Settings;
};

// Issues found by the integrity service

export type Issue = { severity: 'error' | 'warning'; path: string; message: string };
export type Validation = { ok: boolean; errors: Issue[]; warnings: Issue[] };

// Commands

const id = required;
export const commandSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('save'),
    kind: z.enum(kinds),
    id: text,
    data: z.unknown(),
    revision: z.number().int().nullable(),
    notes: text.max(300),
  }),
  z.object({ action: z.literal('review'), id }),
  z.object({ action: z.literal('approve'), id }),
  z.object({ action: z.literal('publish'), id, notes: text.max(300) }),
  z.object({ action: z.literal('unpublish'), id }),
  z.object({ action: z.literal('archive'), id }),
  z.object({ action: z.literal('restore'), id, version: z.number().int().positive() }),
  z.object({ action: z.literal('delete'), id }),
  z.object({ action: z.literal('duplicate'), id }),
  z.object({
    action: z.literal('schedule'),
    id,
    publishAt: z.iso.datetime(),
    unpublishAt: optionalTime,
    timeZone: z.enum(timeZones),
  }),
  z.object({
    action: z.literal('scheduleEdit'),
    id,
    publishAt: z.iso.datetime(),
    unpublishAt: optionalTime,
    timeZone: z.enum(timeZones),
  }),
  z.object({ action: z.literal('scheduleCancel'), id }),
  z.object({ action: z.literal('simulate'), at: z.iso.datetime(), id: text.optional() }),
  z.object({
    action: z.literal('mediaCreate'),
    data: z.object({
      name: required.max(200),
      mime: required.max(100),
      size: count,
      width: count,
      height: count,
      duration: count,
      ref: required.max(400),
      alt: text.max(200),
      folderId: text,
      tags: z.array(text.max(30)).max(12),
    }),
  }),
  z.object({
    action: z.literal('mediaUpdate'),
    id,
    data: z.object({
      displayName: required.max(200),
      alt: text.max(200),
      caption: text.max(200),
      description: text.max(500),
      folderId: text,
      tags: z.array(text.max(30)).max(12),
    }),
  }),
  z.object({ action: z.literal('mediaDelete'), id }),
  z.object({ action: z.literal('folderSave'), id: text, name: required.max(60), parentId: text }),
  z.object({ action: z.literal('folderDelete'), id }),
  z.object({ action: z.literal('seoSave'), data: seoSchema }),
  z.object({ action: z.literal('redirectSave'), id: text, data: redirectSchema }),
  z.object({
    action: z.literal('blogCategorySave'),
    id: text,
    name: required.max(60),
    description: text.max(200),
  }),
  z.object({ action: z.literal('settings'), data: settingsSchema }),
]);
export type Command = z.infer<typeof commandSchema>;
export type SaveCommand = Extract<Command, { action: 'save' }>;

export const lists = {
  overview: 'cms/summary',
  analytics: 'cms/analytics',
  banners: 'cms/banners',
  'hero-sliders': 'cms/sliders',
  'featured-categories': 'cms/category-collections',
  'featured-products': 'cms/product-collections',
  'promotional-sections': 'cms/promotional-sections',
  navigation: 'cms/menus',
  pages: 'cms/pages',
  blogs: 'cms/articles',
  media: 'cms/media',
  seo: 'cms/seo',
  redirects: 'cms/redirects',
  publishing: 'cms/schedules',
  activity: 'cms/activity',
  issues: 'cms/issues',
} as const;
export type Section2 = keyof typeof lists;
export const kindList: Record<Exclude<Kind, 'homepage' | 'footer'>, Section2> = {
  banner: 'banners',
  slider: 'hero-sliders',
  'category-collection': 'featured-categories',
  'product-collection': 'featured-products',
  'promo-section': 'promotional-sections',
  menu: 'navigation',
  page: 'pages',
  article: 'blogs',
};

// Read models

export type Resolved = {
  mode: 'draft' | 'published';
  at: string;
  device: Device;
};
export type EntryDetail<K extends Kind = Kind> = {
  entry: Entry<K>;
  /** The content that applies in this mode. */
  published: Contents[K] | null;
  versions: Omit<Version, 'snapshot'>[];
  effective: Effective;
  validation: Validation;
  usedBy: { kind: Kind; id: string; title: string }[];
  schedule: Schedule | null;
  activity: Activity[];
  seo: Seo | null;
};
export type Effective = 'Visible' | 'Not started' | 'Expired' | 'Not published' | 'Hidden';
export type Config = {
  settings: Settings;
  products: {
    id: string;
    name: string;
    slug: string;
    sellerId: string;
    categoryId: string;
    brandId: string;
    image: string;
    eligible: boolean;
  }[];
  categories: {
    id: string;
    name: string;
    slug: string;
    path: string;
    parentId: string;
    visible: boolean;
    image: string;
  }[];
  brands: { id: string; name: string; slug: string; active: boolean }[];
  sellers: { id: string; name: string; slug: string; active: boolean }[];
  campaigns: { id: string; name: string; code: string; status: string }[];
  promotions: { id: string; name: string; code: string; status: string; type: string }[];
  entries: {
    id: string;
    kind: Kind;
    title: string;
    key: string;
    status: Status;
    effective: Effective;
  }[];
  media: MediaAsset[];
  folders: Folder[];
  blogCategories: BlogCategory[];
};
