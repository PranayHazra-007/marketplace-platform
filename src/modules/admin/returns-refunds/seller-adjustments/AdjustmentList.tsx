import { Link } from 'react-router-dom';
import { Panel } from '../../customers/shared/UI';
import { money, sum } from '../../orders/shared/domain';
import { when } from '../../payments/shared/format';
import { Records } from '../../payments/shared/UI';
import { root, type Adjustment } from '../shared/domain';

export function AdjustmentList({
  rows,
  title = 'Seller adjustments',
}: {
  rows: Adjustment[];
  title?: string;
}) {
  return (
    <Panel title={title}>
      <Records
        columns={[
          'Adjustment',
          'Type',
          'Seller effect',
          'Platform effect',
          'Rule',
          'Settlement',
          'Reason',
          'Date',
        ]}
        rows={rows.map((a) => ({
          id: a.id,
          cells: [
            <Link key="l" className="underline" to={root + 'seller-adjustments/' + a.id}>
              {a.id}
            </Link>,
            a.type,
            money(a.amount),
            money(a.platform),
            a.rule,
            a.settlement,
            a.reason,
            when(a.createdAt),
          ],
        }))}
        empty="No seller adjustment posted."
      />
      {rows.length > 0 && (
        <p>
          Net seller effect {money(sum(rows, (a) => a.amount))}. Net platform effect{' '}
          {money(sum(rows, (a) => a.platform))}. No payout is made here.
        </p>
      )}
    </Panel>
  );
}
