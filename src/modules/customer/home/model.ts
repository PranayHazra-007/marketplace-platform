import { z } from 'zod';
import type { Product, Brand, LinkItem } from '../types';
export type Kind =
  | 'hero'
  | 'categories'
  | 'services'
  | 'deals'
  | 'trending'
  | 'promos'
  | 'arrivals'
  | 'best'
  | 'brands'
  | 'recommended'
  | 'sellers'
  | 'collection'
  | 'recent'
  | 'newsletter';
export type Visibility = {
  enabled?: boolean;
  status: 'published' | 'draft' | 'archived';
  start?: string;
  end?: string;
  audience?: 'guest' | 'customer';
  device?: 'desktop' | 'mobile';
  order: number;
};
export type Section = Visibility & {
  id: string;
  kind: Kind;
  title: string;
  subtitle?: string;
  limit: number;
  cta?: LinkItem;
  category?: string;
  days?: number;
  featuredOnly?: boolean;
  selection?: string[];
  columns?: 1 | 2 | 3;
  autoplay?: number;
};
export type Banner = Visibility & {
  id: string;
  heading: string;
  message?: string;
  label?: string;
  image: string;
  mobile?: string;
  cta: LinkItem;
  secondary?: LinkItem;
  position?: 'right' | 'left';
  background?: string;
  product?: Product;
};
export type Campaign = Visibility & {
  title: string;
  description: string;
  end: string;
  automatic: boolean;
  prices: Record<string, number>;
};
export type Seller = {
  name: string;
  logo: string | null;
  banner: string | null;
  count: number;
  items: Product[];
  rating?: number;
};
export type Highlight = { title: string; description: string; link?: LinkItem };
export type Block = Section & {
  items?: Product[];
  banners?: Banner[];
  brands?: Brand[];
  stores?: Seller[];
  highlights?: Highlight[];
  failed?: boolean;
};
export type SEO = { title?: string; description: string; canonical?: string; image?: string };
export type HomeResponse = { sections: Block[]; seo: SEO; refreshAt?: number };
export const newsletter = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email('Enter a valid email address')),
  consent: z.boolean().refine(Boolean, 'Please agree to subscribe'),
});
export type Subscription = z.infer<typeof newsletter>;
export const visible = (v: Visibility, signed: boolean, mobile: boolean, now: number) =>
  v.enabled !== false &&
  v.status === 'published' &&
  (!v.start || Date.parse(v.start) <= now) &&
  (!v.end || Date.parse(v.end) > now) &&
  (!v.audience || v.audience === (signed ? 'customer' : 'guest')) &&
  (!v.device || v.device === (mobile ? 'mobile' : 'desktop'));
export const remaining = (end: string, now: number) =>
  Math.max(0, Math.ceil((Date.parse(end) - now) / 1000));

export const slideIndex = (position: number, count: number) =>
  count ? ((position % count) + count) % count : 0;
