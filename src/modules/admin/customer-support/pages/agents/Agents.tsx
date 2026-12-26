import { Page, Table } from '../../../customers/shared/UI';
import { root } from '../../constants';
import { source } from '../../hooks/use-support';
import { useAgentAsks } from './use-agent-asks';

export default function Agents() {
  const asks = useAgentAsks();
  return (
    <Page
      title="Agent Management"
      description="Support profiles for staff. Sign-in stays with the existing admin account."
    >
      <Table
        source={source('agents', 'agents', 'Agent ID, name or email')}
        resource="customers"
        filters={{ team: 'options', availability: 'options' }}
        to={(r) => root + 'agents/' + r.id}
        actions={(r) => ({
          'Availability and team': () => asks.edit(r.id),
          'Assign tickets': root + 'agents/' + r.id,
          'Transfer tickets': () => asks.transfer(r.id),
        })}
        columns
      />
      {asks.dialog}
    </Page>
  );
}
