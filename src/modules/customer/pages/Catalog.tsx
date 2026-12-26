import { useState } from 'react';
import { Link, useParams, useOutletContext } from 'react-router-dom';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import {
  CategoryCard,
  ProductCard,
  ProductImage,
  PriceDisplay,
  StockBadge,
} from '../components/cards';
import { PageHeader, SectionHeading } from '../components/common';
import { NotFound, EmptyState, ErrorState, PageSkeleton } from '../components/feedback';
import { useStoreData } from '../services/storefront';
import { flatten, type Category, type Config, type Product } from '../types';
function Spotlight({ items, config }: { items: Product[]; config: Config }) {
  const [position, set] = useState(0),
    index = position % items.length,
    p = items[index];
  return (
    <section className="sf-hero" aria-label="Product spotlight">
      <div className="sf-copy" aria-live="polite">
        <small>Product spotlight</small>
        <h1>{p.name}</h1>
        <PriceDisplay p={p} config={config} />
        <Link to={'/product/' + p.slug} className="sf-button">
          View product <ArrowRight size={18} />
        </Link>
      </div>
      <div className="sf-stage">
        <ProductImage {...p} />
      </div>
      {items.length > 1 && (
        <div className="sf-controls sf-flex">
          <button
            aria-label="Previous product"
            onClick={() => set((index + items.length - 1) % items.length)}
          >
            <ArrowLeft size={18} />
          </button>
          <span>
            {index + 1} / {items.length}
          </span>
          <button aria-label="Next product" onClick={() => set((index + 1) % items.length)}>
            <ArrowRight size={18} />
          </button>
        </div>
      )}
    </section>
  );
}
export default function Catalog({ mode }: { mode: string }) {
  const { categories, config } = useOutletContext<{ categories: Category[]; config: Config }>(),
    { slug } = useParams(),
    q = useStoreData('products');
  const category =
    mode === 'category' ? flatten(categories).find((x) => x.slug === slug) : undefined;
  if (mode === 'category' && !category) return <NotFound />;
  const list = category?.children ?? categories,
    home = mode === 'home',
    directory = mode === 'categories';
  const eligible = category ? flatten([category]).map((c) => c.slug) : null;
  if (q.isError && !directory) return <ErrorState retry={() => q.refetch()} />;
  if (!q.data && !directory) return <PageSkeleton />;
  const items = (q.data ?? []).filter((p) => !eligible || eligible.includes(p.categorySlug));
  if (mode === 'product') {
    const p = items.find((x) => x.slug === slug);
    return p ? (
      <>
        <PageHeader title={p.name} />
        <div className="sf-detail">
          <ProductImage {...p} />
          <div>
            <Link to={'/category/' + p.categorySlug}>{p.category}</Link>
            <h2>{p.brand || p.name}</h2>
            <PriceDisplay p={p} config={config} />
            <StockBadge available={p.available} />
            <p>Sold by {p.store}</p>
            <Link to="/products" className="sf-button">
              Browse products
            </Link>
          </div>
        </div>
      </>
    ) : (
      <NotFound />
    );
  }
  return (
    <>
      {home && items.length ? (
        <Spotlight items={items.slice(0, 4)} config={config} />
      ) : (
        <PageHeader
          title={
            category?.name ??
            (directory ? 'All categories' : home ? 'Welcome to ' + config.name : 'All products')
          }
        />
      )}
      {mode !== 'products' && list.length > 0 && (
        <section>
          {home && <SectionHeading title="Shop by category" to="/categories" />}
          <div className="sf-categories">
            {(home ? list.slice(0, 6) : list).map((c) => (
              <CategoryCard key={c.slug} item={c} />
            ))}
          </div>
        </section>
      )}
      {directory && !list.length && <p>No categories available.</p>}
      {!directory && (
        <section>
          {home && <SectionHeading title="Explore products" to="/products" />}
          {items.length ? (
            <div className="sf-grid">
              {(home ? items.slice(0, 4) : items).map((p) => (
                <ProductCard key={p.slug} p={p} config={config} />
              ))}
            </div>
          ) : (
            <EmptyState message="No products are currently available here." />
          )}
        </section>
      )}
    </>
  );
}
