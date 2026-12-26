import { useParams, useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Facts, Page, Panel, Wait } from '../../customers/shared/UI';
import { address, money, sum } from '../../orders/shared/domain';
import { badge, when } from '../../payments/shared/format';
import { Breakdown, Records } from '../../payments/shared/UI';
import { asks } from '../shared/asks';
import { DocumentDialog } from '../shared/DocumentDialog';
import { shipmentDocument, shipmentDocuments } from '../shared/documents';
import { weight } from '../shared/domain';
import { useRecord } from '../shared/service';
import { Go, History, Items, QuotePanel, Tabs, Timeline } from '../shared/UI';
import { useShipmentActions } from '../shared/use-ask';

const tabs = [
  'Overview',
  'Shipment Items',
  'Packages',
  'Pickup Information',
  'Delivery Assignment',
  'Tracking Timeline',
  'Delivery Attempts',
  'Proof of Delivery',
  'Shipping Charges',
  'Activity History',
];
export default function Details() {
  const { id = '' } = useParams();
  const [params, set] = useSearchParams();
  const q = useRecord('shipments', id);
  const { ask, dialog, actions, config } = useShipmentActions();
  if (!q.data) return <Wait query={q} />;
  const { shipment: t, pickup: p, assignment, rto, cash, context: x } = q.data;
  const tab = tabs.find((name) => name === params.get('tab')) ?? tabs[0];
  const document = shipmentDocuments.find((d) => d === params.get('document'));
  const open = (name: string) => set({ tab, document: name });
  const commands = Object.entries(
    actions({ id, values: { City: t.city }, context: x }, config),
  ).filter(([name, run]) => run && !name.startsWith('View') && name !== 'Preview shipping label');
  const tasks = [...new Set(t.items.map((i) => i.taskId))];
  return (
    <Page
      title={t.id}
      description={
        when(t.createdAt) +
        (q.data.editable ? '' : ' · Imported before Shipping Management. Read-only.')
      }
      actions={
        <>
          <Go to="shipments">All shipments</Go>
          {t.status === 'Delivered' && (
            <Go to={'/admin/returns-refunds/requests?order=' + t.orderId}>Customer returns</Go>
          )}
          {t.status === 'Delivered' && (
            <Go to={'/admin/reviews/delivery?shipment=' + t.id}>Delivery feedback</Go>
          )}
        </>
      }
    >
      <Panel title={t.partner + ' · ' + t.service}>
        <div className="cu-line">
          {badge(t.status)}
          {q.data.delayed && badge('Delayed')}
          <strong>{t.awb || 'AWB not generated'}</strong>
          <span>Tracking {t.tracking || 'not generated'}</span>
          <span>Expected {t.promised || 'not recorded'}</span>
        </div>
        <div className="cu-line">
          {commands.map(([name, run]) =>
            typeof run === 'string' ? (
              <Go key={name} to={run}>
                {name}
              </Go>
            ) : (
              run && (
                <Button
                  key={name}
                  variant={
                    ['Cancel shipment', 'Record failed attempt', 'Return to origin'].includes(name)
                      ? 'destructive'
                      : 'outline'
                  }
                  onClick={run}
                >
                  {name}
                </Button>
              )
            ),
          )}
        </div>
      </Panel>
      <Tabs label="Shipment sections" names={tabs} value={tab} set={(name) => set({ tab: name })} />
      {tab === 'Overview' && (
        <>
          <div className="cu-pair">
            <Panel title="Related records">
              <Facts
                data={{
                  Customer: t.customer,
                  Seller: t.store,
                  Warehouse: t.warehouse,
                  Zone: t.zone,
                  Payment: t.method,
                }}
              />
              <div className="cu-line">
                <Go to={'/admin/orders/list/' + t.orderId}>Order {t.orderId}</Go>
                <Go to={'/admin/orders/seller-orders/' + t.sellerOrderId}>Seller order</Go>
                <Go to={'/admin/customers/list/' + t.customerId}>Customer</Go>
                {t.sellerId && <Go to={'/admin/sellers/list/' + t.sellerId}>Seller</Go>}
                {t.warehouseId && <Go to={'/admin/warehouses/list/' + t.warehouseId}>Warehouse</Go>}
                <Go to={'/admin/payments/transactions/PAY-' + t.orderId}>Payment</Go>
                {q.data.editable &&
                  tasks.map((task) => (
                    <Go key={task} to={'/admin/orders/fulfillment/' + task}>
                      {task}
                    </Go>
                  ))}
                {t.outbounds.map((o) => (
                  <Go key={o} to={'/admin/warehouses/outbound/' + o}>
                    Outbound task
                  </Go>
                ))}
              </div>
            </Panel>
            <Panel title="Addresses">
              <Facts
                data={{
                  Pickup: t.pickupAddress,
                  'Delivery (order snapshot)': t.address ? address(t.address) : t.city,
                }}
              />
            </Panel>
          </div>
          <Panel title="Documents · demonstration only">
            <div className="cu-line">
              {shipmentDocuments.map((name) => (
                <Button
                  key={name}
                  variant="outline"
                  disabled={
                    (name === 'Delivery confirmation' && !t.deliveredAt) ||
                    (name === 'Package labels' && !t.packages.length)
                  }
                  onClick={() => open(name)}
                >
                  {name}
                </Button>
              ))}
            </div>
          </Panel>
          {rto && (
            <Panel title="Return to origin">
              <div className="cu-line">
                {badge(rto.status)}
                <span>{rto.reason}</span>
                <Go to={'rto/' + rto.id}>{rto.id}</Go>
              </div>
            </Panel>
          )}
          <Panel title="Exceptions">
            <Records
              columns={['Exception', 'Severity', 'Status', 'Description', 'Open']}
              rows={q.data.exceptions.map((e) => ({
                id: e.id,
                cells: [
                  e.type,
                  e.severity,
                  badge(e.status),
                  e.description,
                  <Go key="g" to={'/admin/orders/exceptions/' + e.id}>
                    Review
                  </Go>,
                ],
              }))}
            />
          </Panel>
        </>
      )}
      {tab === 'Shipment Items' && (
        <Panel title="Shipment items">
          <Items items={t.items} />
        </Panel>
      )}
      {tab === 'Packages' && (
        <Panel title="Packages">
          <Records
            columns={[
              'Package',
              'Type',
              'Size (cm)',
              'Actual',
              'Volumetric',
              'Chargeable',
              'Fragile',
              'Items',
              'Status',
            ]}
            empty="Package details were not recorded for this shipment."
            rows={t.packages.map((k) => ({
              id: k.id,
              cells: [
                k.id,
                k.type,
                [k.length, k.width, k.height].join(' × '),
                weight(k.grams),
                weight(k.volumetric),
                weight(k.chargeable),
                k.fragile ? 'Yes' : 'No',
                t.items
                  .filter((i) => i.packageId === k.id)
                  .map((i) => i.sku + ' × ' + i.quantity)
                  .join(', '),
                badge(k.status),
              ],
            }))}
          />
        </Panel>
      )}
      {tab === 'Pickup Information' && (
        <Panel title="Pickup">
          <div className="cu-line">{badge(q.data.pickupStatus)}</div>
          {p ? (
            <>
              <Facts
                data={{
                  Pickup: p.id,
                  Address: p.address,
                  Date: p.date,
                  Window: p.window,
                  Collector: p.collector,
                  Packages: p.packages,
                  'Picked up': p.pickedAt && when(p.pickedAt),
                }}
              />
              <div className="cu-line">
                <Go to={'pickups/' + p.id}>Pickup details</Go>
              </div>
            </>
          ) : (
            <p>No pickup is linked to this shipment.</p>
          )}
        </Panel>
      )}
      {tab === 'Delivery Assignment' && (
        <Panel title="Assignment history">
          {assignment && x.assignment && (
            <div className="cu-line">
              <span>
                Current: {assignment.assignee}, {assignment.status}
              </span>
              {['Assigned', 'Reassigned'].includes(assignment.status) && (
                <Button permission="shipping.update" onClick={() => ask(asks.accept(assignment.id))}>Accept assignment</Button>
              )}
              {config && (
                <Button permission="shipping.assign" variant="outline" onClick={() => ask(asks.reassign(assignment.id, config))}>
                  Reassign
                </Button>
              )}
            </div>
          )}
          <Records
            columns={['Assignment', 'Type', 'Assignee', 'Expected', 'Status', 'Assigned', 'Open']}
            empty="Not assigned yet."
            rows={q.data.assignments.map((a) => ({
              id: a.id,
              cells: [
                a.id,
                a.type,
                a.assignee,
                a.expected,
                badge(a.status),
                when(a.createdAt),
                <Go key="g" to={'assignments/' + a.id}>
                  Details
                </Go>,
              ],
            }))}
          />
        </Panel>
      )}
      {tab === 'Tracking Timeline' && (
        <Panel title="Tracking timeline">
          <Timeline events={t.events} />
        </Panel>
      )}
      {tab === 'Delivery Attempts' && (
        <Panel title="Delivery attempts">
          <Records
            columns={['Attempt', 'Date', 'Result', 'Reason', 'Notes', 'Next step', 'Agent']}
            rows={t.attempts.map((a) => ({
              id: a.id,
              cells: [
                a.status === 'Failed' ? (
                  <Go key="g" to={'failed-deliveries/' + a.id}>
                    {a.id}
                  </Go>
                ) : (
                  a.id
                ),
                when(a.date),
                badge(a.status),
                a.reason || '—',
                a.notes || '—',
                a.next || '—',
                a.by,
              ],
            }))}
          />
        </Panel>
      )}
      {tab === 'Proof of Delivery' && (
        <Panel title="Proof of delivery · simulated">
          {t.proof ? (
            <Facts
              data={{
                Reference: t.proof.id,
                Method: t.proof.method,
                Recipient: t.proof.recipient,
                'Mock evidence reference': t.proof.media,
                Notes: t.proof.notes,
                Status: t.proof.status,
                Confirmed: when(t.proof.date),
              }}
            />
          ) : x.canDeliver && config ? (
            <>
              <p>
                No real OTP, signature or photo is collected. The delivered units and any due cash
                are confirmed in the same step.
              </p>
              <div className="cu-line">
                <Button permission="shipping.update"
                  onClick={() =>
                    ask(
                      asks.deliver(
                        t.id,
                        sum(t.items, (i) => i.quantity),
                        cash ? Math.max(0, cash.expected - cash.collected) : 0,
                        config.settings,
                      ),
                    )
                  }
                >
                  Confirm delivery
                </Button>
              </div>
            </>
          ) : (
            <p>
              {t.status === 'Delivered'
                ? 'Delivered without a recorded proof.'
                : 'Proof can be recorded when the shipment is out for delivery.'}
            </p>
          )}
        </Panel>
      )}
      {tab === 'Shipping Charges' && (
        <div className="cu-pair">
          <Breakdown
            title="Financial details"
            data={{
              'Shipping charged in the order': money(t.charge),
              'Estimated carrier cost': t.quote ? money(t.quote.carrier) : 'Not recorded',
              'Actual carrier cost': t.actualCost === null ? 'Not recorded' : money(t.actualCost),
              ...(cash
                ? {
                    'COD amount for this shipment': money(cash.expected),
                    'COD collected': money(cash.collected),
                    'COD collection': cash.status,
                    'Order remittance': cash.remittance,
                  }
                : { 'COD amount': 'Not applicable' }),
            }}
            note="Cash is recorded once in COD Payments. Carrier cost is not marketplace revenue."
          />
          {t.quote ? (
            <QuotePanel title="Rate calculation" quote={t.quote} />
          ) : (
            <Panel title="Rate calculation">
              <p>No rate was recorded for this shipment.</p>
            </Panel>
          )}
        </div>
      )}
      {tab === 'Activity History' && <History rows={q.data.activity} />}
      {dialog}
      {document && (
        <DocumentDialog content={shipmentDocument(document, t)} close={() => set({ tab })} />
      )}
    </Page>
  );
}
