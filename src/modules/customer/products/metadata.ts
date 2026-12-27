import { useEffect } from 'react';
import { useMetadata } from '../catalog/service';
import type { Config } from '../types';
import type { Details, Variant } from './model';
import { ratingSummary } from './domain';
export const crumbs = (d: Details) => [
  { name: 'Home', to: '/' },
  ...d.path.map((c) => ({ name: c.name, to: '/category/' + c.slug })),
  { name: d.product.name, to: '/product/' + d.product.slug },
];
export function useProductMetadata(d: Details, v: Variant | undefined, config: Config) {
  const title = d.seo.title + ' | ' + config.name;
  useMetadata(title, d.seo.description);
  useEffect(() => {
    const url = location.origin + location.pathname;
    const src = [
      v?.image,
      d.seo.image,
      ...d.gallery.filter((m) => !m.video).map((m) => m.src),
    ].find((s) => s && /^(https?:\/\/|\/(?!\/))/i.test(s));
    const image =
      src && URL.canParse(src, location.origin) ? new URL(src, location.origin).href : undefined;
    const tags = Object.entries({
      title,
      description: d.seo.description,
      url,
      type: 'product',
      ...(image ? { image } : {}),
    }).map(([name, content]) => {
      const meta = document.createElement('meta');
      meta.setAttribute('property', 'og:' + name);
      meta.content = content;
      return meta;
    });
    const rating = ratingSummary(d.reviews);
    const json = document.createElement('script');
    json.type = 'application/ld+json';
    json.textContent = JSON.stringify({
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'Product',
          name: d.product.name,
          description: d.seo.description,
          image,
          brand: d.product.brand || undefined,
          sku: v?.sku,
          url,
          offers: v
            ? {
                '@type': 'Offer',
                price: (v.price / 100).toFixed(2),
                priceCurrency: config.currency,
                availability: 'https://schema.org/' + (v.limit ? 'InStock' : 'OutOfStock'),
                url: location.href,
              }
            : undefined,
          aggregateRating: rating.count
            ? { '@type': 'AggregateRating', ratingValue: rating.average, reviewCount: rating.count }
            : undefined,
        },
        {
          '@type': 'BreadcrumbList',
          itemListElement: crumbs(d).map((c, i) => ({
            '@type': 'ListItem',
            position: i + 1,
            name: c.name,
            item: location.origin + c.to,
          })),
        },
      ],
    });
    document.head.append(...tags, json);
    return () => {
      tags.forEach((t) => t.remove());
      json.remove();
    };
  }, [title, d, v, config.currency]);
}
