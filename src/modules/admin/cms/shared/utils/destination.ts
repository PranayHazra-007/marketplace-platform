import type { DestinationType } from '../types/domain';

/**
 * The one rule for turning a destination into a storefront path. The Customer Website must call the
 * same function, so a link never depends on a string that CMS copied.
 */
export function storefrontHref(type: DestinationType, key: string): string {
  switch (type) {
    case 'Product':
      return '/products/' + key;
    case 'Product Category':
      return '/category/' + key;
    case 'Brand':
      return '/brands/' + key;
    case 'Seller Store':
      return '/stores/' + key;
    case 'Promotional Campaign':
      return '/campaigns/' + key;
    case 'Product Collection':
      return '/collections/' + key;
    case 'CMS Page':
      return '/pages/' + key;
    case 'Blog Article':
      return '/blog/' + key;
    case 'Internal Route':
    case 'External URL':
      return key;
    default:
      return '';
  }
}
export type Link = {
  href: string;
  label: string;
  available: boolean;
  reason: string;
  external: boolean;
};
export const noLink: Link = { href: '', label: '', available: true, reason: '', external: false };
