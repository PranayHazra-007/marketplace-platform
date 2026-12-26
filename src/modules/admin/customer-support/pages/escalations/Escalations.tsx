import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Page, Panel, Table, Wait } from '../../../customers/shared/UI';
import { Records } from '../../../payments/shared/UI';
import { Tabs } from '../../../shipping/shared/UI';
import { useTicketAsks } from '../../components/use-ticket-asks';
import { root } from '../../constants';
import { source, useOptions, useSupport } from '../../hooks/use-support';
import type { SLAPolicy } from '../../types';
import { duration } from '../../utils/metrics';
import { PolicyDialog } from './PolicyDialog';

export default function Escalations() {
  const [tab, setTab] = useState('Escalations');
  const [editing, edit] = useState<SLAPolicy | 'new'>();
  const policies = useSupport<SLAPolicy[]>('sla-policies');
  const settings = useOptions().data?.settings;
  const asks = useTicketAsks();
  const move = (id: string, status: 'Acknowledged' | 'Resolved' | 'Cancelled') => () =>
    asks.show({
      title: `Mark ${id} ${status.toLowerCase()}`,
      data: { note: '' },
      submit: (d) => ({ action: 'escalation', id, status, note: String(d.note) }),
    });
  return (
    <Page
      title="SLA & Escalations"
      description="Rules run when you press the button. There is no background server."
      actions={
        <>
          <Button
            variant="outline"
            onClick={() =>
              asks.show({
                title: 'Run SLA and closure rules',
                description: 'Escalates breached tickets and closes old resolved tickets.',
                submit: () => ({ action: 'runRules' }),
              })
            }
          >
            Run rules now
          </Button>
          <Button
            onClick={() =>
              asks.show({
                title: 'Escalate a ticket',
                data: { ticket: '' },
                submit: (d) => ({
                  action: 'escalate',
                  id: String(d.ticket).trim() || 'missing',
                  level: 2,
                  agentId: '',
                  reason: 'Manual escalation from the escalation list.',
                }),
              })
            }
          >
            Escalate ticket
          </Button>
        </>
      }
    >
      <Tabs label="Section" names={['Escalations', 'SLA policies']} value={tab} set={setTab} />
      {tab === 'Escalations' ? (
        <Table
          source={source('escalations', 'escalations', 'Escalation, ticket or reason')}
          resource="customers"
          filters={{ status: 'options', level: 'options' }}
          to={(r) => root + 'tickets/' + r.context?.ticket}
          columns
          actions={(r) => {
            const status = r.context?.status;
            const open = status === 'Active' || status === 'Acknowledged';
            return {
              Acknowledge: status === 'Active' && move(r.id, 'Acknowledged'),
              Resolve: open && move(r.id, 'Resolved'),
              Cancel: open && move(r.id, 'Cancelled'),
            };
          }}
        />
      ) : !policies.data || !settings ? (
        <Wait query={policies} />
      ) : (
        <Panel title="SLA policies">
          <div className="cu-line">
            <span>
              Business hours {settings.dayStart}–{settings.dayEnd}. Changes apply to new and
              re-prioritised tickets.
            </span>
            <Button onClick={() => edit('new')}>New policy</Button>
          </div>
          <Records
            columns={[
              'Name',
              'Priority',
              'Category',
              'First response',
              'Resolution',
              'Clock',
              'Pauses on',
              'Warning',
              'Escalation',
              'Status',
              'Action',
            ]}
            rows={policies.data.map((p) => ({
              id: p.id,
              cells: [
                p.name,
                p.priority,
                p.category || 'All',
                duration(p.responseMinutes),
                duration(p.resolutionMinutes),
                p.businessHours ? 'Business hours' : '24 × 7',
                p.pauseOn.join(', ') || '—',
                p.warnPercent + '%',
                p.autoEscalate ? 'Level ' + p.escalateLevel : 'Off',
                p.active ? 'Active' : 'Inactive',
                <Button key="e" variant="outline" size="sm" onClick={() => edit(p)}>
                  Edit
                </Button>,
              ],
            }))}
          />
        </Panel>
      )}
      {editing && settings && (
        <PolicyDialog
          policy={editing === 'new' ? undefined : editing}
          categories={settings.categories.map((c) => c.name)}
          close={() => edit(undefined)}
        />
      )}
      {asks.dialog}
    </Page>
  );
}
