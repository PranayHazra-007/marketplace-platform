import { useState } from 'react';
import { Fields, Page, Panel, Table } from '../../customers/shared/UI';
import { matchZone, root } from '../shared/domain';
import { yesNo } from '../shared/format';
import { shippingSource, useSend, useShippingConfig } from '../shared/service';
import { Go } from '../shared/UI';

export default function Zones() {
  const { data } = useShippingConfig();
  const send = useSend();
  const [place, set] = useState({ pin: '700001', city: 'Kolkata', state: 'West Bengal' });
  const result = data && matchZone(data.zones, { ...place, country: 'India', warehouseId: '' });
  return (
    <Page
      title="Shipping zones"
      description="Zones set delivery days, COD and restrictions for a region."
      actions={
        <Go to="zones/create" variant="default">
          Create zone
        </Go>
      }
    >
      <Panel title="Preview zone matching">
        <Fields data={place} set={set} keys={['pin', 'city', 'state']} />
        <p role="status">
          {!result
            ? 'Loading zones…'
            : result.conflict || (result.zone ? 'Matches ' + result.zone.name : 'No zone matches')}
        </p>
        <p>
          The most specific rule wins: PIN rule, city, state, then country. Priority 1 is first
          within one level. A PIN code rule with its own zone overrides this result.
        </p>
      </Panel>
      <Table
        resource="customers"
        source={shippingSource('zones', 'Zone, code, state, city or PIN rule')}
        filters={{ state: ['Active', 'Inactive'], cod: yesNo }}
        to={(r) => root + 'zones/' + r.id + '/edit'}
        actions={(r) => {
          const zone = data?.zones.find((z) => z.id === r.id);
          return {
            'View shipments': root + 'shipments?zone=' + encodeURIComponent(r.values.Zone!),
            [zone?.active ? 'Disable' : 'Enable']:
              !!zone &&
              (() => send.mutate({ action: 'zone', data: { ...zone, active: !zone.active } })),
          };
        }}
      />
    </Page>
  );
}
