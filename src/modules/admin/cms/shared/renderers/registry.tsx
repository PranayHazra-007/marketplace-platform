import { Headset, RefreshCw, ShieldCheck, Tag, Truck } from 'lucide-react';
import type { CSSProperties, ReactNode } from 'react';
import { noDestination, type Section, type SectionType } from '../types/domain';
import type {
  RBanner,
  RCategoryCollection,
  RProductCollection,
  RPromo,
  RSection,
  RSlider,
} from '../types/storefront';
import { sanitizeRich } from '../utils/rich';
import { useDevice } from './context';
import {
  Anchor,
  BannerView,
  CategoriesView,
  Empty,
  Img,
  ProductsView,
  PromoView,
  Slider,
} from './parts';

const icons = { Truck, Shield: ShieldCheck, Refresh: RefreshCw, Headset, Tag };
const cols = { desktop: 4, tablet: 2, mobile: 2 };
type Props = { section: RSection };
const data = <T,>(s: RSection) => s.data as T;
const none = (t: string) => <Empty text={t} />;

type Def = {
  type: SectionType;
  label: string;
  group: 'Banners' | 'Catalogue' | 'Promotions' | 'Content' | 'Layout';
  help: string;
  config: () => Record<string, unknown>;
  render: (p: Props) => ReactNode;
};
const collection = (label: string) => ({ collectionId: '', label });
void collection;
export const sectionDefs: Def[] = [
  {
    type: 'hero-slider',
    label: 'Hero slider',
    group: 'Banners',
    help: 'A rotating set of banners.',
    config: () => ({ sliderId: '' }),
    render: ({ section }) => {
      const d = data<{ slider: RSlider | null }>(section);
      return d.slider ? <Slider slider={d.slider} /> : none('Choose a published hero slider.');
    },
  },
  {
    type: 'full-width-banner',
    label: 'Full-width banner',
    group: 'Banners',
    help: 'One banner across the page.',
    config: () => ({ bannerId: '' }),
    render: ({ section }) => {
      const d = data<{ banners: RBanner[] }>(section);
      return d.banners[0] ? (
        <BannerView banner={d.banners[0]} />
      ) : (
        none('Choose a banner that is live at this date.')
      );
    },
  },
  {
    type: 'split-banner',
    label: 'Split promotional banner',
    group: 'Banners',
    help: 'Two banners side by side.',
    config: () => ({ bannerIds: [] }),
    render: ({ section }) => <Split banners={data<{ banners: RBanner[] }>(section).banners} />,
  },
  {
    type: 'category-grid',
    label: 'Category grid',
    group: 'Catalogue',
    help: 'A grid of featured categories.',
    config: () => ({ collectionId: '' }),
    render: ({ section }) => <Cats section={section} />,
  },
  {
    type: 'category-carousel',
    label: 'Category carousel',
    group: 'Catalogue',
    help: 'Featured categories in a carousel.',
    config: () => ({ collectionId: '' }),
    render: ({ section }) => <Cats section={section} carousel />,
  },
  {
    type: 'featured-products',
    label: 'Featured products',
    group: 'Catalogue',
    help: 'A product collection.',
    config: () => ({ collectionId: '' }),
    render: ({ section }) => <Prods section={section} />,
  },
  {
    type: 'trending-products',
    label: 'Trending products',
    group: 'Catalogue',
    help: 'Orders in the last 14 days.',
    config: () => ({ collectionId: '' }),
    render: ({ section }) => <Prods section={section} />,
  },
  {
    type: 'best-sellers',
    label: 'Best sellers',
    group: 'Catalogue',
    help: 'Units on non-cancelled mock orders.',
    config: () => ({ collectionId: '' }),
    render: ({ section }) => <Prods section={section} />,
  },
  {
    type: 'new-arrivals',
    label: 'New arrivals',
    group: 'Catalogue',
    help: 'The newest published products.',
    config: () => ({ collectionId: '' }),
    render: ({ section }) => <Prods section={section} />,
  },
  {
    type: 'recommendations',
    label: 'Product recommendations',
    group: 'Catalogue',
    help: 'A curated or rule-based collection.',
    config: () => ({ collectionId: '' }),
    render: ({ section }) => <Prods section={section} />,
  },
  {
    type: 'flash-sale-products',
    label: 'Flash sale products',
    group: 'Promotions',
    help: 'A promotional section with a countdown.',
    config: () => ({ promoSectionId: '' }),
    render: ({ section }) => <PromoS section={section} />,
  },
  {
    type: 'promotional-campaign',
    label: 'Promotional campaign',
    group: 'Promotions',
    help: 'Offers and banners of a campaign.',
    config: () => ({ promoSectionId: '' }),
    render: ({ section }) => <PromoS section={section} />,
  },
  {
    type: 'brand-showcase',
    label: 'Brand showcase',
    group: 'Catalogue',
    help: 'Brand logos.',
    config: () => ({ brandIds: [], max: 6 }),
    render: ({ section }) => {
      const d = data<{ brands: { id: string; name: string; logo: string; href: string }[] }>(
        section,
      );
      return d.brands.length ? (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))',
            gap: 12,
          }}
        >
          {d.brands.map((b) => (
            <a
              key={b.id}
              href={b.href}
              onClick={(e) => e.preventDefault()}
              style={{
                textAlign: 'center',
                border: '1px solid var(--border)',
                borderRadius: 10,
                padding: 10,
              }}
            >
              <Img
                src={b.logo}
                alt={b.name + ' logo'}
                fit="contain"
                style={{ width: '100%', height: 54 }}
              />
              <div style={{ fontSize: 12, marginTop: 4 }}>{b.name}</div>
            </a>
          ))}
        </div>
      ) : (
        none('Choose active brands.')
      );
    },
  },
  {
    type: 'featured-sellers',
    label: 'Featured sellers',
    group: 'Catalogue',
    help: 'Active seller stores.',
    config: () => ({ sellerIds: [] }),
    render: ({ section }) => {
      const d = data<{
        sellers: { id: string; name: string; logo: string; banner: string; href: string }[];
      }>(section);
      return d.sellers.length ? (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))',
            gap: 12,
          }}
        >
          {d.sellers.map((x) => (
            <a
              key={x.id}
              href={x.href}
              onClick={(e) => e.preventDefault()}
              style={{ border: '1px solid var(--border)', borderRadius: 12, padding: 12 }}
            >
              <Img
                src={x.logo || x.banner}
                alt={x.name}
                style={{ width: '100%', height: 90, borderRadius: 8 }}
              />
              <strong style={{ display: 'block', marginTop: 6 }}>{x.name}</strong>
            </a>
          ))}
        </div>
      ) : (
        none('Choose stores that are active.')
      );
    },
  },
  {
    type: 'image-text',
    label: 'Image and text',
    group: 'Content',
    help: 'A picture beside a short text.',
    config: () => ({ image: '', alt: '', body: '', imageSide: 'Left' }),
    render: ({ section }) => <ImageText section={section} />,
  },
  {
    type: 'rich-text',
    label: 'Rich text',
    group: 'Content',
    help: 'Formatted text. Scripts are never allowed.',
    config: () => ({ html: '<p>Write something here.</p>' }),
    render: ({ section }) => (
      <div
        style={{ lineHeight: 1.65 }}
        dangerouslySetInnerHTML={{ __html: sanitizeRich(data<{ html: string }>(section).html) }}
      />
    ),
  },
  {
    type: 'benefits',
    label: 'Benefits and services',
    group: 'Content',
    help: 'Icons with a short promise.',
    config: () => ({
      items: [
        { icon: 'Truck', title: 'Fast delivery', text: 'Across the country' },
        { icon: 'Shield', title: 'Secure payments', text: 'Simulated in this demo' },
      ],
    }),
    render: ({ section }) => <Benefits section={section} />,
  },
  {
    type: 'testimonials',
    label: 'Customer testimonials (sample)',
    group: 'Content',
    help: 'Clearly labelled sample content.',
    config: () => ({
      items: [
        {
          quote: 'Sample quote for layout only.',
          name: 'Sample customer',
          role: 'Demonstration content',
        },
      ],
    }),
    render: ({ section }) => <Quotes section={section} />,
  },
  {
    type: 'blog-highlights',
    label: 'Blog highlights',
    group: 'Content',
    help: 'Latest published articles.',
    config: () => ({ count: 3, categoryId: '' }),
    render: ({ section }) => {
      const d = data<{
        articles: {
          id: string;
          title: string;
          slug: string;
          excerpt: string;
          featuredImage: string;
          readingMinutes: number;
        }[];
      }>(section);
      return d.articles.length ? (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
            gap: 14,
          }}
        >
          {d.articles.map((a) => (
            <a
              key={a.id}
              href={'/blog/' + a.slug}
              onClick={(e) => e.preventDefault()}
              style={{ border: '1px solid var(--border)', borderRadius: 12, overflow: 'hidden' }}
            >
              <Img src={a.featuredImage} alt="" style={{ width: '100%', aspectRatio: '16 / 9' }} />
              <div style={{ padding: 12 }}>
                <strong>{a.title}</strong>
                <p style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>
                  {a.readingMinutes} min read
                </p>
              </div>
            </a>
          ))}
        </div>
      ) : (
        none('No published article yet.')
      );
    },
  },
  {
    type: 'newsletter',
    label: 'Newsletter subscription (preview)',
    group: 'Content',
    help: 'A preview. Nothing is subscribed.',
    config: () => ({ buttonLabel: 'Subscribe' }),
    render: ({ section }) => (
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <input
          disabled
          aria-label="Email address (preview)"
          placeholder="you@example.com"
          style={{
            padding: 8,
            border: '1px solid var(--border-strong)',
            borderRadius: 8,
            minWidth: 220,
          }}
        />
        <button
          disabled
          style={{
            padding: '8px 16px',
            borderRadius: 8,
            background: 'var(--primary)',
            color: 'var(--primary-foreground)',
          }}
        >
          {data<{ buttonLabel: string }>(section).buttonLabel}
        </button>
        <small style={{ width: '100%', color: 'var(--muted-foreground)' }}>
          Preview only. No subscription is created.
        </small>
      </div>
    ),
  },
  {
    type: 'spacer',
    label: 'Spacing',
    group: 'Layout',
    help: 'Empty vertical space.',
    config: () => ({ height: 'Medium' }),
    render: ({ section }) => (
      <div
        aria-hidden="true"
        style={{
          height: { Small: 16, Medium: 40, Large: 80 }[data<{ height: 'Small' }>(section).height],
        }}
      />
    ),
  },
];
export const sectionDef = (type: SectionType) => sectionDefs.find((d) => d.type === type)!;
export function makeSection(type: SectionType, id: string): Section {
  const d = sectionDef(type);
  return {
    id,
    type,
    name: d.label,
    title: '',
    subtitle: '',
    description: '',
    enabled: true,
    devices: ['Desktop', 'Tablet', 'Mobile'],
    from: '',
    to: '',
    spacing: 'Comfortable',
    container: 'Default',
    background: 'Default',
    align: 'Left',
    ctaLabel: '',
    cta: noDestination,
    columns: cols,
    config: d.config(),
  } as Section;
}
function Split({ banners }: { banners: RBanner[] }) {
  const device = useDevice();
  if (!banners.length) return none('Choose up to two live banners.');
  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: device === 'Mobile' ? '1fr' : 'repeat(2, minmax(0, 1fr))',
        gap: 12,
      }}
    >
      {banners.map((b) => (
        <BannerView key={b.id} banner={b} />
      ))}
    </div>
  );
}
function Cats({ section, carousel }: Props & { carousel?: boolean }) {
  const c = data<{ collection: RCategoryCollection | null }>(section).collection;
  return c ? (
    <CategoriesView
      collection={carousel ? { ...c, layout: 'Carousel' } : c}
      columns={section.columns}
    />
  ) : (
    none('Choose a live category collection.')
  );
}
function Prods({ section }: Props) {
  const c = data<{ collection: RProductCollection | null }>(section).collection;
  return c ? (
    <ProductsView collection={c} columns={section.columns} />
  ) : (
    none('Choose a live product collection.')
  );
}
function PromoS({ section }: Props) {
  const p = data<{ promo: RPromo | null }>(section).promo;
  return p ? (
    <PromoView promo={p} columns={section.columns} />
  ) : (
    none('This promotion is hidden because it is not available.')
  );
}
function ImageText({ section }: Props) {
  const d = data<{ src: string; alt: string; body: string; side: 'Left' | 'Right' }>(section);
  const device = useDevice();
  const img = (
    <Img
      src={d.src}
      alt={d.alt}
      style={{ width: '100%', aspectRatio: '4 / 3', borderRadius: 12 }}
    />
  );
  const text = (
    <div style={{ alignSelf: 'center', lineHeight: 1.65, whiteSpace: 'pre-wrap' }}>{d.body}</div>
  );
  return (
    <div
      style={{
        display: 'grid',
        gap: 24,
        gridTemplateColumns: device === 'Mobile' ? '1fr' : '1fr 1fr',
      }}
    >
      {d.side === 'Left' || device === 'Mobile' ? (
        <>
          {img}
          {text}
        </>
      ) : (
        <>
          {text}
          {img}
        </>
      )}
    </div>
  );
}
function Benefits({ section }: Props) {
  const device = useDevice();
  const items = data<{ items: { icon: keyof typeof icons; title: string; text: string }[] }>(
    section,
  ).items;
  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns:
          'repeat(' +
          (device === 'Mobile' ? 1 : Math.min(4, items.length || 1)) +
          ', minmax(0, 1fr))',
        gap: 16,
      }}
    >
      {items.map((i) => {
        const I = icons[i.icon];
        return (
          <div key={i.title} style={{ display: 'flex', gap: 10 }}>
            <I size={26} aria-hidden="true" />
            <div>
              <strong>{i.title}</strong>
              <div style={{ fontSize: 13, color: 'var(--muted-foreground)' }}>{i.text}</div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
function Quotes({ section }: Props) {
  const items = data<{ items: { quote: string; name: string; role: string }[] }>(section).items;
  return (
    <div>
      <p style={{ fontSize: 12, color: 'var(--muted-foreground)', marginBottom: 8 }}>
        Sample content, not real customer reviews.
      </p>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
          gap: 12,
        }}
      >
        {items.map((i, n) => (
          <blockquote
            key={n}
            style={{ border: '1px solid var(--border)', borderRadius: 12, padding: 14 }}
          >
            “{i.quote}”
            <footer style={{ marginTop: 6, fontSize: 12 }}>
              {i.name} · {i.role}
            </footer>
          </blockquote>
        ))}
      </div>
    </div>
  );
}
const pad = { None: 0, Compact: 16, Comfortable: 40, Spacious: 72 } as const;
const width = { Narrow: 720, Default: 1152, Wide: 1400, 'Full width': 0 } as const;
const bg: Record<string, CSSProperties> = {
  Default: {},
  Muted: { background: 'var(--subtle)' },
  Primary: { background: 'var(--primary)', color: 'var(--primary-foreground)' },
  Dark: { background: '#0f172a', color: '#fff' },
};
/** One section with its heading and call to action. The registry picks the body by type. */
export function SectionView({ section: s }: Props) {
  const def = sectionDef(s.type);
  return (
    <section
      aria-label={s.name}
      style={{ ...bg[s.background], paddingBlock: pad[s.spacing], opacity: s.hidden ? 0.5 : 1 }}
    >
      <div
        style={{
          maxWidth: width[s.container] || undefined,
          marginInline: 'auto',
          paddingInline: s.container === 'Full width' ? 0 : 20,
          textAlign: s.align === 'Center' ? 'center' : 'left',
        }}
      >
        {s.hidden && (
          <div role="status" style={{ marginBottom: 8, fontSize: 12, fontWeight: 600 }}>
            Not shown to customers: {s.hidden}
          </div>
        )}
        {(s.title || s.subtitle || s.description || (s.ctaLabel && s.cta)) && (
          <div
            style={{
              marginBottom: 16,
              display: 'flex',
              justifyContent: 'space-between',
              gap: 12,
              flexWrap: 'wrap',
              alignItems: 'end',
            }}
          >
            <div>
              {s.title && <h2 style={{ fontSize: 26, fontWeight: 700 }}>{s.title}</h2>}
              {s.subtitle && <p style={{ fontSize: 15 }}>{s.subtitle}</p>}
              {s.description && <p style={{ fontSize: 13, opacity: 0.85 }}>{s.description}</p>}
            </div>
            {s.ctaLabel && s.cta && (
              <Anchor link={s.cta} className="underline text-sm font-semibold">
                {s.ctaLabel} →
              </Anchor>
            )}
          </div>
        )}
        {def.render({ section: s })}
      </div>
    </section>
  );
}
export const HomepageView = ({ sections }: { sections: RSection[] }) => (
  <div>
    {sections.length ? (
      sections.map((s) => <SectionView key={s.id} section={s} />)
    ) : (
      <div style={{ padding: 40 }}>
        <Empty text="No section is visible at this date and on this device." />
      </div>
    )}
  </div>
);
