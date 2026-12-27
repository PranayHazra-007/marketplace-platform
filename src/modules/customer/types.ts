export type LinkItem = { title: string; to: string };
export type Config = {
  name: string;
  logo?: string;
  currency: string;
  locale: string;
  timeZone: string;
};
export type Metadata = {
  description?: string;
  metaTitle?: string;
  metaDescription?: string;
  count?: number;
  featured?: boolean;
  banner?: string | null;
};
export type Category = Metadata & {
  slug: string;
  name: string;
  image: string | null;
  icon: string;
  featured?: boolean;
  children: Category[];
};
export type Brand = Metadata & { slug: string; name: string; logo: string | null };
export type Product = {
  publicId?: string;
  summary?: string;
  specs?: string[];
  slug: string;
  name: string;
  category: string;
  categorySlug: string;
  brand: string;
  store: string;
  image: string;
  alt: string;
  art: number | null;
  min: number;
  max: number;
  mrp: number | null;
  secondary?: string;
  featured?: boolean;
  variants?: number;
  publishedAt?: string | null;
  reviews?: number;
  rating: number | null;
  available: boolean;
};
export type Announcement = {
  id: string;
  message: string;
  link?: LinkItem;
  dismissible: boolean;
  active: boolean;
};
export type FooterData = {
  groups: { title: string; links: LinkItem[] }[];
  social: LinkItem[];
  email?: string;
  phone?: string;
  payments: string[];
};
export type StoreData = {
  config: Config;
  navigation: LinkItem[];
  categories: Category[];
  brands: Brand[];
  products: Product[];
  announcements: Announcement[];
  banners: { image: string; alt: string; link?: LinkItem }[];
  footer: FooterData;
};
export function flatten(items: Category[]): Category[] {
  return items.flatMap((c) => [c, ...flatten(c.children)]);
}
