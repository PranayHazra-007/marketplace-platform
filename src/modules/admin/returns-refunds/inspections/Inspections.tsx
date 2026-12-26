import { Page, Table } from '../../customers/shared/UI';
import { asks } from '../shared/asks';
import { inspectionStatuses, root } from '../shared/domain';
import { returnsSource } from '../shared/service';
import { useStart } from '../shared/UI';
import { useAsk } from '../shared/use-ask';

export default function Inspections() {
  const { key, initial } = useStart();
  const { ask, dialog } = useAsk();
  return (
    <Page
      title="Quality inspection"
      description="Received returns. The stock decision and the refund decision are separate."
    >
      <Table
        key={key}
        resource="customers"
        source={returnsSource('inspections', 'Inspection, return, order, inbound or product')}
        initial={initial}
        filters={{
          status: inspectionStatuses,
          stock: ['Recorded', 'Pending'],
          warehouse: 'options',
          from: 'date',
          to: 'date',
        }}
        columns
        to={(r) => root + 'inspections/' + r.id}
        actions={(r) => ({
          'Start inspection':
            r.context?.inspectionStatus === 'Pending' && (() => ask(asks.inspect(r.id))),
          'Record result':
            r.context?.inspectionStatus === 'In Progress' && root + 'inspections/' + r.id,
          'Record stock decision':
            r.context?.['can-dispose'] === '1' && root + 'inspections/' + r.id,
          'View return': root + 'requests/' + r.context?.return,
        })}
      />
      {dialog}
    </Page>
  );
}
