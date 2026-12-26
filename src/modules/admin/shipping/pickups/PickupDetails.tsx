import { useParams, useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Facts, Page, Panel, Wait } from '../../customers/shared/UI';
import { badge, when } from '../../payments/shared/format';
import { Records } from '../../payments/shared/UI';
import { asks } from '../shared/asks';
import { DocumentDialog } from '../shared/DocumentDialog';
import { manifest } from '../shared/documents';
import { activePickup } from '../shared/domain';
import { useRecord, useShippingConfig } from '../shared/service';
import { Go, History } from '../shared/UI';
import { useAsk } from '../shared/use-ask';

export default function PickupDetails() {
  const { id = '' } = useParams();
  const [params, set] = useSearchParams();
  const q = useRecord('shipping-pickups', id);
  const { data: config } = useShippingConfig();
  const { ask, dialog } = useAsk();
  if (!q.data) return <Wait query={q} />;
  const { pickup: p, shipments, activity } = q.data;
  const open = activePickup(p) && config?.settings;
  const ready = open && p.status !== 'Failed' ? open : undefined;
  return (
    <Page
      title={p.id}
      description={p.warehouse + ' · ' + p.partner}
      actions={
        <>
          <Go to="pickups">All pickups</Go>
          <Button variant="outline" onClick={() => set({ document: 'manifest' })}>
            Pickup manifest
          </Button>
        </>
      }
    >
      <Panel title="Pickup">
        <div className="cu-line">
          {badge(p.status)}
          {p.reason && <span>{p.reason}</span>}
        </div>
        <Facts
          data={{
            Address: p.address,
            Sellers: p.sellers.join(', '),
            Date: p.date,
            Window: p.window,
            Collector: p.collector,
            Packages: p.packages,
            'Picked up': p.pickedAt && when(p.pickedAt),
            Notes: p.notes,
          }}
        />
        <div className="cu-line">
          {ready && (
            <>
              <Button permission="shipping.update" onClick={() => ask(asks.picked(p.id, p.packages, ready.confirmPickup))}>
                Confirm pickup
              </Button>
              <Button permission="shipping.assign" variant="outline" onClick={() => ask(asks.collector(p.id, p.collector))}>
                Assign collector
              </Button>
              <Button permission="shipping.update" variant="outline" onClick={() => ask(asks.pickupFailed(p.id))}>
                Record failure
              </Button>
            </>
          )}
          {open && (
            <>
              <Button permission="shipping.update" variant="outline" onClick={() => ask(asks.pickupLater(p.id, open))}>
                Reschedule
              </Button>
              <Button variant="destructive" onClick={() => ask(asks.pickupCancel(p.id))}>
                Cancel pickup
              </Button>
            </>
          )}
          <Go to={'/admin/warehouses/list/' + p.warehouseId}>Warehouse</Go>
          <Go to={'partners/' + p.partnerId}>Partner</Go>
        </div>
      </Panel>
      <Panel title="Shipments">
        <Records
          columns={['Shipment', 'AWB', 'Order', 'Packages', 'Status']}
          rows={shipments.map((t) => ({
            id: t.id,
            cells: [
              <Go key="g" to={'shipments/' + t.id}>
                {t.id}
              </Go>,
              t.awb,
              t.orderId,
              t.packages.length,
              badge(t.status),
            ],
          }))}
        />
      </Panel>
      <Panel title="Earlier schedules">
        <Records
          columns={['Date', 'Window', 'Reason for change', 'Changed']}
          empty="The schedule never changed."
          rows={p.history.map((h) => ({
            id: h.at,
            cells: [h.date, h.window, h.reason, when(h.at)],
          }))}
        />
      </Panel>
      <History rows={activity} />
      {dialog}
      {params.get('document') && (
        <DocumentDialog content={manifest(p, shipments)} close={() => set({})} />
      )}
    </Page>
  );
}
