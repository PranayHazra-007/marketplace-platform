import { useState } from 'react';
import { getPresetRange } from '@/modules/admin/dashboard/utils/dates';
import { customerFilters } from '../management/actions';
import { Page, Panel, Table, Select, Wait } from '../shared/UI';
import { reports } from '../shared/contracts';
import { useConfig } from '../shared/service';
export default function Reports() {
  const [report, set] = useState(reports[0]),
    q = useConfig();
  if (!q.data) return <Wait query={q} />;
  return (
    <Page title="Reports & analytics">
      <Panel>
        <Select title="Report" options={reports} empty="" value={report} set={set} />
        <p>
          Profile reports filter by registration date. Other reports use transaction, restriction or
          event dates. Spending counts delivered purchases only. Average order value divides
          spending by delivered orders. Repeat rate counts buyers with two or more deliveries among
          buyers. Retention counts buyers from the previous equal period who also bought in this
          period. Missing history is excluded.
        </p>
      </Panel>
      <Table
        key={report}
        resource="customer-reports"
        search={false}
        fixed={{ report }}
        filters={customerFilters(q.data)}
        initial={report === 'Retention' ? getPresetRange('last30') : {}}
      />
    </Page>
  );
}
