import { Link } from 'react-router-dom';
import { Panel, Wait } from '../../customers/shared/UI';
import type { Filters } from '../../customers/shared/contracts';
import { badge, when } from '../../payments/shared/format';
import { Records } from '../../payments/shared/UI';
import { root } from './domain';
import { useReviews } from './service';
import { Go } from './UI';

/** Reviews of one order, customer, seller or product, shown on the pages of those modules. */
export function ReviewsPanel({
  filter,
  title = 'Reviews and ratings',
  section = 'products',
}: {
  filter: Partial<Pick<Filters, 'order' | 'customerId' | 'sellerId' | 'productId'>>;
  title?: string;
  section?: 'products' | 'sellers' | 'delivery';
}) {
  const q = useReviews(section, filter as Filters);
  if (!q.data) return <Wait query={q} />;
  const { rows, total } = q.data;
  const first = section === 'products' ? 'Product' : section === 'sellers' ? 'Seller' : 'Partner';
  return (
    <Panel title={title}>
      <Records
        columns={['Review', first, 'Rating', 'Summary', 'Moderation', 'Visibility', 'Date']}
        empty="No review yet."
        rows={rows.slice(0, 5).map((r) => ({
          id: r.id,
          cells: [
            <Link key="l" className="underline" to={root + section + '/' + r.id}>
              {r.id}
            </Link>,
            r.values[first],
            r.values.Rating + ' / 5',
            r.values.Summary,
            badge(String(r.values.Moderation)),
            badge(String(r.values.Visibility ?? 'Not Published')),
            when(String(r.values.Submitted)),
          ],
        }))}
      />
      {total > 0 && (
        <div className="cu-line">
          <Go to={section + '?' + new URLSearchParams(filter as Record<string, string>)}>
            View all {total}
          </Go>
        </div>
      )}
    </Panel>
  );
}
