import { useState, useEffect, lazy, Suspense, Component, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Info, ChevronRight } from 'lucide-react';
import { CategoryCard, ProductCard, ProductImage } from '../components/cards';
import { ErrorState, LoadingSpinner } from '../components/feedback';
import { flatten, type Config, type Category } from '../types';
import Hero, { Action, Art } from './Hero';
import { remaining, type Block } from './model';
const Newsletter = lazy(() => import('./Newsletter'));
export class SectionBoundary extends Component<
  { children: ReactNode; retry: () => void },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <ErrorState
        retry={() => {
          this.props.retry();
          this.setState({ failed: false });
        }}
      />
    ) : (
      this.props.children
    );
  }
}
function Deals({ end, children }: { end: string; children: ReactNode }) {
  const [now, tick] = useState(Date.now);
  const seconds = remaining(end, now);
  useEffect(() => {
    const t = setInterval(() => tick(Date.now()), 1000);
    return () => clearInterval(t);
  }, [end]);
  return seconds > 0 ? (
    <section>
      <strong role="timer">
        Ends in{' '}
        {[Math.floor(seconds / 3600), Math.floor((seconds % 3600) / 60), seconds % 60]
          .map((n) => String(n).padStart(2, '0'))
          .join(':')}
      </strong>
      {children}
    </section>
  ) : null;
}
function Promotions({ block: b }: { block: Block }) {
  return (
    <div className={'hp-promos cols-' + (b.columns ?? b.banners?.length)}>
      {b.banners?.map((x) => (
        <article key={x.id} style={{ backgroundColor: x.background }}>
          <Art banner={x} />
          <div>
            <h3>{x.heading}</h3>
            <p>{x.message}</p>
            <Action link={x.cta} />
          </div>
        </article>
      ))}
    </div>
  );
}
function Stores({ block: b }: { block: Block }) {
  return (
    <div className="hp-stores">
      {b.stores?.map((x) => (
        <article key={x.name}>
          {x.banner && <img loading="lazy" src={x.banner} alt="" />}
          <div className="sf-flex">
            {x.logo && <img src={x.logo} loading="lazy" alt="" />}
            <h3>{x.name}</h3>
          </div>
          <p>
            {x.count} {x.count === 1 ? 'product' : 'products'}
            {x.rating != null && ' · ' + x.rating + ' / 5'}
          </p>
          <div className="sf-flex">
            {x.items.map((p) => (
              <Link to={'/product/' + p.slug} key={p.slug}>
                <ProductImage {...p} />
              </Link>
            ))}
          </div>
        </article>
      ))}
    </div>
  );
}
export function Section({
  block: b,
  categories,
  config,
  clear,
  retry,
}: {
  block: Block;
  categories: Category[];
  config: Config;
  clear: () => void;
  retry: () => void;
}) {
  if (b.failed) return <ErrorState retry={retry} />;
  if (b.kind === 'hero')
    return b.banners?.length ? (
      <Hero items={b.banners} config={config} interval={b.autoplay} />
    ) : null;
  if (b.kind === 'newsletter')
    return (
      <Suspense fallback={<LoadingSpinner />}>
        <Newsletter title={b.title} />
      </Suspense>
    );
  let content: ReactNode,
    cta = b.cta;
  if (b.kind === 'brands') cta ??= { title: 'All brands', to: '/brands' };
  const destination = new Map([
    ['trending', b.title === 'Featured products' ? 'featured' : 'trending'],
    ['arrivals', 'new-arrivals'],
    ['best', 'best-sellers'],
    ['deals', 'deals'],
  ]).get(b.kind);
  if (destination) cta ??= { title: 'View all', to: '/products?collection=' + destination };
  if (b.kind === 'categories') {
    const list = (
      b.selection
        ? flatten(categories).filter((c) => b.selection?.includes(c.slug))
        : b.featuredOnly
          ? flatten(categories).filter((c) => c.featured)
          : categories
    ).slice(0, b.limit);
    if (!list.length) return null;
    cta ??= { title: 'All categories', to: '/categories' };
    content = (
      <div className="sf-categories">
        {list.map((c) => (
          <CategoryCard item={c} key={c.slug} />
        ))}
      </div>
    );
  } else if (b.highlights?.length)
    content = (
      <div className="hp-brands">
        {b.highlights.map((h) => (
          <article key={h.title}>
            <Info />
            <h3>{h.title}</h3>
            <p>{h.description}</p>
            <Action link={h.link} />
          </article>
        ))}
      </div>
    );
  else if (b.brands?.length)
    content = (
      <div className="hp-brands">
        {b.brands.map((x) => (
          <Link to={'/brand/' + x.slug} key={x.slug}>
            {x.logo && <img loading="lazy" alt="" src={x.logo} />}
            {x.name}
          </Link>
        ))}
      </div>
    );
  else if (b.stores?.length) content = <Stores block={b} />;
  else if (b.kind === 'promos' && b.banners?.length) content = <Promotions block={b} />;
  else if (b.items?.length) {
    if (!cta && b.kind !== 'recent' && b.kind !== 'deals')
      cta = { title: 'All products', to: '/products' };
    content = (
      <>
        {!!b.banners?.length && <Promotions block={b} />}
        <div className="sf-grid">
          {b.items.map((p) => (
            <ProductCard isNew={b.kind === 'arrivals'} p={p} config={config} key={p.slug} />
          ))}
        </div>
      </>
    );
  } else return null;
  const body = (
    <>
      <div className="sf-row">
        <div>
          <h2>{b.title}</h2>
          {b.subtitle && <p>{b.subtitle}</p>}
        </div>
        {b.kind === 'recent' ? (
          <button onClick={clear}>
            Clear history <ChevronRight size={16} />
          </button>
        ) : (
          <Action link={cta} />
        )}
      </div>
      {content}
    </>
  );
  return b.kind === 'deals' && b.end ? (
    <Deals end={b.end}>{body}</Deals>
  ) : (
    <section>{body}</section>
  );
}
