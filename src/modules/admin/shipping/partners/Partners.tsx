import { Page, Table } from '../../customers/shared/UI';
import { partnerTypes, root, services } from '../shared/domain';
import { yesNo } from '../shared/format';
import { shippingSource, useSend, useShippingConfig } from '../shared/service';
import { Go } from '../shared/UI';

export default function Partners() {
  const { data } = useShippingConfig();
  const send = useSend();
  return (
    <Page
      title="Shipping partners"
      description="Demonstration partners. No courier API is connected and no credentials are stored."
      actions={
        <Go to="partners/create" variant="default">
          Create partner
        </Go>
      }
    >
      <Table
        resource="customers"
        source={shippingSource('partners', 'Partner name or code')}
        filters={{
          type: partnerTypes,
          service: services,
          cod: yesNo,
          state: ['Active', 'Inactive'],
        }}
        to={(r) => root + 'partners/' + r.id}
        actions={(r) => {
          const partner = data?.partners.find((p) => p.id === r.id);
          return {
            Edit: root + 'partners/' + r.id + '/edit',
            'View shipments': root + 'shipments?partner=' + encodeURIComponent(r.values.Partner!),
            [partner?.active ? 'Disable' : 'Enable']:
              !!partner &&
              (() =>
                send.mutate({ action: 'partner', data: { ...partner, active: !partner.active } })),
          };
        }}
      />
    </Page>
  );
}
