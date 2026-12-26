import { useSearchParams } from 'react-router-dom';
import { Page, Table } from '../../customers/shared/UI';
import { collectionStatuses, remittanceStatuses, root } from '../shared/domain';
import { paymentSource, usePaymentConfig } from '../shared/service';
import { Go } from '../shared/UI';
import { asks } from '../shared/asks';
import { orderLinks, recent } from '../shared/format';
import { useAsk } from '../shared/use-ask';

export default function Cod() {
  const [params] = useSearchParams();
  const { data: config } = usePaymentConfig();
  const { ask, dialog } = useAsk();
  return (
    <Page
      title="COD payments"
      description="Collection and remittance are separate events. Shipping Management records cash when a shipment is delivered. Collectors are mock references."
      actions={<Go to="reports?report=COD remittances">Remittance report</Go>}
    >
      <Table
        resource="customers"
        source={paymentSource('cod')}
        initial={params.size ? Object.fromEntries(params) : recent()}
        filters={{
          from: 'date',
          to: 'date',
          collection: collectionStatuses,
          remittance: remittanceStatuses,
          customer: 'text',
          seller: 'options',
          min: 'number',
          max: 'number',
        }}
        to={(r) => root + 'cod/' + r.id}
        actions={(r) => ({
          'Record collection':
            !!config &&
            Number(r.context?.eligible) > 0 &&
            (() =>
              ask(
                asks.collect(r.id, Number(r.context!.eligible), config.settings.confirmCollection),
              )),
          'Record remittance':
            !!config &&
            Number(r.context?.held) > 0 &&
            (() =>
              ask(asks.remit(r.id, Number(r.context!.held), config.settings.confirmRemittance))),
          'Report discrepancy':
            root + 'disputes/create?type=COD Collection Discrepancy&reference=' + r.context?.order,
          ...orderLinks(r),
        })}
      />
      {dialog}
    </Page>
  );
}
