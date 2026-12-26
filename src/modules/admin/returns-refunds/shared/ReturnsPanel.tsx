import { Link } from 'react-router-dom';
import { Panel, Wait } from '../../customers/shared/UI';
import type { Filters } from '../../customers/shared/contracts';
import { badge, when } from '../../payments/shared/format';
import { Records } from '../../payments/shared/UI';
import { root } from './domain';
import { useReturns } from './service';
import { Go } from './UI';

/** Returns of one order, customer or seller, shown on the pages of those modules. */
export function ReturnsPanel({
  filter,
  create,
}: {
  filter: Partial<Pick<Filters, 'order' | 'customerId' | 'sellerId'>>;
  /** Order for the create button. */
  create?: string;
}) {
  const q = useReturns('requests', filter);
  if (!q.data) return <Wait query={q} />;
  const { rows, total } = q.data;
  return (
    <Panel title="Returns and refunds">
      <Records
        columns={['Return', 'Product', 'Units', 'Reason', 'Resolution', 'Refund', 'Status', 'Date']}
        empty="No return request."
        rows={rows.slice(0, 5).map((r) => ({
          id: r.id,
          cells: [
            <Link key="l" className="underline" to={root + 'requests/' + r.id}>
              {r.id}
            </Link>,
            r.values.Product,
            r.values.Requested,
            r.values.Reason,
            r.values.Resolution,
            badge(String(r.values['Refund status'])),
            badge(String(r.values.Status)),
            when(String(r.values.Date)),
          ],
        }))}
      />
      <div className="cu-line">
        {total > 0 && (
          <Go to={'requests?' + new URLSearchParams(filter as Record<string, string>)}>
            View all {total}
          </Go>
        )}
        {create && <Go to={'requests/create?order=' + create}>Create mock return</Go>}
      </div>
    </Panel>
  );
}
