import type { Product } from '../types';
export type Media = { src: string; alt: string; art?: number | null; video?: boolean };
export type Selection = Record<string, string>;
export type Axis = {
  id: string;
  name: string;
  group: string;
  options: { id: string; label: string; hex?: string; image?: string | null; default: boolean }[];
};
export type Spec = { group: string; name: string; value: string };
export type Variant = {
  id: string;
  sku: string;
  choice: Selection;
  image: string | null;
  price: number;
  mrp: number | null;
  limit: number;
  low: boolean;
  specs: Spec[];
};
export type Offer = {
  title: string;
  terms: string;
  code?: string;
  minimum?: number;
  expires: string;
  variantIds?: string[];
};
export type Review = {
  id: string;
  author: string;
  rating: number;
  title: string;
  body: string;
  date: string;
  verified: boolean;
  variant?: string;
  images: Media[];
};
export type Details = {
  id: string;
  product: Product;
  model: string;
  brandSlug: string;
  path: { name: string; slug: string }[];
  description: string;
  gallery: Media[];
  axes: Axis[];
  variants: Variant[];
  specs: Spec[];
  store: {
    reference: string;
    name: string;
    description?: string;
    logo?: string | null;
    rating?: number;
    reviews?: number;
  };
  taxInclusive: boolean;
  policies: Spec[];
  physical: boolean;
  handling: number;
  freeShipping: boolean;
  offers: Offer[];
  refreshAt?: number;
  reviews: Review[];
  related: Product[];
  recent: Product[];
  seo: { title: string; description: string; image: string | null };
};
export type PurchaseSelection = {
  productId: string;
  variantId?: string;
  skuId: string;
  seller: string;
  quantity: number;
  price: number;
  choice: Selection;
};
export type Actions = {
  cart?: (input: PurchaseSelection) => void;
  buy?: (input: PurchaseSelection) => void;
  wishlist?: { selected: boolean; busy: boolean; toggle: (productId: string) => void };
};
export type DeliveryRequest = { slug: string; skuId: string; quantity: number; pin: string };
export type Delivery = {
  status: 'unknown' | 'available' | 'unavailable';
  days?: [number, number];
  charge?: number;
  cod?: boolean;
};
