import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Page, Table } from '../../customers/shared/UI';
import { root, transactionStatuses } from '../shared/domain';
import { PaymentForm } from '../shared/PaymentForm';
import { paymentSource } from '../shared/service';
import { asks } from '../shared/asks';
import { orderLinks, recent } from '../shared/format';
import { useAsk } from '../shared/use-ask';

export default function Wallet() {
  const [params] = useSearchParams();
  const [open, set] = useState(false);
  const { ask, dialog } = useAsk();
  return (
    <Page
      title="Wallet payments"
      description="Each live payment links to one debit in the customer wallet ledger. Wallet spending is not new external cash."
      actions={<Button permission="payments.update" onClick={() => set(true)}>Simulate wallet payment</Button>}
    >
      <Table
        resource="customers"
        source={paymentSource('wallet')}
        initial={params.size ? Object.fromEntries(params) : recent()}
        filters={{
          from: 'date',
          to: 'date',
          type: ['Wallet Debit', 'Corrective Reversal'],
          status: transactionStatuses,
          customer: 'text',
          min: 'number',
          max: 'number',
        }}
        to={(r) => root + 'wallet/' + r.id}
        actions={(r) => ({
          'Customer wallet history': '/admin/customers/wallet-rewards/' + r.customerId,
          'Reverse payment': r.context?.reversible === 'true' && (() => ask(asks.reverse(r.id))),
          ...orderLinks(r),
        })}
      />
      {open && <PaymentForm wallet close={() => set(false)} />}
      {dialog}
    </Page>
  );
}
