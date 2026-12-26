import { useViewed } from '../home/history';
import { useParams, Link, useOutletContext } from 'react-router-dom';
import { ProductImage, PriceDisplay, StockBadge } from '../components/cards';
import { PageHeader } from '../components/common';
import { NotFound, ErrorState, PageSkeleton } from '../components/feedback';
import { useStoreData } from '../services/storefront';
import type { Config } from '../types';
export default function Catalog() {
  const { config } = useOutletContext<{ config: Config }>(),
    { slug } = useParams(),
    q = useStoreData('products');
  const p = q.data?.find((x) => x.slug === slug);
  useViewed(p?.slug);
  if (q.isError) return <ErrorState retry={() => q.refetch()} />;
  if (!q.data) return <PageSkeleton />;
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
