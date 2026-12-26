import { useViewed } from '../home/history';

import { Link, useParams, useOutletContext } from 'react-router-dom';

import {
  CategoryCard,
  ProductCard,
  ProductImage,
  PriceDisplay,
  StockBadge,
} from '../components/cards';
import { PageHeader } from '../components/common';
import { NotFound, EmptyState, ErrorState, PageSkeleton } from '../components/feedback';
import { useStoreData } from '../services/storefront';
import { flatten, type Category, type Config } from '../types';
export default function Catalog({ mode }: { mode: string }) {
  const { categories, config } = useOutletContext<{ categories: Category[]; config: Config }>(),
    { slug } = useParams(),
    q = useStoreData('products');
  useViewed(mode === 'product' && q.data?.some((p) => p.slug === slug) ? slug : undefined);
  const category =
    mode === 'category' ? flatten(categories).find((x) => x.slug === slug) : undefined;
  if (mode === 'category' && !category) return <NotFound />;
  const list = category?.children ?? categories,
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
      <PageHeader title={category?.name ?? (directory ? 'All categories' : 'All products')} />
      {mode !== 'products' && list.length > 0 && (
        <section>
          <div className="sf-categories">
            {list.map((c) => (
              <CategoryCard key={c.slug} item={c} />
            ))}
          </div>
        </section>
      )}
      {directory && !list.length && <p>No categories available.</p>}
      {!directory && (
        <section>
          {items.length ? (
            <div className="sf-grid">
              {items.map((p) => (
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
