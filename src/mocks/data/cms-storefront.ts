import type { Device } from '@/modules/admin/cms/shared/types/domain';
import { check } from '@/modules/admin/orders/shared/domain';
import {
  articleOf,
  categoryCollectionOf,
  context,
  footerOf,
  homepageOf,
  liveArticles,
  menuOf,
  pageOf,
  productCollectionOf,
  snapshotOf,
} from './cms-resolve';
import { readCms } from './cms-store';

/**
 * The read-only contracts of the future Customer Website. They resolve published content only, at the
 * current time. Drafts, internal notes, schedules and version history never appear in an answer.
 */
export function storefront(resource: string, key: string, q: Record<string, string>) {
  const device = (['Desktop', 'Tablet', 'Mobile'].includes(q.device) ? q.device : undefined) as
    Device | undefined;
  const ctx = context('published', new Date().toISOString(), device, readCms());
  const live = (kind: string) =>
    ctx.s.entries.filter(
      (e) =>
        e.kind === kind &&
        e.publishedVersion !== null &&
        e.status !== 'Archived' &&
        e.status !== 'Unpublished',
    );
  switch (resource) {
    case 'homepage':
      return homepageOf(ctx);
    case 'navigation':
      return { menus: live('menu').flatMap((e) => menuOf(ctx, e.id) ?? []) };
    case 'footer': {
      const f = footerOf(ctx);
      check(f, 'The footer is not published.');
      return f;
    }
    case 'pages': {
      const pages = live('page').flatMap((e) => pageOf(ctx, e.id) ?? []);
      if (!key) return { pages: pages.map(({ blocks, ...p }) => (void blocks, p)) };
      const p = pages.find((x) => x.slug === key);
      check(p, 'Page not found.');
      return p;
    }
    case 'articles': {
      const list = liveArticles(ctx);
      if (!key) {
        const tag = q.tag?.toLowerCase();
        return {
          articles: list
            .filter(
              (a) =>
                (!q.category || a.category === q.category) &&
                (!tag || a.tags.some((t) => t.toLowerCase() === tag)),
            )
            .map(({ blocks, ...a }) => (void blocks, a)),
        };
      }
      const a = list.find((x) => x.slug === key);
      check(a, 'Article not found.');
      return articleOf(ctx, a.id);
    }
    case 'collections': {
      const e = ctx.s.entries.find((x) => x.id === key);
      check(e && e.publishedVersion !== null, 'Collection not found.');
      const r =
        e.kind === 'product-collection'
          ? productCollectionOf(ctx, key)
          : e.kind === 'category-collection'
            ? categoryCollectionOf(ctx, key)
            : null;
      check(r, 'Collection not found.');
      return { kind: e.kind, ...r };
    }
    case 'seo': {
      const { settings, seo } = ctx.s;
      const row = (type: string, id: string, path: string, name: string, fallback: string) => {
        const o = seo.find((x) => x.entityType === type && x.entityId === id);
        return {
          path,
          title: o?.title || settings.titlePattern.replace('{title}', name),
          description: o?.description || fallback || settings.defaultDescription,
          canonical: o?.canonical || path,
          robots: (o ? o.index : settings.defaultIndex)
            ? 'index'
            : 'noindex' + ((o ? o.follow : true) ? ', follow' : ', nofollow'),
          openGraph: {
            title: o?.ogTitle || o?.title || name,
            description: o?.ogDescription || o?.description || fallback,
            image: ctx.media(o?.ogImage || settings.defaultOgImage),
          },
          structuredData: o?.structured ?? 'None',
        };
      };
      const items = [
        ...(ctx.s.entries.some((e) => e.id === 'homepage' && e.publishedVersion !== null)
          ? [row('Homepage', 'homepage', '/', 'Home', '')]
          : []),
        ...live('page').flatMap((e) =>
          pageOf(ctx, e.id)
            ? [
                row(
                  'CMS Page',
                  e.id,
                  '/pages/' + e.key,
                  e.title,
                  (snapshotOf(ctx.s, e) as { shortDescription: string }).shortDescription,
                ),
              ]
            : [],
        ),
        ...liveArticles(ctx).map((a) =>
          row('Blog Article', a.id, '/blog/' + a.slug, a.title, a.excerpt),
        ),
      ];
      return { items: q.path ? items.filter((i) => i.path === q.path) : items };
    }
    default:
      check(false, 'Not found.');
  }
}
