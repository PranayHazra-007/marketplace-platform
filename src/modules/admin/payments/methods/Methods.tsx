import { Page, Table } from '../../customers/shared/UI';
import { root } from '../shared/domain';
import { paymentSource, usePaymentConfig, useSend } from '../shared/service';
import { Go } from '../shared/UI';
import { useAsk } from '../shared/use-ask';

export default function Methods() {
  const { data } = usePaymentConfig();
  const send = useSend();
  const { ask, dialog } = useAsk();
  return (
    <Page
      title="Payment methods"
      description="Changes apply to new payments only. Past transactions keep their method and fee."
      actions={
        <Go to="methods/create" variant="default">
          Add method
        </Go>
      }
    >
      <Table
        resource="customers"
        source={{ ...paymentSource('methods'), placeholder: 'Method name or code' }}
        filters={{
          active: [
            { id: 'true', name: 'Active' },
            { id: 'false', name: 'Inactive' },
          ],
          from: 'date',
          to: 'date',
        }}
        to={(r) => root + 'methods/' + r.id}
        actions={(r) => {
          const method = data?.methods.find((m) => m.id === r.id);
          return {
            Edit: root + 'methods/' + r.id + '/edit',
            'Move up': () => send.mutate({ action: 'move', id: r.id, up: true }),
            'Move down': () => send.mutate({ action: 'move', id: r.id, up: false }),
            [method?.active ? 'Deactivate' : 'Activate']:
              !!method &&
              (() =>
                ask({
                  title: (method.active ? 'Deactivate ' : 'Activate ') + method.name,
                  description: method.active
                    ? 'New payments cannot use this method. Open attempts can still be completed or cancelled, and past transactions stay unchanged.'
                    : 'New payments can use this method again.',
                  destructive: method.active,
                  submit: () => ({ action: 'method', data: { ...method, active: !method.active } }),
                })),
            Transactions: root + 'transactions?method=' + r.values.Method,
          };
        }}
      />
      {dialog}
    </Page>
  );
}
