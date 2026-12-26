import { ChevronLeft, ChevronRight, Pause, Play, Star } from 'lucide-react';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type {
  RBanner,
  RBlock,
  RCategoryCollection,
  RFooter,
  RLink,
  RMenu,
  RProduct,
  RProductCollection,
  RPromo,
  RSimple,
  RSlider,
} from '../types/storefront';
import { sanitizeRich } from '../utils/rich';
import { columnsFor, price, useDevice, useReducedMotion, useRender } from './context';

export function Img({
  src,
  alt,
  className,
  style,
  fit = 'cover',
}: {
  src: string;
  alt: string;
  className?: string;
  style?: CSSProperties;
  fit?: 'cover' | 'contain';
}) {
  const { resolveImage } = useRender();
  const [url, set] = useState('');
  useEffect(() => {
    let alive = true;
    if (!src) return set('');
    void resolveImage(src)
      .then((u) => alive && set(u))
      .catch(() => alive && set(''));
    return () => {
      alive = false;
    };
  }, [src, resolveImage]);
  // A missing file shows a labelled placeholder, never a broken image icon.
  if (!url)
    return (
      <div
        role="img"
        aria-label={alt || 'Image unavailable'}
        className={className}
        style={{
          ...style,
          display: 'grid',
          placeItems: 'center',
          background: 'var(--subtle)',
          color: 'var(--muted-foreground)',
          fontSize: 12,
        }}
      >
        {src ? 'Image unavailable' : 'No image'}
      </div>
    );
  return (
    <img
      src={url}
      alt={alt}
      className={className}
      style={{ ...style, objectFit: fit }}
      loading="lazy"
    />
  );
}
export function Anchor({
  link,
  children,
  className,
  style,
}: {
  link: RLink | null;
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
}) {
  const { preview } = useRender();
  if (!link || !link.available || !link.href)
    return (
      <span
        className={className}
        style={style}
        title={link?.reason || undefined}
        aria-disabled={link ? true : undefined}
      >
        {children}
      </span>
    );
  return (
    <a
      href={link.href}
      className={className}
      style={style}
      {...(link.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
      onClick={preview ? (e) => e.preventDefault() : undefined}
    >
      {children}
    </a>
  );
}
const pos = { Left: 'flex-start', Center: 'center', Right: 'flex-end' } as const;
const heights = { Short: 220, Medium: 340, Tall: 460 } as const;
const ratio: Record<string, string> = {
  '16:5': '16 / 5',
  '16:9': '16 / 9',
  '3:1': '3 / 1',
  '4:3': '4 / 3',
  '1:1': '1 / 1',
};
export function BannerView({ banner: b, height }: { banner: RBanner; height?: number }) {
  const device = useDevice();
  const src =
    device === 'Desktop'
      ? b.images.desktop
      : device === 'Tablet'
        ? b.images.tablet
        : b.images.mobile;
  const fixed: CSSProperties = height
    ? { height }
    : { aspectRatio: device === 'Mobile' ? '4 / 3' : ratio[b.aspect] };
  return (
    <div
      style={{
        position: 'relative',
        overflow: 'hidden',
        background: b.background,
        color: b.textColor,
        borderRadius: 12,
        ...fixed,
      }}
    >
      <Img
        src={src}
        alt={b.alt}
        fit={b.fit === 'Cover' ? 'cover' : 'contain'}
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          objectPosition: b.focal.x + '% ' + b.focal.y + '%',
        }}
      />
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: 0,
          background: b.overlayColor,
          opacity: b.overlayOpacity / 100,
        }}
      />
      <div
        style={{
          position: 'relative',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: pos[b.textPosition],
          padding: device === 'Mobile' ? 16 : 40,
        }}
      >
        {(b.heading || b.subtitle || b.cta) && (
          <div
            style={{
              maxWidth: device === 'Mobile' ? '100%' : '46%',
              textAlign: b.textAlign.toLowerCase() as 'left',
            }}
          >
            {b.heading && (
              <h3
                style={{
                  fontSize: device === 'Mobile' ? 20 : 32,
                  fontWeight: 700,
                  lineHeight: 1.15,
                }}
              >
                {b.heading}
              </h3>
            )}
            {b.subtitle && (
              <p style={{ marginTop: 8, fontSize: device === 'Mobile' ? 13 : 16 }}>{b.subtitle}</p>
            )}
            {b.description && device === 'Desktop' && (
              <p style={{ marginTop: 6, fontSize: 13, opacity: 0.9 }}>{b.description}</p>
            )}
            {b.ctaLabel && b.cta && (
              <Anchor
                link={b.cta}
                className="inline-block"
                style={{
                  marginTop: 14,
                  padding: '8px 18px',
                  borderRadius: 8,
                  background: b.textColor,
                  color: b.background,
                  fontWeight: 600,
                  fontSize: 14,
                  opacity: b.cta.available ? 1 : 0.6,
                }}
              >
                {b.ctaLabel}
              </Anchor>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
/** Accessible carousel: keyboard arrows, a pause button that stops autoplay, no motion when reduced. */
export function Slider({ slider }: { slider: RSlider }) {
  const device = useDevice();
  const reduced = useReducedMotion();
  const [index, set] = useState(0);
  const [paused, setPaused] = useState(!slider.autoplay);
  const [hover, setHover] = useState(false);
  const n = slider.slides.length;
  const go = (i: number) => set(((i % n) + n) % n);
  useEffect(() => {
    if (paused || reduced || n < 2 || (hover && slider.pauseOnHover)) return;
    const t = setInterval(() => set((i) => (i + 1) % n), slider.interval * 1000);
    return () => clearInterval(t);
  }, [paused, reduced, n, hover, slider.interval, slider.pauseOnHover]);
  if (!n) return <Empty text="This slider has no visible slide." />;
  const height = heights[slider.height[device.toLowerCase() as 'desktop']];
  const motion = reduced
    ? 'none'
    : slider.transition === 'Fade'
      ? 'opacity 0.5s'
      : 'transform 0.5s';
  return (
    <section
      aria-roledescription="carousel"
      aria-label={slider.name}
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') go(index + 1);
        if (e.key === 'ArrowLeft') go(index - 1);
      }}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{ position: 'relative' }}
    >
      <div style={{ overflow: 'hidden', borderRadius: 12 }}>
        <div
          style={{
            display: slider.transition === 'Fade' ? 'grid' : 'flex',
            transform:
              slider.transition === 'Slide' ? 'translateX(-' + index * 100 + '%)' : undefined,
            transition: motion,
          }}
          aria-live={paused ? 'polite' : 'off'}
        >
          {slider.slides.map((b, i) => (
            <div
              key={b.id}
              role="group"
              aria-roledescription="slide"
              aria-label={i + 1 + ' of ' + n}
              aria-hidden={i !== index}
              style={{
                flex: '0 0 100%',
                gridArea: slider.transition === 'Fade' ? '1 / 1' : undefined,
                opacity: slider.transition === 'Fade' ? (i === index ? 1 : 0) : 1,
                transition: motion,
                pointerEvents: i === index ? 'auto' : 'none',
              }}
            >
              <BannerView banner={b} height={height} />
            </div>
          ))}
        </div>
      </div>
      <div
        className="flex items-center justify-center gap-3"
        style={{ position: 'absolute', left: 0, right: 0, bottom: 10 }}
      >
        {slider.autoplay && (
          <button
            type="button"
            aria-label={paused ? 'Start slideshow' : 'Pause slideshow'}
            onClick={() => setPaused(!paused)}
            className="rounded-full p-1.5"
            style={{ background: 'rgba(0,0,0,.55)', color: '#fff' }}
          >
            {paused ? <Play size={14} /> : <Pause size={14} />}
          </button>
        )}
        {slider.dots &&
          slider.slides.map((b, i) => (
            <button
              key={b.id}
              type="button"
              aria-label={'Show slide ' + (i + 1)}
              aria-current={i === index}
              onClick={() => go(i)}
              style={{
                width: 9,
                height: 9,
                borderRadius: 9,
                background: i === index ? '#fff' : 'rgba(255,255,255,.5)',
                border: '1px solid rgba(0,0,0,.3)',
              }}
            />
          ))}
      </div>
      {slider.arrows && n > 1 && (
        <>
          <button
            type="button"
            aria-label="Previous slide"
            onClick={() => go(index - 1)}
            className="rounded-full p-2"
            style={{
              position: 'absolute',
              left: 8,
              top: '50%',
              background: 'rgba(0,0,0,.55)',
              color: '#fff',
            }}
          >
            <ChevronLeft size={18} />
          </button>
          <button
            type="button"
            aria-label="Next slide"
            onClick={() => go(index + 1)}
            className="rounded-full p-2"
            style={{
              position: 'absolute',
              right: 8,
              top: '50%',
              background: 'rgba(0,0,0,.55)',
              color: '#fff',
            }}
          >
            <ChevronRight size={18} />
          </button>
        </>
      )}
    </section>
  );
}
export const Empty = ({ text }: { text: string }) => (
  <div
    role="status"
    style={{
      padding: 24,
      border: '1px dashed var(--border-strong)',
      borderRadius: 12,
      textAlign: 'center',
      color: 'var(--muted-foreground)',
      fontSize: 14,
    }}
  >
    {text}
  </div>
);
/** Grid on a fixed number of columns, or a scroll-snap carousel with buttons. */
export function Collection({
  columns,
  carousel,
  children,
  label,
}: {
  columns: number;
  carousel: boolean;
  children: ReactNode[];
  label: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  if (!carousel)
    return (
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(' + columns + ', minmax(0, 1fr))',
          gap: 16,
        }}
      >
        {children}
      </div>
    );
  const step = (d: number) =>
    ref.current?.scrollBy({ left: d * (ref.current.clientWidth * 0.8), behavior: 'smooth' });
  return (
    <div style={{ position: 'relative' }} role="group" aria-label={label}>
      <div
        ref={ref}
        tabIndex={0}
        style={{ display: 'flex', gap: 16, overflowX: 'auto', scrollSnapType: 'x mandatory' }}
      >
        {children.map((c, i) => (
          <div
            key={i}
            style={{
              flex: '0 0 calc((100% - ' + (columns - 1) * 16 + 'px) / ' + columns + ')',
              scrollSnapAlign: 'start',
            }}
          >
            {c}
          </div>
        ))}
      </div>
      <div className="mt-2 flex justify-end gap-2">
        <button
          type="button"
          aria-label={'Scroll ' + label + ' back'}
          onClick={() => step(-1)}
          className="rounded-full border p-1.5"
        >
          <ChevronLeft size={16} />
        </button>
        <button
          type="button"
          aria-label={'Scroll ' + label + ' forward'}
          onClick={() => step(1)}
          className="rounded-full border p-1.5"
        >
          <ChevronRight size={16} />
        </button>
      </div>
    </div>
  );
}
export function ProductCard({ p }: { p: RProduct }) {
  const { preview } = useRender();
  const shown = p.promoPrice ?? p.price;
  return (
    <a
      href={p.href}
      onClick={preview ? (e) => e.preventDefault() : undefined}
      style={{
        display: 'block',
        border: '1px solid var(--border)',
        borderRadius: 12,
        overflow: 'hidden',
        background: 'var(--card)',
      }}
    >
      <Img src={p.image} alt={p.name} style={{ width: '100%', aspectRatio: '1 / 1' }} />
      <div style={{ padding: 12 }}>
        <div style={{ fontSize: 14, fontWeight: 600, lineHeight: 1.25 }}>{p.name}</div>
        <div style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>{p.store}</div>
        <div
          style={{
            marginTop: 6,
            display: 'flex',
            gap: 8,
            alignItems: 'baseline',
            flexWrap: 'wrap',
          }}
        >
          <strong>{price(shown)}</strong>
          {(p.promoPrice !== null || p.mrp > p.price) && (
            <s style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>
              {price(p.promoPrice !== null ? p.price : p.mrp)}
            </s>
          )}
          {p.promoLabel && (
            <span style={{ fontSize: 11, color: 'var(--primary)', fontWeight: 600 }}>
              {p.promoLabel}
            </span>
          )}
        </div>
        {p.rating !== null && (
          <div
            style={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 3 }}
            aria-label={
              'Rated ' + p.rating.toFixed(1) + ' out of 5 from ' + p.ratingCount + ' reviews'
            }
          >
            <Star size={12} fill="currentColor" /> {p.rating.toFixed(1)}{' '}
            <span style={{ color: 'var(--muted-foreground)' }}>({p.ratingCount})</span>
          </div>
        )}
        {p.stock === 0 && (
          <div style={{ fontSize: 12, color: 'var(--destructive)' }}>Out of stock</div>
        )}
      </div>
    </a>
  );
}
export function ProductsView({
  collection: c,
  columns,
}: {
  collection: RProductCollection;
  columns?: { desktop: number; tablet: number; mobile: number };
}) {
  const device = useDevice();
  if (!c.products.length) return <Empty text="No product matches this collection right now." />;
  return (
    <Collection
      label={c.title || 'Products'}
      columns={columnsFor(columns ?? c.columns, device)}
      carousel={c.layout === 'Carousel'}
    >
      {c.products.map((p) => (
        <ProductCard key={p.id} p={p} />
      ))}
    </Collection>
  );
}
export function CategoriesView({
  collection: c,
  columns,
}: {
  collection: RCategoryCollection;
  columns?: { desktop: number; tablet: number; mobile: number };
}) {
  const device = useDevice();
  const { preview } = useRender();
  if (!c.categories.length) return <Empty text="No eligible category in this collection." />;
  const radius = c.imageStyle === 'Circle' ? '50%' : c.imageStyle === 'Rounded' ? 14 : 2;
  return (
    <Collection
      label={c.title || 'Categories'}
      columns={columnsFor(columns ?? c.columns, device)}
      carousel={c.layout === 'Carousel'}
    >
      {c.categories.map((x) => (
        <a
          key={x.id}
          href={x.href}
          onClick={preview ? (e) => e.preventDefault() : undefined}
          style={{ display: 'block', textAlign: 'center' }}
        >
          <Img
            src={x.image}
            alt={x.name}
            style={{
              width: '100%',
              aspectRatio: c.layout === 'Featured Tiles' ? '4 / 3' : '1 / 1',
              borderRadius: radius,
            }}
          />
          <div style={{ marginTop: 6, fontSize: 14, fontWeight: 600 }}>{x.name}</div>
        </a>
      ))}
    </Collection>
  );
}
function Countdown({ to }: { to: string }) {
  const [at, set] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => set(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const left = Math.max(0, Math.floor((Date.parse(to) - at) / 1000));
  if (!left) return <span>Ended</span>;
  const part = (n: number, l: string) => n + l;
  return (
    <time dateTime={to}>
      Ends in{' '}
      {[
        left >= 86400 && part(Math.floor(left / 86400), 'd'),
        part(Math.floor(left / 3600) % 24, 'h'),
        part(Math.floor(left / 60) % 60, 'm'),
        left < 86400 && part(left % 60, 's'),
      ]
        .filter(Boolean)
        .join(' ')}
    </time>
  );
}
export function PromoView({
  promo: p,
  columns,
}: {
  promo: RPromo;
  columns: { desktop: number; tablet: number; mobile: number };
}) {
  const device = useDevice();
  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div className="flex flex-wrap items-center gap-3">
        <span
          style={{
            fontSize: 12,
            fontWeight: 700,
            padding: '2px 8px',
            borderRadius: 6,
            background: 'var(--accent)',
            color: 'var(--accent-foreground)',
          }}
        >
          {p.kind}
        </span>
        {p.countdownTo && p.available && (
          <strong>
            <Countdown to={p.countdownTo} />
          </strong>
        )}
        {!p.available && (
          <strong role="status" style={{ color: 'var(--destructive)' }}>
            {p.reason || 'Currently unavailable'}
          </strong>
        )}
      </div>
      {p.text && <p style={{ fontSize: 14 }}>{p.text}</p>}
      {p.layout === 'Offer cards' ? (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns:
              'repeat(' +
              Math.min(columnsFor(columns, device), Math.max(1, p.offers.length)) +
              ', minmax(0, 1fr))',
            gap: 12,
          }}
        >
          {p.offers.map((o) => (
            <div
              key={o.id}
              style={{
                border: '1px solid var(--border)',
                borderRadius: 12,
                padding: 14,
                opacity: o.status === 'Active' ? 1 : 0.55,
              }}
            >
              <strong>{o.code || o.name}</strong>
              <div style={{ fontSize: 13 }}>{o.name}</div>
              <div style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>
                {o.status === 'Active'
                  ? 'Ends ' + new Date(o.ends).toLocaleDateString('en-IN')
                  : o.status}
              </div>
              {o.remaining !== null && o.status === 'Active' && (
                <div style={{ fontSize: 12 }}>{o.remaining} left</div>
              )}
            </div>
          ))}
        </div>
      ) : (
        p.banners.length > 0 && (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns:
                'repeat(' +
                (p.layout === 'Split banner' && device !== 'Mobile'
                  ? Math.min(2, p.banners.length)
                  : 1) +
                ', minmax(0, 1fr))',
              gap: 12,
            }}
          >
            {p.banners.map((b) => (
              <BannerView key={b.id} banner={b} />
            ))}
          </div>
        )
      )}
      {p.products && p.available && <ProductsView collection={p.products} columns={columns} />}
      {p.ctaLabel && p.cta && (
        <div>
          <Anchor
            link={p.cta}
            className="inline-block"
            style={{
              padding: '8px 18px',
              borderRadius: 8,
              background: 'var(--primary)',
              color: 'var(--primary-foreground)',
              fontWeight: 600,
            }}
          >
            {p.ctaLabel}
          </Anchor>
        </div>
      )}
    </div>
  );
}

