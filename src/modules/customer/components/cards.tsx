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
  alt,
}: {
  image: string;
  art?: number | null;
  alt: string;
}) {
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
    return <img className="sf-art" src={resolved.url} alt={alt} onError={() => set(undefined)} />;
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
  p,
  config,
  wishlist,
  cart,
}: {
  p: Product;
  config: Config;
  wishlist?: ReactNode;
  cart?: ReactNode;
}) {
  return (
    <article className="sf-product">
      <Link to={'/product/' + p.slug}>
        <ProductImage {...p} />
        <small>
          {p.category} · {p.store}
        </small>
        <h3>{p.name}</h3>
        <PriceDisplay p={p} config={config} />
        <RatingDisplay rating={p.rating} />
        <StockBadge available={p.available} />
      </Link>
      {wishlist}
      {cart}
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
