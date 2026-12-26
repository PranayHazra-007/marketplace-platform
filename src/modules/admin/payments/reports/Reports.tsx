import { useSearchParams } from 'react-router-dom';
import { Page, Panel, Select, Table, type FilterSpec } from '../../customers/shared/UI';
import {
  paymentStatuses,
  reconciliationStatuses,
  reports,
  root,
  transactionStatuses,
  transactionTypes,
} from '../shared/domain';
import { paymentSource } from '../shared/service';
import { recent } from '../shared/format';

const batches: string[] = ['Reconciliation', 'Payment discrepancies'];
const flat: string[] = [...batches, 'Payment disputes', 'Refund requirements'];
export default function Reports() {
  const [params, set] = useSearchParams();
  const { report: requested, ...rest } = Object.fromEntries(params);
  const report = reports.find((r) => r === requested) ?? reports[0];
  const filters: FilterSpec = flat.includes(report)
    ? {
        from: 'date',
        to: 'date',
        ...(batches.includes(report) ? {} : { customer: 'text', order: 'text' }),
      }
    : {
        from: 'date',
        to: 'date',
        method: 'options',
        provider: 'options',
        payment: paymentStatuses,
        customer: 'text',
        order: 'text',
        seller: 'options',
        ...([
          'Payment transactions',
          'Successful payments',
          'Processing fees',
          'Wallet payments',
          'Seller allocations',
          'Payment methods',
          'Payment providers',
        ].includes(report)
          ? {
              type: transactionTypes,
              status: transactionStatuses,
              reconciliation: reconciliationStatuses,
            }
          : {}),
      };
  return (
    <Page
      title="Payment reports"
      description="INR values come from the shared simulated records. They are not accounting or tax statements."
    >
      <Panel>
        <Select
          title="Report"
          empty=""
          value={report}
          set={(r) => set({ report: r })}
          options={reports}
        />
        <p>
          The CSV holds every row that matches the filters. Reports identify customers by code only.
          Success rate is successful attempts divided by completed attempts. COD and wallet payments
          have no online attempts.
        </p>
      </Panel>
      <Table
        key={report + JSON.stringify(rest)}
        resource="customers"
        source={paymentSource('reports')}
        fixed={{ report }}
        initial={Object.keys(rest).length ? rest : recent()}
        filters={filters}
        to={(r) =>
          root +
          (r.context?.batch
            ? 'reconciliation/' + r.context.batch
            : r.id.startsWith('DSP-')
              ? 'disputes/' + r.id
              : r.id.startsWith('TXN-') || r.id.startsWith('ATT-')
                ? 'transactions/' + r.id
                : r.context?.order
                  ? 'transactions/PAY-' + r.context.order
                  : 'transactions')
        }
      />
    </Page>
  );
}
