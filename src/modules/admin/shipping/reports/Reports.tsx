import { useSearchParams } from 'react-router-dom';
import { Page, Panel, Select, Table, type FilterSpec } from '../../customers/shared/UI';
import type { Row } from '../../customers/shared/contracts';
import { paymentMethods } from '../../dashboard/types';
import { recent } from '../../payments/shared/format';
import {
  assignmentStatuses,
  failureReasons,
  reports,
  root,
  rtoReasons,
  services,
  shipmentStatuses,
} from '../shared/domain';
import { yesNo } from '../shared/format';
import { shippingSource } from '../shared/service';

type Report = (typeof reports)[number];
const period: FilterSpec = { from: 'date', to: 'date' };
const parties: FilterSpec = {
  ...period,
  partner: 'options',
  seller: 'options',
  warehouse: 'options',
  zone: 'options',
};
const special: Partial<Record<Report, FilterSpec>> = {
  'PIN code serviceability': {
    city: 'options',
    region: 'options',
    zone: 'options',
    partner: 'options',
    cod: yesNo,
    reverse: yesNo,
    express: yesNo,
    state: ['Active', 'Disabled'],
  },
  'Delivery assignments': { ...parties, state: assignmentStatuses, agent: 'options' },
  'Failed deliveries': { ...parties, reason: failureReasons },
  'Delivery attempts': { ...parties, reason: failureReasons },
  RTO: { ...parties, reason: rtoReasons },
};
const notes: Partial<Record<Report, string>> = {
  'Partner performance':
    'Delivered is divided by shipments. Failed is divided by all attempts. On time is divided by deliveries that have a promised and a delivered date.',
  'Zone-wise shipments':
    'Delivered is divided by shipments. Failed is divided by all attempts. On time is divided by deliveries that have a promised and a delivered date.',
  'Shipping cost':
    'Estimated and actual carrier costs are separate from the charge that the customer paid.',
  'COD shipments':
    'Expected cash is the share of one shipment. Remittance is recorded for the whole order in COD Payments.',
  'PIN code serviceability': 'Configured demonstration rules, not courier coverage.',
};
function target(report: Report, r: Row) {
  if (report === 'Partner performance') return 'shipments?partner=' + encodeURIComponent(r.id);
  if (report === 'Zone-wise shipments') return 'shipments?zone=' + encodeURIComponent(r.id);
  if (report === 'PIN code serviceability') return 'serviceability?search=' + r.values.PIN;
  if (report === 'Delivery assignments') return 'assignments/' + r.id;
  if (report === 'RTO') return 'rto/' + r.id;
  if (report === 'Failed deliveries') return 'failed-deliveries/' + r.id;
  return 'shipments/' + r.context?.shipment;
}
export default function Reports() {
  const [params, set] = useSearchParams();
  const { report: requested, ...rest } = Object.fromEntries(params);
  const report = reports.find((r) => r === requested) ?? reports[0];
  const start = report === 'PIN code serviceability' ? {} : recent();
  return (
    <Page
      title="Shipping reports"
      description="Simulated operational records. The period uses the shipment creation date."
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
          The CSV holds every row that matches the filters. Reports identify customers by code only.{' '}
          {notes[report]}
        </p>
      </Panel>
      <Table
        key={report + JSON.stringify(rest)}
        resource="customers"
        source={shippingSource('reports', 'Search this report')}
        fixed={{ report }}
        initial={Object.keys(rest).length ? rest : start}
        filters={
          special[report] ?? {
            ...parties,
            status: shipmentStatuses,
            service: services,
            method: paymentMethods,
            delayed: yesNo,
          }
        }
        columns
        to={(r) => root + target(report, r)}
      />
    </Page>
  );
}
