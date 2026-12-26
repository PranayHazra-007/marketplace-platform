import type { Kind } from '../types/domain';
import type {
  RArticle,
  RBanner,
  RCategoryCollection,
  RFooter,
  RHomepage,
  RMenu,
  RPage,
  RProductCollection,
  RPromo,
  RSlider,
} from '../types/storefront';
import { useDevice } from './context';
import { HomepageView } from './registry';
import {
  BannerView,
  Blocks,
  CategoriesView,
  FooterView,
  Header,
  Img,
  ProductsView,
  PromoView,
  Slider,
} from './parts';

const widths = { Narrow: 720, Standard: 960, 'Full width': 0 } as const;
export function PageView({ page }: { page: RPage }) {
  return (
    <article
      style={{
        maxWidth: widths[page.template as 'Standard'] || undefined,
        margin: '0 auto',
        padding: '28px 20px',
      }}
    >
      <h1 style={{ fontSize: 32, fontWeight: 700 }}>{page.title}</h1>
      {page.shortDescription && (
        <p style={{ color: 'var(--muted-foreground)' }}>{page.shortDescription}</p>
      )}
      {page.demoContent && (
        <p
          role="note"
          style={{
            margin: '10px 0',
            padding: 8,
            borderRadius: 8,
            background: 'var(--subtle)',
            fontSize: 12,
          }}
        >
          Demonstration content. It needs review before production use.
        </p>
      )}
      {page.featuredImage && (
        <Img
          src={page.featuredImage}
          alt=""
          style={{ width: '100%', maxHeight: 360, borderRadius: 12, margin: '12px 0' }}
        />
      )}
      <Blocks blocks={page.blocks} />
    </article>
  );
}
export function ArticleView({ article: a }: { article: RArticle }) {
  return (
    <article style={{ maxWidth: 760, margin: '0 auto', padding: '28px 20px' }}>
      <p style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>
        {a.category} · {a.readingMinutes} min read · {a.author}
      </p>
      <h1 style={{ fontSize: 32, fontWeight: 700 }}>{a.title}</h1>
      {a.demoContent && (
        <p
          role="note"
          style={{
            margin: '10px 0',
            padding: 8,
            borderRadius: 8,
            background: 'var(--subtle)',
            fontSize: 12,
          }}
        >
          Original sample article. Demonstration content, not verified editorial material.
        </p>
      )}
      {a.featuredImage && (
        <Img
          src={a.featuredImage}
          alt=""
          style={{ width: '100%', maxHeight: 380, borderRadius: 12, margin: '12px 0' }}
        />
      )}
      <Blocks blocks={a.blocks} />
      {a.relatedProducts.length > 0 && (
        <>
          <h2 style={{ fontSize: 20, fontWeight: 700, marginTop: 24 }}>Related products</h2>
          <ProductsView
            collection={{
              id: 'related',
              title: 'Related products',
              description: '',
              layout: 'Grid',
              columns: { desktop: 3, tablet: 2, mobile: 1 },
              products: a.relatedProducts,
            }}
          />
        </>
      )}
    </article>
  );
}
/** Renders whatever a record resolves to. Used by every preview in Admin and by the future website. */
export function EntryView({ kind, resolved }: { kind: Kind; resolved: unknown }) {
  const device = useDevice();
  const pad = (n: React.ReactNode) => (
    <div style={{ padding: device === 'Mobile' ? 12 : 24 }}>{n}</div>
  );
  switch (kind) {
    case 'banner':
      return pad(<BannerView banner={resolved as RBanner} />);
    case 'slider':
      return pad(<Slider slider={resolved as RSlider} />);
    case 'category-collection':
      return pad(<CategoriesView collection={resolved as RCategoryCollection} />);
    case 'product-collection':
      return pad(<ProductsView collection={resolved as RProductCollection} />);
    case 'promo-section':
      return pad(
        <PromoView promo={resolved as RPromo} columns={{ desktop: 4, tablet: 2, mobile: 2 }} />,
      );
    case 'menu': {
      const m = resolved as RMenu;
      return <Header menus={[{ ...m, location: 'Primary Header Menu' }]} announcements={[]} />;
    }
    case 'footer':
      return <FooterView footer={resolved as RFooter} />;
    case 'page':
      return <PageView page={resolved as RPage} />;
    case 'article':
      return <ArticleView article={resolved as RArticle} />;
    default:
      return <HomepageView sections={(resolved as RHomepage).sections} />;
  }
}
