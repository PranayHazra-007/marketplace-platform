import { useParams } from 'react-router-dom';
import { Facts, Metrics, Page, Panel, Wait } from '../../customers/shared/UI';
import { money } from '../../orders/shared/domain';
import { usePaymentConfig, usePayments } from '../shared/service';
import { Go, MethodLabel } from '../shared/UI';
import { badge, recent, when } from '../shared/format';

export default function MethodDetails() {
  const { id = '' } = useParams();
  const q = usePaymentConfig();
  const method = q.data?.methods.find((m) => m.id === id);
  const performance = usePayments('reports', {
    ...recent(),
    report: 'Payment methods',
    method: method?.name ?? id,
  });
  if (!q.data) return <Wait query={q} />;
  if (!method)
    return (
      <Page title="Payment method not found">
        <Go to="methods">Payment methods</Go>
      </Page>
    );
  const names = (ids: string[], rows: { id: string; name: string }[]) =>
    ids.length ? ids.map((x) => rows.find((r) => r.id === x)?.name ?? x).join(', ') : 'All';
  const row = performance.data?.rows[0]?.values;
  return (
    <Page
      title={method.name}
      description={method.description}
      actions={
        <>
          <Go to="methods">Payment methods</Go>
          <Go to={'methods/' + id + '/edit'} variant="default">
            Edit method
          </Go>
        </>
      }
    >
      <Panel title="Configuration">
        <div className="cu-line">
          <MethodLabel name={method.name} icon={method.icon} />
          {badge(method.active ? 'Active' : 'Inactive')}
        </div>
        <Facts
          data={{
            Code: method.code,
            Type: method.type,
            Currency: method.currency,
            'Minimum order': money(method.minimum),
            'Maximum order': money(method.maximum),
            Fee: method.feeBasisPoints / 100 + '% + ' + money(method.feeFixed),
            'Customer groups': names(method.groups, q.data.groups),
            'Fulfillment locations': names(method.locations, q.data.locations),
            'Display order': method.order + 1,
            'Mock provider':
              q.data.providers.find((p) => p.types.includes(method.type))?.name ?? '',
            Created: when(method.createdAt),
            Updated: when(method.updatedAt),
          }}
        />
      </Panel>
      <Panel title="Performance · last 30 days">
        {!performance.data ? (
          <Wait query={performance} />
        ) : row ? (
          <Metrics
            data={{
              Transactions: row.Transactions,
              Captured: money(Math.round(Number(row['Captured (INR)']) * 100)),
              Fees: money(Math.round(Number(row['Fees (INR)']) * 100)),
              'Success rate': row['Success rate'],
            }}
          />
        ) : (
          <p>No payments used this method in the period.</p>
        )}
        <div className="cu-line">
          <Go to={'transactions?method=' + encodeURIComponent(method.name)}>Transactions</Go>
        </div>
      </Panel>
    </Page>
  );
}
