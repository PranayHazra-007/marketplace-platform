import { useParams } from 'react-router-dom';
import { Facts, Metrics, Page, Panel, Table, Wait } from '../../customers/shared/UI';
import { money } from '../../orders/shared/domain';
import { badge } from '../../payments/shared/format';
import { root, weight } from '../shared/domain';
import { shippingSource, useRecord, useShippingConfig } from '../shared/service';
import { Go } from '../shared/UI';

export default function PartnerDetails() {
  const { id = '' } = useParams();
  const q = useRecord('shipping-partners', id);
  const config = useShippingConfig();
  if (!q.data) return <Wait query={q} />;
  const { partner: p, performance: x, from, to } = q.data;
  const zones = config.data?.zones.filter((z) => p.zoneIds.includes(z.id)).map((z) => z.name);
  return (
    <Page
      title={p.name}
      description={p.code + ' · ' + p.type + (p.hybrid ? ' (hybrid)' : '')}
      actions={
        <>
          <Go to="partners">All partners</Go>
          <Go to={'partners/' + id + '/edit'} variant="default">
            Edit
          </Go>
        </>
      }
    >
      <Metrics
        data={{
          Shipments: x.shipments,
          Delivered: x.delivered,
          'Failed attempts': x.failedAttempts,
          'On time': x.onTime === null ? 'No data' : x.onTime + '%',
          'Average days': x.averageDays ?? 'No data',
          RTO: x.returned,
          Delayed: x.delayed,
          'Shipping cost': money(x.cost),
        }}
      />
      <p>
        Performance covers shipments created from {from} to {to}. On time is deliveries on or before
        the promised date, divided by deliveries that have both dates.
      </p>
      <div className="cu-pair">
        <Panel title="Profile">
          <div className="cu-line">
            {p.logo && <strong className="cu-pic cu-round">{p.logo}</strong>}
            {badge(p.active ? 'Active' : 'Inactive')}
          </div>
          <Facts
            data={{
              Description: p.description,
              Contact: p.contact,
              Email: p.email,
              Phone: p.phone,
              'Tracking prefix': p.trackingPrefix,
            }}
          />
        </Panel>
        <Panel title="Capabilities">
          <Facts
            data={{
              Services: p.services.join(', '),
              Zones: zones?.join(', ') || 'All zones',
              'PIN rules': p.pins.join(', ') || 'All PIN codes',
              'Cash on Delivery': p.cod,
              'Reverse delivery': p.reverse,
              'Maximum weight': weight(p.maximumGrams),
              'Maximum side': p.maximumCm + ' cm',
              'Volumetric divisor': p.divisor,
              'Pickup window': p.pickupWindow,
              'Delivery window': p.deliveryWindow,
            }}
          />
        </Panel>
      </div>
      <Table
        resource="customers"
        source={shippingSource('shipments', 'Shipment, AWB, order or customer')}
        fixed={{ partnerId: id, from, to }}
        stats={false}
        to={(r) => root + 'shipments/' + r.id}
      />
    </Page>
  );
}
