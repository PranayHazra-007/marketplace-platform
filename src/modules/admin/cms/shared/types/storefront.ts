import type { Device, SectionType, SimpleBlock, Block } from './domain';

/** Read models for the storefront. They hold resolved values only: no draft, no internal notes. */
export type RLink = {
  href: string;
  label: string;
  available: boolean;
  reason: string;
  external: boolean;
  newTab?: boolean;
};
export type RBanner = {
  id: string;
  name: string;
  code: string;
  images: { desktop: string; tablet: string; mobile: string };
  alt: string;
  focal: { x: number; y: number };
  heading: string;
  subtitle: string;
  description: string;
  ctaLabel: string;
  cta: RLink | null;
  textPosition: 'Left' | 'Center' | 'Right';
  textAlign: 'Left' | 'Center' | 'Right';
  background: string;
  textColor: string;
  overlayColor: string;
  overlayOpacity: number;
  fit: 'Cover' | 'Contain';
  aspect: string;
  devices: Device[];
};
export type RSlider = {
  id: string;
  name: string;
  autoplay: boolean;
  interval: number;
  transition: 'Slide' | 'Fade';
  arrows: boolean;
  dots: boolean;
  pauseOnHover: boolean;
  height: Record<'desktop' | 'tablet' | 'mobile', 'Short' | 'Medium' | 'Tall'>;
  slides: RBanner[];
};
export type RCategory = { id: string; name: string; slug: string; image: string; href: string };
export type RCategoryCollection = {
  id: string;
  title: string;
  layout: 'Grid' | 'Carousel' | 'Featured Tiles';
  columns: { desktop: number; tablet: number; mobile: number };
  imageStyle: 'Rounded' | 'Square' | 'Circle';
  categories: RCategory[];
};
export type RProduct = {
  id: string;
  name: string;
  slug: string;
  href: string;
  image: string;
  index: number;
  price: number;
  mrp: number;
  promoPrice: number | null;
  promoLabel: string;
  rating: number | null;
  ratingCount: number;
  stock: number;
  brand: string;
  store: string;
};
export type RProductCollection = {
  id: string;
  title: string;
  description: string;
  layout: 'Grid' | 'Carousel';
  columns: { desktop: number; tablet: number; mobile: number };
  products: RProduct[];
};
export type RPromo = {
  id: string;
  kind: string;
  title: string;
  text: string;
  layout: 'Banner with products' | 'Split banner' | 'Offer cards';
  available: boolean;
  reason: string;
  countdownFrom: string;
  countdownTo: string;
  ctaLabel: string;
  cta: RLink | null;
  banners: RBanner[];
  offers: {
    id: string;
    name: string;
    code: string;
    type: string;
    status: string;
    ends: string;
    remaining: number | null;
  }[];
  products: RProductCollection | null;
};
export type RMenuItem = {
  id: string;
  label: string;
  link: RLink;
  badge: string;
  icon: string;
  devices: Device[];
  categories: RCategory[];
  children: RMenuItem[];
};
export type RMenu = {
  id: string;
  name: string;
  location: string;
  megaColumns: number;
  items: RMenuItem[];
};
export type RFooter = {
  logo: string;
  description: string;
  contact: { address: string; email: string; phone: string; hours: string };
  layout: 'Two columns' | 'Three columns' | 'Four columns';
  mobileAccordion: boolean;
  columns: { id: string; title: string; links: { id: string; label: string; link: RLink }[] }[];
  social: { network: string; url: string }[];
  newsletter: { enabled: boolean; title: string; text: string };
  paymentMethods: string[];
  shippingInfo: string;
  copyright: string;
};
type Extras = {
  src?: string;
  srcs?: string[];
  mime?: string;
  banner?: RBanner | null;
  products?: RProductCollection | null;
  categories?: RCategoryCollection | null;
  link?: RLink | null;
};
export type RSimple = SimpleBlock & Extras;
export type RBlock =
  | RSimple
  | (Omit<Extract<Block, { type: 'columns' }>, 'left' | 'right'> & {
      left: RSimple[];
      right: RSimple[];
    });
export type RPage = {
  id: string;
  title: string;
  slug: string;
  type: string;
  shortDescription: string;
  blocks: RBlock[];
  featuredImage: string;
  template: string;
  demoContent: boolean;
  publishedAt: string;
};
export type RArticle = {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  blocks: RBlock[];
  featuredImage: string;
  author: string;
  category: string;
  tags: string[];
  readingMinutes: number;
  publishedAt: string;
  demoContent: boolean;
  relatedProducts: RProduct[];
  relatedArticles: { id: string; title: string; slug: string }[];
};
export type RSection = {
  id: string;
  type: SectionType;
  name: string;
  title: string;
  subtitle: string;
  description: string;
  spacing: 'None' | 'Compact' | 'Comfortable' | 'Spacious';
  container: 'Narrow' | 'Default' | 'Wide' | 'Full width';
  background: 'Default' | 'Muted' | 'Primary' | 'Dark';
  align: 'Left' | 'Center';
  columns: { desktop: number; tablet: number; mobile: number };
  devices: Device[];
  ctaLabel: string;
  cta: RLink | null;
  /** Resolved content. Each renderer reads the shape of its own section type. */
  data: unknown;
  /** Present in an administrator preview only. */
  hidden?: string;
};
export type RHomepage = {
  mode: 'draft' | 'published';
  at: string;
  sections: RSection[];
  version: number | null;
};
