import { Link } from 'react-router-dom';
import { Panel, Wait } from '../../customers/shared/UI';
import { badge } from '../../payments/shared/format';
import { Records } from '../../payments/shared/UI';
import { root } from './domain';
import { useProductSummary } from './service';
import { Go, RatingBars } from './UI';

/** Review summary on the product page. It uses the same published records as every other figure. */
export function ProductRatingPanel({ productId }: { productId: string }) {
  const q = useProductSummary(productId);
  if (!q.data) return <Wait query={q} />;
  const d = q.data;
  return (
    <Panel title="Customer reviews">
      <RatingBars summary={d.summary} />
      <p>
        {d.verified} verified purchase {d.verified === 1 ? 'review' : 'reviews'} · {d.withMedia}{' '}
        with media · {d.pending} waiting for moderation
      </p>
      {d.variants.length > 1 && (
        <Records
          columns={['Variant', 'SKU', 'Reviews', 'Average']}
          rows={d.variants.map((v) => ({
            id: v.skuId,
            cells: [v.variant, v.sku, v.summary.count, v.summary.rounded ?? 'No ratings'],
          }))}
        />
      )}
      {d.recent.map((r) => (
        <div className="cu-line justify-between" key={r.id}>
          <Link className="underline" to={root + 'products/' + r.id}>
            {r.title}
          </Link>
          <span>
            {badge(r.rating + ' star')} {r.customer} · {r.date}
          </span>
        </div>
      ))}
      <div className="cu-line">
        <Go to={'products?productId=' + productId}>Manage reviews</Go>
      </div>
    </Panel>
  );
}
