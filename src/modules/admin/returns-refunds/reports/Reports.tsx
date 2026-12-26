import { useSearchParams } from 'react-router-dom';
import { Page, Panel, Select, Table, type FilterSpec } from '../../customers/shared/UI';
import type { Row } from '../../customers/shared/contracts';
import { refundStatuses } from '../../payments/shared/domain';
import { recent } from '../../payments/shared/format';
import {
  adjustmentTypes,
  disputeStatuses,
  inspectionStatuses,
  pickupStatuses,
  reasons,
  refundModes,
  refundSources,
  replacementStatuses,
  reports,
  resolutions,
  returnStatuses,
  root,
  severities,
} from '../shared/domain';
import { returnsSource } from '../shared/service';

type Report = (typeof reports)[number];
const period: FilterSpec = { from: 'date', to: 'date' };
const method = [...refundModes, 'Imported refund'];
const requests: FilterSpec = {
  ...period,
  seller: 'options',
  category: 'options',
  reason: reasons,
  resolution: resolutions,
  status: returnStatuses,
};
const filters: Partial<Record<Report, FilterSpec>> = {
  'Category-wise returns': period,
  'Product-wise returns': period,
  'Seller-wise returns': period,
  'Reverse pickups': {
    ...period,
    status: pickupStatuses,
    partner: 'options',
    warehouse: 'options',
  },
  'Quality inspections': { ...period, status: inspectionStatuses, warehouse: 'options' },
  Replacements: { ...period, status: replacementStatuses, warehouse: 'options' },
  'Pending refunds': { ...period, kind: refundSources, status: refundStatuses },
  'Completed refunds': { ...period, method },
  'Refund methods': { ...period, method },
  'Failed refunds': { ...period, method },
  'Seller adjustments': { ...period, type: adjustmentTypes, seller: 'options' },
  'Return disputes': { ...period, status: disputeStatuses, severity: severities },
};
const rate =
  'Returned units divided by delivered units, for orders that were placed in the period. Packages returned to origin were never delivered, so they are not counted.';
const notes: Partial<Record<Report, string>> = {
  'Category-wise returns': rate,
  'Product-wise returns': rate,
  'Seller-wise returns': rate,
  'Return reasons':
    'Each share is divided by all returns that were not cancelled. Reasons of imported returns are simulated.',
  'Pending refunds':
    'The period uses the date of the refund request. Remaining amounts are not sent yet.',
  'Completed refunds':
    'The period uses the refund date. Imported refunds have no transaction record.',
  'Refund methods': 'Each share is divided by the value of all successful refunds in the period.',
  'Seller adjustments': 'Negative amounts reduce the earnings of the party. No payout is made.',
  'Damaged returns': 'Units that the inspection counted as damaged.',
};
function target(report: Report, r: Row) {
  const x = r.context ?? {};
  const name = encodeURIComponent(r.id);
  if (report === 'Return reasons') return 'requests?reason=' + name;
  if (report === 'Category-wise returns') return 'requests?category=' + name;
  if (report === 'Product-wise returns') return 'requests?search=' + name;
  if (report === 'Seller-wise returns') return 'requests?seller=' + name;
  if (report === 'Refund methods') return 'refund-transactions?method=' + name;
  if (report === 'Reverse pickups') return 'reverse-pickups/' + r.id;
  if (report === 'Quality inspections') return 'inspections/' + r.id;
  if (report === 'Replacements') return 'replacements/' + r.id;
  if (report === 'Pending refunds') return 'refund-requests/' + r.id;
  if (report === 'Completed refunds' || report === 'Failed refunds')
    return x.url ?? 'refund-transactions/' + r.id;
  if (report === 'Seller adjustments') return 'seller-adjustments/' + r.id;
  if (report === 'Return disputes') return 'disputes/' + r.id;
  return 'requests/' + (x.return ?? r.values.Return);
}
export default function Reports() {
  const [params, set] = useSearchParams();
  const { report: requested, ...rest } = Object.fromEntries(params);
  const report = reports.find((r) => r === requested) ?? reports[0];
  return (
    <Page title="Return reports" description="Simulated records of this browser.">
      <Panel>
        <Select
          title="Report"
          empty=""
          value={report}
          set={(r) => set({ report: r })}
          options={reports}
        />
        <p>
          The CSV holds every row that matches the filters. Reports identify customers by code only.{' '}
          {notes[report]}
        </p>
      </Panel>
      <Table
        key={report + JSON.stringify(rest)}
        resource="customers"
        source={returnsSource('reports', 'Search this report')}
        fixed={{ report }}
        initial={Object.keys(rest).length ? rest : recent()}
        filters={filters[report] ?? requests}
        columns
        to={(r) => root + target(report, r)}
      />
    </Page>
  );
}
