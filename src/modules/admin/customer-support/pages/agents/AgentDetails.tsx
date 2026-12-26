import { Link, useParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import type { AgentDetail } from '@/mocks/data/support-query';
import { Facts, Metrics, Page, Panel, Wait } from '../../../customers/shared/UI';
import { badge, when } from '../../../payments/shared/format';
import { Records } from '../../../payments/shared/UI';
import { Go } from '../../components/ui';
import { root } from '../../constants';
import { useSupport } from '../../hooks/use-support';
import { duration, percent, score } from '../../utils/metrics';
import { useAgentAsks } from './use-agent-asks';

export default function AgentDetails() {
  const { agentId = '' } = useParams();
  const q = useSupport<AgentDetail>('agents/' + agentId);
  const asks = useAgentAsks();
  if (!q.data || q.error || q.data.agent.id !== agentId) return <Wait query={q} />;
  const { agent: a, stats: s, team, tickets, unassigned } = q.data;
  return (
    <Page title={a.name} description={a.email} actions={<Go to="agents">All agents</Go>}>
      <div className="cu-line">
        {badge(a.availability)}
        {badge(s.eligible ? 'Eligible' : 'Not eligible')}
        <Button variant="outline" size="sm" onClick={() => asks.edit(a.id)}>
          Availability and team
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={!s.eligible || !unassigned.length}
          onClick={() =>
            asks.give(
              a.id,
              unassigned.map((t) => t.id),
            )
          }
        >
          Assign ticket
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={!s.active}
          onClick={() => asks.transfer(a.id)}
        >
          Transfer tickets
        </Button>
      </div>
      <Metrics
        data={{
          assignedTickets: s.assigned,
          activeTickets: s.active + ' / ' + a.capacity,
          resolvedTickets: s.resolved,
          averageResponse: duration(s.responseMinutes),
          averageResolution: duration(s.resolutionMinutes),
          'SLA compliance': percent(s.compliance),
          satisfaction: score(s.satisfaction),
        }}
      />
      <Panel title="Profile">
        <Facts data={{ 'Agent ID': a.id, Team: team, Level: a.level, Capacity: a.capacity }} />
      </Panel>
      <Panel title="Assigned tickets">
        <Records
          columns={['Ticket', 'Subject', 'Priority', 'Status', 'Updated']}
          rows={tickets.map((t) => ({
            id: t.id,
            cells: [
              <Link key="l" className="underline" to={root + 'tickets/' + t.id}>
                {t.id}
              </Link>,
              t.subject,
              badge(t.priority),
              badge(t.status),
              when(t.updatedAt),
            ],
          }))}
          empty="No tickets assigned."
        />
      </Panel>
      {asks.dialog}
    </Page>
  );
}
