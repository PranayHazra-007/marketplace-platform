import { Panel, Wait } from '../../customers/shared/UI';
import { badge } from '../../payments/shared/format';
import { Records } from '../../payments/shared/UI';
import { useFulfillments, useShipping } from './service';
import { Go } from './UI';

/** Shipments of one order, shown on the order page and the COD page. */
export function OrderShipments({ orderId }: { orderId: string }) {
  const q = useShipping('shipments', { order: orderId, export: '1' });
  const open = useFulfillments({ order: orderId });
  if (!q.data) return <Wait query={q} />;
  return (
    <Panel title="Shipments · simulated">
      <Records
        columns={['Shipment', 'AWB', 'Seller', 'Partner', 'Expected', 'Status', 'Open']}
        empty="No shipment yet. Shipping Management records the dispatch and the delivery."
        rows={q.data.rows.map((r) => ({
          id: r.id,
          cells: [
            r.id,
            r.values.AWB,
            r.values.Seller,
            r.values.Partner,
            r.values['Expected by'],
            badge(String(r.values.Status)),
            <Go key="g" to={'shipments/' + r.id}>
              Shipment details
            </Go>,
          ],
        }))}
      />
      {!!open.data?.length && (
        <div className="cu-line">
          <Go to={'shipments/create?order=' + orderId} variant="default">
            Create shipment
          </Go>
        </div>
      )}
    </Panel>
  );
}
