import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Page, Table } from '../../customers/shared/UI';
import { root } from '../shared/domain';
import { PaymentForm } from '../shared/PaymentForm';
import { paymentSource } from '../shared/service';
import { asks } from '../shared/asks';
import { orderLinks } from '../shared/format';
import { useAsk } from '../shared/use-ask';

export default function Pending() {
  const [params] = useSearchParams();
  const [order, pay] = useState<string>();
  const { ask, dialog } = useAsk();
  return (
    <Page
      title="Pending payments"
      description="Prepaid orders with an outstanding amount. Cash on Delivery has its own page."
      actions={<Button permission="payments.update" onClick={() => pay('')}>Simulate payment</Button>}
    >
      <Table
        resource="customers"
        source={paymentSource('pending')}
        initial={Object.fromEntries(params)}
        filters={{
          from: 'date',
          to: 'date',
          queue: [
            'Awaiting payment',
            'Awaiting confirmation',
            'Awaiting capture',
            'Partially paid',
            'Expired session',
          ],
          method: 'options',
          customer: 'text',
          seller: 'options',
          min: 'number',
          max: 'number',
        }}
        to={(r) => root + 'transactions/' + r.id}
        actions={(r) => {
          const c = r.context!;
          const editable = c.editable === 'true';
          const live = editable && !!c.attempt;
          const authorized = c.state === 'Authorized';
          return {
            'Simulate confirmation':
              live && !authorized && c.lapsed !== 'true' && (() => ask(asks.simulate(c.attempt))),
            'Capture payment':
              live &&
              authorized &&
              c.lapsed !== 'true' &&
              (() => ask(asks.capture(c.attempt, Number(c.authorized)))),
            [authorized ? 'Void authorization' : 'Cancel attempt']:
              live && (() => ask(asks.close(c.attempt, authorized))),
            'Retry or pay balance':
              editable && (!live || c.lapsed === 'true') && (() => pay(c.order)),
            ...orderLinks(r),
          };
        }}
      />
      {order !== undefined && <PaymentForm orderId={order} close={() => pay(undefined)} />}
      {dialog}
    </Page>
  );
}
