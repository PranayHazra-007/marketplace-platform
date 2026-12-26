import { Page, Table } from '../../../customers/shared/UI';
import { source } from '../../services/access';

export default function History() {
  return (
    <Page
      title="Access history"
      description="Access changes and refused requests. Kept in this browser only, so it is not a tamper-proof audit log."
    >
      <Table
        resource="customers"
        source={source('history', 'access/history', 'Event, actor, target or reason')}
        filters={{ type: 'options', actor: 'options', module: 'options', outcome: 'options', from: 'date', to: 'date' }}
        stats={false}
        columns
      />
    </Page>
  );
}
