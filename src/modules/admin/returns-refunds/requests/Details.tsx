import { useParams, useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Facts, Page, Panel, Wait } from '../../customers/shared/UI';
import { address, money } from '../../orders/shared/domain';
import { badge, when } from '../../payments/shared/format';
import { Records } from '../../payments/shared/UI';
import { ApprovalPanel, EvidencePanel } from '../approvals/ApprovalPanel';
import { DispositionPanel, InspectionPanel } from '../inspections/InspectionPanel';
import { RefundPanel } from '../refund-requests/RefundPanel';
import { ReplacementPanel } from '../replacements/ReplacementPanel';
import { PickupPanel } from '../reverse-pickups/PickupPanel';
import { AdjustmentList } from '../seller-adjustments/AdjustmentList';
import { asks } from '../shared/asks';
import type { ReturnDetail } from '../shared/domain';
import { useRecord } from '../shared/service';
import { EligibilityPanel, Go, History, Items, Notes, Product, Tabs } from '../shared/UI';
import { useAsk } from '../shared/use-ask';

const tabs = [
  'Overview',
  'Return Items',
  'Customer Evidence',
  'Approval History',
  'Reverse Pickup',
  'Quality Inspection',
  'Inventory Disposition',
  'Replacement',
  'Refund Details',
  'Seller Adjustments',
  'Activity Timeline',
] as const;
export default function Details() {
  const { id = '' } = useParams();
  const [params, set] = useSearchParams();
  const q = useRecord('returns', id);
  const { ask, dialog } = useAsk();
  if (!q.data) return <Wait query={q} />;
  const d = q.data;
  const { request: r, can } = d;
  const tab = tabs.find((t) => t === params.get('tab')) ?? 'Overview';
  const open = (name: string) => set({ tab: name });
  return (
    <Page
      title={r.id}
      description={r.reason + ' · ' + r.resolution}
      actions={
        <>
          {can.approve && (
            <Go to={'approvals/' + id} variant="default">
              Review request
            </Go>
          )}
          {can.pickup && <Button permission="returns.update" onClick={() => open('Reverse Pickup')}>Schedule pickup</Button>}
          {can.inspect && <Button permission="returns.update" onClick={() => open('Quality Inspection')}>Inspect</Button>}
          {can.dispose && (
            <Button permission="returns.update" onClick={() => open('Inventory Disposition')}>Record stock decision</Button>
          )}
          {d.refund && d.refund.refund.remaining > 0 && (
            <Button permission="refunds.process" onClick={() => open('Refund Details')}>Process refund</Button>
          )}
          {can.resolve && (
            <Button variant="outline" onClick={() => ask(asks.resolve(id))}>
              Close return
            </Button>
          )}
          {can.cancel && (
            <Button variant="destructive" onClick={() => ask(asks.cancel(id))}>
              Cancel return
            </Button>
          )}
          <Go to="requests">All returns</Go>
        </>
      }
    >
      <Panel>
        <div className="cu-line justify-between">
          <div className="grid gap-3">
            {r.items.map((i) => (
              <Product key={i.itemId} item={i} detail={i.requested + ' requested'} />
            ))}
          </div>
          <div className="cu-line">
            {badge(r.status)}
            {badge(r.approval)}
            <strong>{money(d.estimate)}</strong>
          </div>
        </div>
      </Panel>
      <Tabs names={tabs} value={tab} set={open} label="Return details" />
      {tab === 'Overview' && <Overview detail={d} note={() => ask(asks.note(id))} />}
      {tab === 'Return Items' && (
        <>
          <Panel title="Return items">
            <Items items={r.items} />
            <p>The refund value uses the price, discount and tax of the order, not the catalog.</p>
          </Panel>
          {r.eligibility && <EligibilityPanel result={r.eligibility} />}
        </>
      )}
      {tab === 'Customer Evidence' && <EvidencePanel detail={d} />}
      {tab === 'Approval History' && <ApprovalPanel detail={d} />}
      {tab === 'Reverse Pickup' && <PickupPanel detail={d} />}
      {tab === 'Quality Inspection' && <InspectionPanel detail={d} />}
      {tab === 'Inventory Disposition' && <DispositionPanel detail={d} />}
      {tab === 'Replacement' && <ReplacementPanel detail={d} />}
      {tab === 'Refund Details' &&
        (d.refund ? (
          <RefundPanel detail={d.refund} />
        ) : (
          <Panel title="Refund">
            <p>
              {r.origin === 'Imported'
                ? money(d.estimate) + ' was refunded before this module existed.'
                : r.resolution === 'Refund'
                  ? 'The refund request is created when the inspection is complete.'
                  : 'This return is resolved with a replacement, so no refund is owed.'}
            </p>
          </Panel>
        ))}
      {tab === 'Seller Adjustments' && (
        <>
          <AdjustmentList rows={d.adjustments} />
          {r.origin !== 'Imported' && r.sellerId && (
            <div className="cu-line">
              <Button permission="returns.create" variant="outline" onClick={() => ask(asks.adjust(id))}>
                Post adjustment
              </Button>
            </div>
          )}
        </>
      )}
      {tab === 'Activity Timeline' && <History rows={d.activity} />}
      {dialog}
    </Page>
  );
}
function Overview({ detail: d, note }: { detail: ReturnDetail; note: () => void }) {
  const { request: r } = d;
  return (
    <>
      <Panel title="Return overview">
        <Facts
          data={{
            Order: r.orderId,
            'Seller order': r.sellerOrderId,
            Customer: r.customer + ' · ' + r.code,
            Seller: r.seller,
            Store: r.store,
            Payment: d.paymentMethod,
            Reason: r.reason,
            Description: r.description,
            Resolution: r.resolution,
            'Reverse pickup': d.pickup?.status ?? 'Not scheduled',
            Inspection: d.inspection?.status ?? 'Not started',
            Replacement: d.replacement?.status ?? 'None',
            Refund: d.refund?.refund.status ?? 'None',
            Reviewer: r.reviewer || 'Not assigned',
            'Pickup address (order snapshot)': address(r.address),
            Requested: when(r.createdAt),
            Approved: r.approvedAt && when(r.approvedAt),
            Completed: r.completedAt && when(r.completedAt),
            'Created by': r.by,
          }}
        />
        {r.exception && <p>Authorized exception: {r.exception}</p>}
        <div className="cu-line">
          <Go to={'/admin/orders/list/' + r.orderId}>Order</Go>
          <Go to={'/admin/orders/seller-orders/' + r.sellerOrderId}>Seller order</Go>
          <Go to={'/admin/customers/list/' + r.customerId}>Customer</Go>
          {r.sellerId && <Go to={'/admin/sellers/list/' + r.sellerId}>Seller</Go>}
          {r.shipments.map((id) => (
            <Go key={id} to={'/admin/shipping/shipments/' + id}>
              Shipment {id}
            </Go>
          ))}
          <Go to={'/admin/payments/transactions/PAY-' + r.orderId}>Payment</Go>
          {r.inboundId && (
            <Go to={'/admin/warehouses/inbound/' + r.inboundId}>Warehouse inbound</Go>
          )}
          <Go to={'/admin/inventory/stock/' + r.items[0].skuId}>Inventory</Go>
        </div>
      </Panel>
      {d.gaps.length > 0 && (
        <Panel title="Reward points that could not be reversed">
          <Records
            columns={['Points', 'Reason', 'Date']}
            rows={d.gaps.map((g) => ({ id: g.id, cells: [g.points, g.reason, when(g.date)] }))}
          />
          <p>The customer balance is never made negative. Decide on these points separately.</p>
        </Panel>
      )}
      <Panel title="Return disputes">
        <Records
          columns={['Dispute', 'Type', 'Severity', 'Status', 'Open']}
          rows={d.disputes.map((x) => ({
            id: x.id,
            cells: [
              x.id,
              x.type,
              badge(x.severity),
              badge(x.status),
              <Go key="g" to={'disputes/' + x.id}>
                Dispute details
              </Go>,
            ],
          }))}
          empty="No dispute."
        />
        {r.origin !== 'Imported' && (
          <div className="cu-line">
            <Go to={'disputes/create?return=' + r.id}>Create dispute</Go>
          </div>
        )}
      </Panel>
      <Notes rows={r.notes} add={r.origin === 'Imported' ? undefined : note} />
    </>
  );
}
