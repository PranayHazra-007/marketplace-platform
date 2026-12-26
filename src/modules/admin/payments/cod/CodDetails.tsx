import { useParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Facts, Page, Panel, Wait } from '../../customers/shared/UI';
import { money } from '../../orders/shared/domain';
import { OrderShipments } from '../../shipping/shared/OrderShipments';
import { usePayment, usePaymentConfig } from '../shared/service';
import { Breakdown, Go, Records } from '../shared/UI';
import { asks } from '../shared/asks';
import { badge, when } from '../shared/format';
import { useAsk } from '../shared/use-ask';

const labels = {
  collect: 'Cash collected',
  fail: 'Collection failed',
  exception: 'Discrepancy',
  remit: 'Cash remitted',
};
export default function CodDetails() {
  const { id = '' } = useParams();
  const q = usePayment(id);
  const config = usePaymentConfig();
  const { ask, dialog } = useAsk();
  if (!q.data || !config.data) return <Wait query={q.data ? config : q} />;
  const { collection: c, order, payment, editable } = q.data;
  const s = config.data.settings;
  if (!c)
    return (
      <Page
        title={id}
        description="This order has no active COD collection."
        actions={<Go to="cod">COD payments</Go>}
      >
        <Panel>
          <Go to={'transactions/' + payment.id}>Payment details</Go>
        </Panel>
      </Page>
    );
  const held = c.collected - c.remitted;
  return (
    <Page
      title={c.id}
      description={'Simulated cash collection · ' + when(payment.createdAt)}
      actions={<Go to="cod">COD payments</Go>}
    >
      <Panel title={order.customer}>
        <div className="cu-line">
          <strong>{money(c.expected)}</strong>
          {badge(c.status)}
          {badge(c.remittance)}
        </div>
        <div className="cu-line">
          {editable && c.eligible > 0 && (
            <Button permission="payments.update" onClick={() => ask(asks.collect(c.id, c.eligible, s.confirmCollection))}>
              Record collection
            </Button>
          )}
          {held > 0 && (
            <Button permission="payments.reconcile"
              variant={c.eligible ? 'outline' : 'default'}
              onClick={() => ask(asks.remit(c.id, held, s.confirmRemittance))}
            >
              Record remittance
            </Button>
          )}
          <Go to={'/admin/orders/list/' + order.id}>Order</Go>
          <Go to={'/admin/customers/list/' + order.customerId}>Customer</Go>
          <Go to={'transactions/' + payment.id}>Payment details</Go>
        </div>
        {!c.eligible && c.outstanding > 0 && (
          <p>
            Cash is recorded when Shipping Management confirms the delivery. The rest can be recorded
            here.
          </p>
        )}
      </Panel>
      <div className="cu-pair">
        <Breakdown
          title="Cash position"
          data={{
            'Expected collection': money(c.expected),
            Collected: money(c.collected),
            'Outstanding from customer': money(c.outstanding),
            Remitted: money(c.remitted),
            'Held by collector': money(held),
          }}
          note="Remittance moves cash custody. It never adds a customer payment."
        />
        <Panel title="References">
          <Facts
            data={{
              Order: order.id,
              'Mock shipment': c.shipment,
              Collector: c.collector,
              'Last collected': c.collectedAt && when(c.collectedAt),
              'Last remitted': c.remittedAt && when(c.remittedAt),
              'Discrepancy reason': c.discrepancy,
            }}
          />
        </Panel>
      </div>
      {editable && <OrderShipments orderId={order.id} />}
      <Panel title="Collection and remittance history">
        <Records
          columns={['Event', 'Amount', 'Collector', 'Reference', 'Reason', 'Recorded by', 'Date']}
          rows={c.events.map((e) => ({
            id: e.id,
            cells: [
              labels[e.kind],
              e.amount ? money(e.amount) : '—',
              e.collector || '—',
              e.reference || '—',
              e.reason || '—',
              e.by,
              when(e.date),
            ],
          }))}
        />
      </Panel>
      {dialog}
    </Page>
  );
}
