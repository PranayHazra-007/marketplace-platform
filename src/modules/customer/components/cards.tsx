import { QuickAdd } from '../cart/EntryActions';
import { WishlistButton } from '../wishlist/WishlistButton';
import HighlightedText from '../search/HighlightedText';
import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Package, Star } from 'lucide-react';
import { resolveProductImage } from '@/modules/admin/products/utils/product-media';
import type { Product, Config, Category } from '../types';
import { availability, currency, discount, priceRange } from '../utils';
const pictures: Record<string, number> = {
  devices: 0,
  shirt: 1,
  home: 2,
  beauty: 3,
  sport: 4,
  grocery: 5,
};
export function ProductImage({
  image,
  art,
  priority = false,
  alt,
}: {
  image: string;
  priority?: boolean;
  art?: number | null;
  alt: string;
}) {
  const [loaded, mark] = useState('');
  const [resolved, set] = useState<{ ref: string; url: string }>();
  useEffect(() => {
    if (!image) return;
    let active = true,
      url = '';
    const clean = () => {
      if (url.startsWith('blob:')) URL.revokeObjectURL(url);
    };
    void resolveProductImage(image)
      .then((value) => {
        url = value;
        if (active) set({ ref: image, url });
        else clean();
      })
      .catch(() => set(undefined));
    return () => {
      active = false;
      clean();
    };
  }, [image]);
  if (resolved?.ref === image && resolved.url)
    return (
      <img
        loading={priority ? 'eager' : 'lazy'}
        fetchPriority={priority ? 'high' : 'auto'}
        className="sf-art"
        aria-busy={loaded !== resolved.url}
        onLoad={() => mark(resolved.url)}
        src={resolved.url}
        alt={alt}
        onError={() => set(undefined)}
      />
    );
  if (art === undefined || art === null || art < 0 || art > 9)
    return <Package aria-label={alt} className="sf-art" />;
  return <span role="img" aria-label={alt} data-picture={art} className="sf-art sf-sprite" />;
}
export function PriceDisplay({ p, config }: { p: Product; config: Config }) {
  return (
    <div className="sf-flex sf-price">
      <strong>{priceRange(p.min, p.max, config)}</strong>
      {p.mrp && p.mrp > p.min ? <del>{currency(p.mrp, config)}</del> : null}
      <DiscountBadge percent={discount(p.min, p.mrp)} />
    </div>
  );
}
export function DiscountBadge({ percent }: { percent: number }) {
  return percent > 0 && percent <= 100 ? <span className="sf-discount">{percent}% off</span> : null;
}
export function RatingDisplay({ rating }: { rating: number | null }) {
  return rating === null ? null : (
    <span className="sf-flex">
      <Star size={15} />
      {rating} / 5
    </span>
  );
}
export function StockBadge({ available }: { available: boolean }) {
  return <span className="sf-stock">{availability(available)}</span>;
}
export function ProductCard({
  query = '',
  onOpen,
  p,
  config,
  detailed,
  isNew,
  variantId,
  wishlist,
  cart,
}: {
  p: Product;
  config: Config;
  query?: string;
  onOpen?: () => void;
  detailed?: boolean;
  isNew?: boolean;
  variantId?: string;
  wishlist?: ReactNode;
  cart?: ReactNode;
}) {
  return (
    <article className="sf-product">
      <Link
        onClick={onOpen}
        to={
          '/product/' +
          p.slug +
          (variantId ? '?' + new URLSearchParams({ variant: variantId }) : '')
        }
      >
        <div className="hp-image">
          <ProductImage {...p} />
          {p.secondary && (
            <span aria-hidden>
              <ProductImage image={p.secondary} alt="" />
            </span>
          )}
          {isNew ? <b>New</b> : p.featured && <b>Featured</b>}
        </div>
        <small>
          <HighlightedText text={p.brand || p.category} query={query} /> · {p.store}
        </small>
        <h3>
          <HighlightedText text={p.name} query={query} />
        </h3>
        {detailed && (
          <div className="cat-copy">
            <p>{p.summary}</p>
            <p>{p.specs?.join(' · ')}</p>
          </div>
        )}
        <PriceDisplay p={p} config={config} />
        <RatingDisplay rating={p.rating} />
        <div className="sf-flex">
          <StockBadge available={p.available} />
          {!!p.variants && <small>{p.variants} options</small>}
          {p.reviews && p.rating !== null ? <small>({p.reviews} reviews)</small> : null}
        </div>
      </Link>
      {wishlist ?? <WishlistButton productId={p.publicId} name={p.name} variantId={variantId} />}
      {cart ?? <QuickAdd product={p} variantId={variantId} config={config} />}
    </article>
  );
}
export function CategoryCard({ item }: { item: Category }) {
  return (
    <Link to={'/category/' + item.slug} className="sf-category">
      <ProductImage image={item.image || ''} art={pictures[item.icon]} alt={item.name} />
      <span>{item.name}</span>
      <ArrowUpRight size={16} />
    </Link>
  );
}
