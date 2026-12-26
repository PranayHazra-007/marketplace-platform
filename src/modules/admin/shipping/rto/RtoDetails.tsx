import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Facts, Page, Panel, Wait } from '../../customers/shared/UI';
import { money, sum } from '../../orders/shared/domain';
import { badge, when } from '../../payments/shared/format';
import { Records } from '../../payments/shared/UI';
import { asks } from '../shared/asks';
import { DocumentDialog } from '../shared/DocumentDialog';
import { receipt } from '../shared/documents';
import type { Rto } from '../shared/domain';
import { useRecord, useSend } from '../shared/service';
import { Go, History, Items } from '../shared/UI';
import { useAsk } from '../shared/use-ask';

export default function RtoDetails() {
  const { id = '' } = useParams();
  const q = useRecord('rto-shipments', id);
  const { ask, dialog } = useAsk();
  const [printing, print] = useState(false);
  if (!q.data) return <Wait query={q} />;
  const { rto: r, shipment: t, activity } = q.data;
  const step = (action: Parameters<typeof asks.rtoStep>[0], name: string) => (
    <Button onClick={() => ask(asks.rtoStep(action, id))}>{name}</Button>
  );
  return (
    <Page
      title={r.id}
      description={r.shipmentId + ' · ' + r.reason}
      actions={
        <>
          <Go to="rto">All returns to origin</Go>
          {r.receivedAt && (
            <Button permission="shipping.update" variant="outline" onClick={() => print(true)}>
              RTO receipt
            </Button>
          )}
        </>
      }
    >
      <Panel title="Return to origin">
        <div className="cu-line">
          {badge(r.status)}
          {r.discrepancy && <span role="alert">{r.discrepancy}</span>}
        </div>
        <Facts
          data={{
            'Return warehouse': r.warehouse,
            Inspection: r.inspection,
            'Return cost': money(r.cost),
            Requested: when(r.createdAt),
            Received: r.receivedAt && when(r.receivedAt),
            Completed: r.completedAt && when(r.completedAt),
            Notes: r.notes,
            Resolution: r.resolution,
            'Pending refund requirement': r.refundId || 'None',
          }}
        />
        <div className="cu-line">
          {r.status === 'Requested' && step('rtoApprove', 'Approve')}
          {['Approved', 'Initiated'].includes(r.status) && step('rtoDispatch', 'Dispatch return')}
          {r.status === 'Inspected' && step('rtoRestock', 'Restock accepted units')}
          {['Partially Restocked', 'Exception'].includes(r.status) && (
            <Button permission="shipping.update" onClick={() => ask(asks.rtoComplete(id, r.discrepancy))}>
              Complete return
            </Button>
          )}
          {['Requested', 'Approved', 'Initiated'].includes(r.status) && (
            <Button variant="destructive" onClick={() => ask(asks.rtoCancel(id))}>
              Cancel return
            </Button>
          )}
          <Go to={'shipments/' + r.shipmentId}>Shipment</Go>
          <Go to={'/admin/orders/list/' + r.orderId}>Order</Go>
          <Go to={'/admin/warehouses/list/' + r.warehouseId}>Return warehouse</Go>
          {r.inboundId && <Go to={'/admin/warehouses/inbound/' + r.inboundId}>Inbound shipment</Go>}
          {r.refundId && (
            <Go to={'/admin/returns-refunds/refund-requests/' + r.refundId}>Refund requirement</Go>
          )}
        </div>
      </Panel>
      {['In Transit', 'Inspection Pending'].includes(r.status) && <Count key={r.status} rto={r} />}
      <Panel title="Unit counts">
        <Records
          columns={['SKU', 'Product', 'Expected', 'Received', 'Accepted', 'Damaged', 'Missing']}
          rows={r.items.map((i) => ({
            id: i.skuId,
            cells: [i.sku, i.name, i.expected, i.received, i.accepted, i.damaged, i.missing],
          }))}
        />
        <p>Only accepted units become available stock, after put-away.</p>
      </Panel>
      <Panel title="Shipment items">
        <Items items={t.items} />
      </Panel>
      <History rows={activity} />
      {dialog}
      {printing && <DocumentDialog content={receipt(r)} close={() => print(false)} />}
    </Page>
  );
}
/** Counts received units first, then divides them into accepted and damaged. */
function Count({ rto: r }: { rto: Rto }) {
  const receiving = r.status === 'In Transit';
  const [good, set] = useState<Record<string, number>>(() =>
    Object.fromEntries(r.items.map((i) => [i.skuId, receiving ? i.expected : i.received])),
  );
  const [reason, explain] = useState('');
  const send = useSend();
  const limit = (i: Rto['items'][number]) => (receiving ? i.expected : i.received);
  const valid = r.items.every((i) => {
    const n = good[i.skuId];
    return Number.isInteger(n) && n >= 0 && n <= limit(i);
  });
  const rest = valid ? sum(r.items, (i) => limit(i) - good[i.skuId]) : 0;
  return (
    <Panel title={receiving ? 'Receive units' : 'Record inspection'}>
      <form
        className="cu"
        onSubmit={(e) => {
          e.preventDefault();
          send.mutate(
            receiving
              ? {
                  action: 'rtoReceive',
                  id: r.id,
                  lines: r.items.map((i) => ({ skuId: i.skuId, quantity: good[i.skuId] })),
                  reason,
                }
              : {
                  action: 'rtoInspect',
                  id: r.id,
                  lines: r.items.map((i) => ({
                    skuId: i.skuId,
                    accepted: good[i.skuId],
                    damaged: i.received - good[i.skuId],
                  })),
                },
          );
        }}
      >
        <div className="cu-fields">
          {r.items.map((i) => (
            <label key={i.skuId}>
              {i.sku} {receiving ? 'received' : 'accepted'}, of {limit(i)}
              <input
                type="number"
                min={0}
                max={limit(i)}
                value={Number.isNaN(good[i.skuId]) ? '' : good[i.skuId]}
                onChange={(e) => set({ ...good, [i.skuId]: e.target.valueAsNumber })}
              />
            </label>
          ))}
          {receiving && rest > 0 && (
            <label>
              Reason for missing units
              <input value={reason} onChange={(e) => explain(e.target.value)} />
            </label>
          )}
        </div>
        <p role="status">
          {rest} units are {receiving ? 'missing' : 'damaged and stay unavailable'}.
        </p>
        {send.error && <p role="alert">{send.error.message}</p>}
        <div className="cu-line">
          <Button
            type="submit"
            disabled={!valid || send.isPending || (receiving && rest > 0 && !reason.trim())}
          >
            {send.isPending ? 'Saving…' : receiving ? 'Confirm receipt' : 'Save inspection'}
          </Button>
        </div>
      </form>
    </Panel>
  );
}
