import { useMemo } from 'react';
import { Breadcrumbs } from '../components/common';
import { useOutletContext, useParams, Link, useSearchParams } from 'react-router-dom';
import { Copy, Share2, Store } from 'lucide-react';
import { ApiError } from '@/services/api/client';
import { usePersonalized } from '../home/service';
import { useViewed } from '../home/history';
import { SectionBoundary } from '../home/Sections';
import { ProductSkeleton, ErrorState, NotFound } from '../components/feedback';
import { ProductCard, RatingDisplay, ProductImage } from '../components/cards';
import type { Config } from '../types';
import { initialSelection, mediaFor, ratingSummary, resolve } from '../products/domain';
import { Gallery } from '../products/Gallery';
import { Options, Price, Purchase } from '../products/Purchase';
import { Description, Facts, Reviews, Specs } from '../products/Information';
import { copy, share } from '../products/share';
import { useProductMetadata, crumbs } from '../products/metadata';
import type { Details } from '../products/model';
import '../products/product.css';

export default function Catalog() {
  const { slug } = useParams();
  const q = usePersonalized<Details>('products/' + encodeURIComponent(slug || '') + '/details');
  useViewed(q.isError ? undefined : q.data?.product.slug);
  if (q.isError)
    return q.error instanceof ApiError && q.error.status === 404 ? (
      <NotFound />
    ) : (
      <ErrorState retry={() => q.refetch()} />
    );
  if (!q.data)
    return (
      <div className="pdp pd-loading" role="status">
        <span className="sr-only">Loading product details</span>
        <div className="pd-main">
          <ProductSkeleton />
          <div className="pd-info">
            {['title', 'price', 'options', 'seller'].map((part) => (
              <ProductSkeleton key={part} />
            ))}
          </div>
        </div>
        <ProductSkeleton />
        <div className="sf-grid">
          {[0, 1, 2, 3].map((i) => (
            <ProductSkeleton key={i} />
          ))}
        </div>
      </div>
    );
  return <ProductPage key={q.data.id} data={q.data} retry={() => q.refetch()} clear={q.clear} />;
}
export function ProductPage({
  data: d,
  retry,
  clear,
}: {
  data: Details;
  retry: () => void;
  clear: () => void;
}) {
  const { config } = useOutletContext<{ config: Config }>();
  const [params, set] = useSearchParams();
  const { choice, invalid, v } = useMemo(() => {
    const selection = initialSelection(d, params);
    return {
      ...selection,
      v: selection.invalid ? undefined : resolve(d.variants, d.axes, selection.choice),
    };
  }, [d, params]);
  const p = d.product,
    store = d.store,
    rating = ratingSummary(d.reviews),
    specs = [...d.specs, ...(v?.specs ?? [])];
  const media = mediaFor(d.gallery, v);
  useProductMetadata(d, v, config);
  const shareUrl = () =>
    location.origin +
    location.pathname +
    (v && d.axes.length ? '?' + new URLSearchParams({ variant: v.id }) : '');
  return (
    <article className="pdp">
      <div className="pd-crumb">
        <Breadcrumbs title={p.name} parents={crumbs(d).slice(1, -1)} />
      </div>
      <div className="pd-main">
        <SectionBoundary retry={retry}>
          <Gallery items={media} key={v?.id} />
        </SectionBoundary>
        <div className="pd-info">
          <div className="pd-strip">
            <div className="pd-brand">
              {d.brandSlug ? <Link to={'/brand/' + d.brandSlug}>{p.brand}</Link> : p.category}
            </div>
            <div className="pd-line">
              <button
                aria-label="Copy product link"
                title="Copy product link"
                onClick={() => copy(shareUrl())}
              >
                <Copy size={18} />
              </button>
              {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
                <button aria-label="Share product" onClick={() => share(p.name, shareUrl())}>
                  <Share2 size={18} />
                </button>
              )}
            </div>
          </div>
          <h1>{p.name}</h1>
          <div className="pd-line">
            {p.featured && <span className="sf-stock">Featured</span>}
            <small>Model {d.model}</small>
            {rating.count ? (
              <a href="#pd-reviews">
                <RatingDisplay rating={Number(rating.average?.toFixed(1))} /> {rating.count} reviews
              </a>
            ) : (
              <small>No reviews yet</small>
            )}
          </div>
          {p.summary && <p>{p.summary}</p>}
          <Price data={d} variant={v} config={config} />
          {invalid && (
            <div role="alert" className="pd-note">
              This option is unavailable.{' '}
              <button
                className="pd-link"
                onClick={() => set({}, { replace: true, preventScrollReset: true })}
              >
                Reset selection
              </button>
            </div>
          )}
          <Options data={d} choice={choice} />
          <Purchase key={v?.id} data={d} variant={v} config={config} />
          <div className="pd-note">
            <div className="pd-line">
              {store.logo ? (
                <ProductImage image={store.logo} alt={store.name} />
              ) : (
                <Store size={19} />
              )}
              Sold by <strong>{store.name}</strong>
              {store.rating != null && <RatingDisplay rating={store.rating} />}
            </div>
            {store.description && <p>{store.description}</p>}
          </div>
        </div>
      </div>
      <div className="pd-columns">
        <div>
          {!!specs.length && (
            <section>
              <h2>Highlights</h2>
              <ul>
                {specs.slice(0, 4).map((r) => (
                  <li key={r.group + r.name}>
                    {r.name} · {r.value}
                  </li>
                ))}
              </ul>
            </section>
          )}
          <SectionBoundary retry={retry}>
            <Description text={d.description} />
          </SectionBoundary>
          <Specs rows={specs} />
        </div>
        <div>
          <section>
            <h2>Shipping & policies</h2>
            <Facts rows={d.policies} />
          </section>
          <SectionBoundary retry={retry}>
            <Reviews items={d.reviews} />
          </SectionBoundary>
        </div>
      </div>
      {[d.related, d.recent].map((list, i) =>
        list.length ? (
          <SectionBoundary key={i} retry={retry}>
            <section>
              <div className="pd-strip">
                <h2>{i ? 'Recently viewed' : 'Related products'}</h2>
                {i === 1 && (
                  <button className="pd-link" onClick={clear}>
                    Clear history
                  </button>
                )}
              </div>
              <div className="sf-grid">
                {list.map((item) => (
                  <ProductCard key={item.slug} p={item} config={config} />
                ))}
              </div>
            </section>
          </SectionBoundary>
        ) : null,
      )}
    </article>
  );
}
