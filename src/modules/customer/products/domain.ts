import type { Axis, Variant, Selection, Review, Media, Details, PurchaseSelection } from './model';
export function compatible(v: Variant, choice: Selection) {
  return Object.entries(choice).every(([key, value]) => v.choice[key] === value);
}
export function resolve(variants: Variant[], axes: Axis[], choice: Selection) {
  return axes.every((a) => choice[a.id]) ? variants.find((v) => compatible(v, choice)) : undefined;
}
export function initialSelection(d: Details, params: URLSearchParams) {
  const ids = params.getAll('variant');
  if (ids.length) {
    const found =
      ids.length === 1 && d.axes.length ? d.variants.find((v) => v.id === ids[0]) : null;
    return { choice: found ? found.choice : {}, invalid: !found };
  }
  if (params.has('choose')) {
    const choice = Object.fromEntries(
      d.axes.flatMap((a) => {
        const value = params.get('option.' + a.id);
        return value ? [[a.id, value]] : [];
      }),
    );
    return d.variants.some((v) => compatible(v, choice))
      ? { choice, invalid: false }
      : { choice: {}, invalid: true };
  }
  const defaults = Object.fromEntries(
    d.axes.flatMap((a) => a.options.filter((o) => o.default).map((o) => [a.id, o.id])),
  );
  const variant =
    d.variants.find((v) => v.limit && compatible(v, defaults)) ?? d.variants.find((v) => v.limit);
  return { choice: variant?.choice ?? {}, invalid: false };
}
export function variantParams(d: Details, choice: Selection) {
  const result = new URLSearchParams(),
    variant = resolve(d.variants, d.axes, choice);
  if (variant && d.axes.length) result.set('variant', variant.id);
  else if (d.axes.length) {
    result.set('choose', '1');
    for (const [key, value] of Object.entries(choice)) result.set('option.' + key, value);
  }
  return result;
}
export const validQuantity = (quantity: number, limit: number) =>
  Number.isSafeInteger(quantity) && quantity >= 1 && quantity <= limit;
export function purchase(
  d: Details,
  variant: Variant | undefined,
  quantity: number,
): PurchaseSelection | undefined {
  if (
    !variant ||
    !d.variants.includes(variant) ||
    !validQuantity(quantity, variant.limit) ||
    !Number.isSafeInteger(variant.price * quantity)
  )
    return;
  return {
    productId: d.id,
    variantId: d.axes.length ? variant.id : undefined,
    skuId: variant.id,
    seller: d.store.reference,
    quantity,
    price: variant.price,
    choice: variant.choice,
  };
}
export function mediaFor(gallery: Media[], variant?: Variant) {
  const src = variant?.image;
  return !src
    ? gallery
    : [
        gallery.find((x) => x.src === src) ?? { src, alt: 'Product image for ' + variant.sku },
        ...gallery.filter((x) => x.src && x.src !== src),
      ];
}
export function ratingSummary(reviews: Review[]) {
  const count = reviews.length;
  return {
    count,
    average: count ? reviews.reduce((s, r) => s + r.rating, 0) / count : null,
    distribution: [5, 4, 3, 2, 1].map((n) => reviews.filter((r) => r.rating === n).length),
    images: reviews.reduce((n, r) => n + r.images.length, 0),
  };
}
export function reviewList(reviews: Review[], rating: number, photos: boolean, sort: string) {
  return reviews
    .filter((r) => (!rating || r.rating === rating) && (!photos || r.images.length))
    .sort(
      (a, b) =>
        (sort === 'highest' ? b.rating - a.rating : sort === 'lowest' ? a.rating - b.rating : 0) ||
        b.date.localeCompare(a.date),
    );
}
export const nextIndex = (i: number, delta: number, count: number) => (i + delta + count) % count;
export const zoomLevel = (value: number) => Math.min(4, Math.max(1, value));
export const swipe = (dx: number, dy: number) =>
  Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) ? -Math.sign(dx) : 0;
