import { useSearchParams } from 'react-router-dom';
import { Page, Panel, Select, Table, type FilterSpec } from '../../customers/shared/UI';
import { recent } from '../../payments/shared/format';
import { benefitTypes, effectiveStatuses, fundingSources, reports, root } from '../shared/domain';
import { promotionSource } from '../shared/service';

const filters: FilterSpec = {
  from: 'date',
  to: 'date',
  type: benefitTypes,
  campaign: 'options',
  seller: 'options',
  category: 'options',
  product: 'text',
  group: 'options',
  funding: fundingSources,
  status: effectiveStatuses,
};
const notes: Record<string, string> = {
  'Order-level discount allocation':
    'One row per order line. Platform and seller shares add up to the discount after cancellations and returns.',
  'Campaign performance':
    'Assisted order value is the value of orders that used the campaign. It is not extra revenue.',
  'Promotion budgets':
    'Used is the discount money that still counts: cancelled and returned units give theirs back.',
  'Active promotions': 'Status is read at the time of the request.',
};
export default function Reports() {
  const [params, set] = useSearchParams();
  const { report: asked, ...rest } = Object.fromEntries(params);
  const report = reports.find((r) => r === asked) ?? reports[0];
  return (
    <Page
      title="Reports & analytics"
      description="Reports read the same redemption records as the overview. Amounts after cancellations and returns."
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
          The CSV holds every row that matches the filters. Text that could be read as a formula is
          escaped. {notes[report]}
        </p>
      </Panel>
      <Table
        key={report + JSON.stringify(rest)}
        resource="customers"
        source={promotionSource('reports', 'Search this report')}
        fixed={{ report }}
        initial={{ ...recent(), ...rest }}
        filters={filters}
        columns
        to={(r) =>
          r.context?.order
            ? '/admin/orders/list/' + r.context.order
            : r.context?.view
              ? root + r.context.view + '/' + r.id
              : root + 'reports'
        }
      />
    </Page>
  );
}
