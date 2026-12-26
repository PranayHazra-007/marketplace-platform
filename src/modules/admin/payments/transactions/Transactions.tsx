import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Page, Table } from '../../customers/shared/UI';
import {
  paymentStatuses,
  reconciliationStatuses,
  root,
  transactionStatuses,
  transactionTypes,
} from '../shared/domain';
import { PaymentForm } from '../shared/PaymentForm';
import { paymentSource } from '../shared/service';
import { orderLinks, recent } from '../shared/format';

export default function Transactions() {
  const [params] = useSearchParams();
  const [order, pay] = useState<string>();
  return (
    <Page
      title="All transactions"
      description="Simulated records. Posted transactions cannot be edited or deleted. The last 30 days are shown first."
      actions={<Button permission="payments.update" onClick={() => pay('')}>Simulate payment</Button>}
    >
      <Table
        key={params.toString()}
        resource="customers"
        source={paymentSource('transactions')}
        initial={params.size ? Object.fromEntries(params) : recent()}
        filters={{
          from: 'date',
          to: 'date',
          method: 'options',
          provider: 'options',
          type: transactionTypes,
          status: transactionStatuses,
          payment: paymentStatuses,
          reconciliation: reconciliationStatuses,
          min: 'number',
          max: 'number',
          customer: 'text',
          seller: 'options',
        }}
        columns
        to={(r) => root + 'transactions/' + r.id}
        bulk={() => null}
        actions={(r) => {
          const url = root + 'transactions/' + r.id;
          return {
            ...orderLinks(r),
            'Payment attempts': url + '?tab=Payment attempts',
            'Retry payment':
              r.context?.failed === 'true' &&
              r.context.editable === 'true' &&
              r.context.outstanding !== '0' &&
              (() => pay(r.context!.order)),
            'Review reconciliation': url + '?tab=Reconciliation',
            'Create dispute': root + 'disputes/create?reference=' + r.id,
          };
        }}
      />
      {order !== undefined && <PaymentForm orderId={order} close={() => pay(undefined)} />}
    </Page>
  );
}
