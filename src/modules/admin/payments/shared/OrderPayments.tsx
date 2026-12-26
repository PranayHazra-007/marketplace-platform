import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Facts, Panel, Wait } from '../../customers/shared/UI';
import { money } from '../../orders/shared/domain';
import { usePayment } from './service';
import { Go, Records } from './UI';
import { badge, when } from './format';
import { PaymentForm } from './PaymentForm';

/** Payment summary shown on the order page. */
export function OrderPayments({ orderId }: { orderId: string }) {
  const q = usePayment(orderId);
  const [open, set] = useState(false);
  if (!q.data) return <Wait query={q} />;
  const { payment, figures: f, transactions, collection, editable } = q.data;
  return (
    <Panel title="Payment records · simulated">
      <Facts
        data={{
          Reference: payment.reference,
          Status: f.status,
          Payable: money(f.obligation),
          'Paid (net)': money(f.net),
          Authorized: money(f.authorized),
          Outstanding: money(f.outstanding),
          'Refund commitments': money(f.committed),
        }}
      />
      <Records
        columns={['Transaction', 'Type', 'Method', 'Amount', 'Status', 'Date']}
        rows={transactions.map((t) => ({
          id: t.id,
          cells: [t.reference, t.type, t.method, money(t.amount), badge(t.status), when(t.date)],
        }))}
      />
      <div className="cu-line">
        <Go to={'transactions/' + payment.id}>Payment details</Go>
        {collection && <Go to={'cod/' + collection.id}>COD collection</Go>}
        {editable && f.outstanding > 0 && !collection && (
          <Button permission="payments.update" onClick={() => set(true)}>Simulate payment</Button>
        )}
      </div>
      {open && <PaymentForm orderId={orderId} close={() => set(false)} />}
    </Panel>
  );
}