// Page and article blocks

function Simple({ b }: { b: RSimple }) {
  const { preview } = useRender();
  switch (b.type) {
    case 'heading': {
      const Tag = ('h' + b.level) as 'h2';
      return (
        <Tag
          style={{
            fontSize: b.level === 2 ? 24 : b.level === 3 ? 20 : 17,
            fontWeight: 700,
            margin: '20px 0 8px',
          }}
        >
          {b.text}
        </Tag>
      );
    }
    case 'paragraph':
      return <p style={{ margin: '8px 0', lineHeight: 1.65 }}>{b.text}</p>;
    case 'rich':
      // Sanitised again here, so a renderer never trusts stored markup.
      return (
        <div
          className="cms-rich"
          style={{ lineHeight: 1.65 }}
          dangerouslySetInnerHTML={{ __html: sanitizeRich(b.html) }}
        />
      );
    case 'image':
      return (
        <figure style={{ margin: '14px 0' }}>
          <Img
            src={b.src ?? ''}
            alt={b.alt}
            style={{ width: '100%', maxHeight: 460, borderRadius: 10 }}
          />
          {b.caption && (
            <figcaption style={{ fontSize: 12, color: 'var(--muted-foreground)', marginTop: 4 }}>
              {b.caption}
            </figcaption>
          )}
        </figure>
      );
    case 'gallery':
      return (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))',
            gap: 8,
            margin: '12px 0',
          }}
        >
          {(b.srcs ?? []).map((s, i) => (
            <Img
              key={s + i}
              src={s}
              alt=""
              style={{ width: '100%', aspectRatio: '1 / 1', borderRadius: 8 }}
            />
          ))}
        </div>
      );
    case 'video':
      return b.src ? (
        <figure style={{ margin: '14px 0' }}>
          <video
            controls
            preload="metadata"
            src={b.src}
            style={{ width: '100%', borderRadius: 10 }}
            aria-label={b.caption || 'Video'}
          />
          {b.caption && <figcaption style={{ fontSize: 12 }}>{b.caption}</figcaption>}
        </figure>
      ) : (
        <Empty text="The video is unavailable." />
      );
    case 'button':
      return (
        <div style={{ margin: '12px 0' }}>
          <Anchor
            link={b.link ?? null}
            className="inline-block"
            style={{
              padding: '8px 18px',
              borderRadius: 8,
              fontWeight: 600,
              ...(b.style === 'Primary'
                ? { background: 'var(--primary)', color: 'var(--primary-foreground)' }
                : { border: '1px solid var(--border-strong)' }),
            }}
          >
            {b.label}
          </Anchor>
        </div>
      );
    case 'link':
      return (
        <p>
          <Anchor link={b.link ?? null} className="underline">
            {b.label}
          </Anchor>
        </p>
      );
    case 'divider':
      return <hr style={{ margin: '18px 0', borderColor: 'var(--border)' }} />;
    case 'faq':
      return (
        <div style={{ margin: '12px 0' }}>
          {b.items.map((i) => (
            <details
              key={i.id}
              style={{ borderBottom: '1px solid var(--border)', padding: '10px 0' }}
            >
              <summary style={{ cursor: 'pointer', fontWeight: 600 }}>{i.question}</summary>
              <p style={{ marginTop: 6, lineHeight: 1.6 }}>{i.answer}</p>
            </details>
          ))}
        </div>
      );
    case 'list': {
      const Tag = b.ordered ? 'ol' : 'ul';
      return (
        <Tag
          style={{ margin: '8px 0', paddingLeft: 22, listStyle: b.ordered ? 'decimal' : 'disc' }}
        >
          {b.items.map((x, i) => (
            <li key={i}>{x}</li>
          ))}
        </Tag>
      );
    }
    case 'table':
      return (
        <div style={{ overflowX: 'auto', margin: '12px 0' }}>
          <table style={{ borderCollapse: 'collapse', width: '100%', fontSize: 14 }}>
            <thead>
              <tr>
                {b.headers.map((h, i) => (
                  <th
                    key={i}
                    style={{
                      textAlign: 'left',
                      padding: 8,
                      borderBottom: '2px solid var(--border-strong)',
                    }}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {b.rows.map((r, i) => (
                <tr key={i}>
                  {r.map((c, j) => (
                    <td key={j} style={{ padding: 8, borderBottom: '1px solid var(--border)' }}>
                      {c}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case 'banner':
      return b.banner ? (
        <div style={{ margin: '14px 0' }}>
          <BannerView banner={b.banner} />
        </div>
      ) : (
        <Empty text="This banner is not available." />
      );
    case 'products':
      return b.products ? (
        <div style={{ margin: '14px 0' }}>
          <ProductsView collection={b.products} />
        </div>
      ) : (
        <Empty text="This product collection is not available." />
      );
    case 'categories':
      return b.categories ? (
        <div style={{ margin: '14px 0' }}>
          <CategoriesView collection={b.categories} />
        </div>
      ) : (
        <Empty text="This category collection is not available." />
      );
  }
  void preview;
}
export function Blocks({ blocks }: { blocks: RBlock[] }) {
  const device = useDevice();
  return (
    <>
      {blocks.map((b) =>
        b.type === 'columns' ? (
          <div
            key={b.id}
            style={{
              display: 'grid',
              gridTemplateColumns: device === 'Mobile' ? '1fr' : '1fr 1fr',
              gap: 24,
            }}
          >
            <div>
              {b.left.map((x) => (
                <Simple key={x.id} b={x} />
              ))}
            </div>
            <div>
              {b.right.map((x) => (
                <Simple key={x.id} b={x} />
              ))}
            </div>
          </div>
        ) : (
          <Simple key={b.id} b={b} />
        ),
      )}
    </>
  );
}

// Header and footer

export function Header({ menus, announcements }: { menus: RMenu[]; announcements: RBanner[] }) {
  const device = useDevice();
  const { preview } = useRender();
  const primary = menus.find((m) => m.location === 'Primary Header Menu');
  const mobile = menus.find((m) => m.location === 'Mobile Navigation Menu');
  const mega = menus.find((m) => m.location === 'Category Mega Menu');
  const menu = device === 'Mobile' ? (mobile ?? primary) : primary;
  const [open, setOpen] = useState('');
  return (
    <header style={{ borderBottom: '1px solid var(--border)', background: 'var(--card)' }}>
      {announcements[0] && (
        <div
          style={{
            background: announcements[0].background,
            color: announcements[0].textColor,
            textAlign: 'center',
            fontSize: 13,
            padding: '6px 10px',
          }}
        >
          {announcements[0].heading}
        </div>
      )}
      <nav
        aria-label="Primary"
        style={{
          display: 'flex',
          gap: 18,
          alignItems: 'center',
          padding: '12px 20px',
          flexWrap: 'wrap',
        }}
      >
        <strong style={{ fontSize: 18 }}>Commerce Store</strong>
        {(menu?.items ?? []).map((i) => (
          <div key={i.id} style={{ position: 'relative' }} onMouseLeave={() => setOpen('')}>
            <Anchor link={i.link} className="text-sm font-medium">
              <span onMouseEnter={() => setOpen(i.children.length ? i.id : '')}>{i.label}</span>
            </Anchor>
            {i.badge && (
              <span
                style={{
                  marginLeft: 4,
                  fontSize: 10,
                  padding: '1px 5px',
                  borderRadius: 6,
                  background: 'var(--destructive)',
                  color: '#fff',
                }}
              >
                {i.badge}
              </span>
            )}
            {open === i.id && (
              <div
                role="menu"
                style={{
                  position: 'absolute',
                  top: '100%',
                  left: 0,
                  zIndex: 5,
                  minWidth: 170,
                  background: 'var(--card)',
                  border: '1px solid var(--border)',
                  borderRadius: 8,
                  padding: 8,
                }}
              >
                {i.children.map((c) => (
                  <div key={c.id}>
                    <Anchor link={c.link} className="block px-2 py-1 text-sm">
                      {c.label}
                    </Anchor>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
        {device === 'Desktop' && mega && mega.items.length > 0 && (
          <span style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>
            Mega menu: {mega.items.map((m) => m.label).join(' · ')}
          </span>
        )}
      </nav>
      {preview && null}
    </header>
  );
}
export function FooterView({ footer: f }: { footer: RFooter }) {
  const device = useDevice();
  const cols = f.layout === 'Two columns' ? 2 : f.layout === 'Three columns' ? 3 : 4;
  const accordion = f.mobileAccordion && device === 'Mobile';
  return (
    <footer
      style={{
        background: 'var(--foreground)',
        color: 'var(--background)',
        padding: '28px 20px',
        fontSize: 14,
      }}
    >
      <div
        style={{
          display: 'grid',
          gap: 24,
          gridTemplateColumns: device === 'Mobile' ? '1fr' : 'repeat(' + cols + ', minmax(0, 1fr))',
        }}
      >
        <div>
          {f.logo ? (
            <Img src={f.logo} alt="Store logo" style={{ height: 32, width: 120 }} fit="contain" />
          ) : (
            <strong>Commerce Store</strong>
          )}
          <p style={{ marginTop: 8, opacity: 0.8 }}>{f.description}</p>
          <p style={{ marginTop: 8, opacity: 0.8, fontSize: 12 }}>
            {[f.contact.address, f.contact.email, f.contact.phone, f.contact.hours]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>
        {f.columns.slice(0, cols - 1).map((c) =>
          accordion ? (
            <details key={c.id}>
              <summary style={{ fontWeight: 700, cursor: 'pointer' }}>{c.title}</summary>
              <ul style={{ marginTop: 6 }}>
                {c.links.map((l) => (
                  <li key={l.id}>
                    <Anchor link={l.link}>{l.label}</Anchor>
                  </li>
                ))}
              </ul>
            </details>
          ) : (
            <div key={c.id}>
              <strong>{c.title}</strong>
              <ul style={{ marginTop: 6, display: 'grid', gap: 4 }}>
                {c.links.map((l) => (
                  <li key={l.id}>
                    <Anchor link={l.link} className="opacity-80">
                      {l.label}
                    </Anchor>
                  </li>
                ))}
              </ul>
            </div>
          ),
        )}
      </div>
      {f.newsletter.enabled && (
        <div style={{ marginTop: 20 }}>
          <strong>{f.newsletter.title}</strong>
          <p style={{ opacity: 0.8, fontSize: 12 }}>{f.newsletter.text}</p>
        </div>
      )}
      <div
        style={{
          marginTop: 18,
          borderTop: '1px solid rgba(255,255,255,.2)',
          paddingTop: 12,
          display: 'flex',
          gap: 12,
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          fontSize: 12,
        }}
      >
        <span>{f.copyright}</span>
        {f.paymentMethods.length > 0 && <span>Accepted: {f.paymentMethods.join(', ')}</span>}
        {f.shippingInfo && <span>{f.shippingInfo}</span>}
        {f.social.length > 0 && <span>{f.social.map((s) => s.network).join(' · ')}</span>}
      </div>
    </footer>
  );
}
