import { Link, useParams } from 'react-router-dom';
import { Facts, Page, Panel, Wait } from '../../customers/shared/UI';
import { money } from '../../orders/shared/domain';
import { badge } from '../../payments/shared/format';
import { Records } from '../../payments/shared/UI';
import { root } from '../shared/domain';
import { when } from '../shared/format';
import { useRecord } from '../shared/service';
import { Go } from '../shared/UI';

export default function RedemptionDetails() {
  const { id = '' } = useParams();
  const q = useRecord('promotion-redemptions', id);
  if (!q.data) return <Wait query={q} />;
  const { redemption: r, view, campaign, orderStatus, activity } = q.data;
  const given = r.discount + r.shipping;
  const back = r.adjustments.reduce((n, a) => n + a.amount, 0);
  return (
    <Page
      title={'Redemption ' + r.id}
      description={(r.code || 'Automatic') + ' · ' + r.name}
      actions={
        <>
          <Go to={view + '/' + r.promotionId}>Promotion</Go>
          {r.orderId && <Go to={'/admin/orders/list/' + r.orderId}>Order</Go>}
        </>
      }
    >
      <div className="cu-line">{badge(r.status)}</div>
      <Panel title="Redemption">
        <Facts
          data={{
            Reference: r.id,
            Promotion: r.name,
            Code: r.code || 'Automatic',
            Type: r.type,
            Rule: r.rule,
            Campaign: campaign || 'None',
            Customer: r.customer,
            Order: r.orderId
              ? r.orderId + (orderStatus ? ' · ' + orderStatus : '')
              : 'No order (API reservation)',
            'Eligible value': money(r.eligible),
            'Item discount': money(r.discount),
            'Shipping discount': money(r.shipping),
            'Platform share': money(r.platform),
            'Seller share': money(r.seller),
            'Given back': money(back),
            'Still counts': money(Math.max(0, given - (r.countsBudget ? back : given))),
            'Counts toward usage': r.countsUse,
            'Counts toward budget': r.countsBudget,
            Reserved: when(r.reservedAt),
            'Reservation expires': when(r.expiresAt),
            Redeemed: when(r.redeemedAt),
            Released: when(r.releasedAt),
          }}
        />
      </Panel>
      <Panel title="Why the customer qualified">
        <Facts
          data={{
            Groups: r.customerSnapshot.groups.join(', ') || 'None',
            Segments: r.customerSnapshot.segments.join(', ') || 'None',
            Tier: r.customerSnapshot.tier || 'None',
            'First order':
              r.customerSnapshot.firstOrder === null ? 'Not known' : r.customerSnapshot.firstOrder,
          }}
        />
      </Panel>
      <Panel title="Allocation by order line">
        <Records
          columns={[
            'Item',
            'Seller order',
            'Units',
            'Original value',
            'Discount',
            'Shipping',
            'Platform',
            'Given back',
          ]}
          rows={r.lines.map((l) => ({
            id: l.itemId,
            cells: [
              l.name,
              l.sellerOrderId || '—',
              l.units + ' of ' + l.quantity,
              money(l.gross),
              money(l.discount),
              money(l.shipping),
              money(l.platform + l.shippingPlatform),
              money(l.restored),
            ],
          }))}
        />
      </Panel>
      {r.adjustments.length > 0 && (
        <Panel title="Adjustments">
          <Records
            columns={['Reference', 'Amount', 'Platform', 'Seller', 'Reason', 'Date']}
            rows={r.adjustments.map((a) => ({
              id: a.id,
              cells: [
                a.id,
                money(a.amount),
                money(a.platform),
                money(a.seller),
                a.reason,
                when(a.date),
              ],
            }))}
          />
        </Panel>
      )}
      <Panel title="Activity history">
        <Records
          columns={['Event', 'Details', 'Before', 'After', 'Date']}
          empty="No activity recorded."
          rows={activity.map((a) => ({
            id: a.id,
            cells: [a.type, a.description || '—', a.previous || '—', a.next || '—', when(a.date)],
          }))}
        />
        <Link className="underline" to={root + 'usage-history'}>
          Back to usage history
        </Link>
      </Panel>
    </Page>
  );
}
