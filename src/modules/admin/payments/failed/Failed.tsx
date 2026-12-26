import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Page, Table } from '../../customers/shared/UI';
import { root } from '../shared/domain';
import { PaymentForm } from '../shared/PaymentForm';
import { paymentSource } from '../shared/service';
import { orderLinks, recent } from '../shared/format';

export default function Failed() {
  const [params] = useSearchParams();
  const [order, pay] = useState<string>();
  return (
    <Page
      title="Failed payments"
      description="Retry success rate is successful retries divided by all completed retries. A retry always creates a new attempt."
    >
      <Table
        resource="customers"
        source={paymentSource('failed')}
        initial={params.size ? Object.fromEntries(params) : recent()}
        filters={{
          from: 'date',
          to: 'date',
          reason: 'options',
          method: 'options',
          attempt: ['Failed', 'Expired'],
          customer: 'text',
        }}
        to={(r) => root + 'transactions/' + r.id + '?tab=Payment attempts'}
        actions={(r) => ({
          'Retry payment':
            r.context?.editable === 'true' &&
            r.context.outstanding !== '0' &&
            (() => pay(r.context!.order)),
          'Create payment issue': root + 'disputes/create?reference=' + r.context?.order,
          ...orderLinks(r),
        })}
      />
      {order !== undefined && <PaymentForm orderId={order} close={() => pay(undefined)} />}
    </Page>
  );
}
