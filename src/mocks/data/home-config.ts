import type {
  Banner,
  Campaign,
  Highlight,
  Kind,
  Section,
  SEO,
} from '@/modules/customer/home/model';
// Adapter for a future published CMS snapshot. No CMS editor or offer engine exists here.
export type HomepageConfig = {
  sections: Section[];
  hero: Banner[];
  promos: Banner[];
  campaigns: Campaign[];
  services: Highlight[];
  seo: SEO;
};
const defaults: [Kind, string, number][] = [
  ['hero', 'Product spotlight', 4],
  ['categories', 'Shop by category', 6],
  ['services', 'Shopping services', 4],
  ['deals', 'Flash deals', 4],
  ['trending', 'Popular this week', 4],
  ['promos', 'Explore collections', 3],
  ['arrivals', 'New arrivals', 4],
  ['best', 'Best sellers', 4],
  ['brands', 'Featured brands', 8],
  ['recommended', 'Picks for you', 4],
  ['sellers', 'Meet the stores', 3],
  ['collection', 'Explore by category', 4],
  ['recent', 'Recently viewed', 6],
  ['newsletter', 'Stay in the loop', 1],
];
export const fallback: HomepageConfig = {
  sections: defaults.map(([kind, title, limit], order) => ({
    id: kind,
    kind,
    title,
    limit,
    order,
    status: 'published',
    autoplay: kind === 'hero' ? 8000 : undefined,
  })),
  hero: [],
  promos: [],
  services: [],
  campaigns: [],
  seo: { description: 'Explore products, independent stores and brands across the marketplace.' },
};
