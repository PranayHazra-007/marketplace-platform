import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Facts, Page, Panel, Wait } from '../../../customers/shared/UI';
import { badge, when } from '../../../payments/shared/format';
import { Records } from '../../../payments/shared/UI';
import { Tabs } from '../../../shipping/shared/UI';
import { Conversation } from '../../components/Conversation';
import { AttachmentList, Go } from '../../components/ui';
import { useTicketAsks } from '../../components/use-ticket-asks';
import { doneStatuses, root, transitions } from '../../constants';
import { useOptions, useSupport } from '../../hooks/use-support';
import type { TicketDetail } from '../../types';

export default function TicketDetails() {
  const { ticketId = '' } = useParams();
  const q = useSupport<TicketDetail>('tickets/' + ticketId);
  const settings = useOptions().data?.settings;
  const asks = useTicketAsks();
  const [tab, setTab] = useState('Conversation');
  if (!q.data || q.error || q.data.ticket.id !== ticketId || !settings) return <Wait query={q} />;
  const { ticket: t, requester, policy } = q.data;
  const agentName = asks.agents.find((a) => a.id === t.agentId)?.name ?? 'Unassigned';
  const done = doneStatuses.includes(t.status);
  const next = transitions[t.status];
  const dispute = settings.categories.find((c) => c.name === t.category)?.queue === 'dispute';
  const history = t.activity.slice().reverse();
  const timeline = (rows: typeof history) => (
    <Records
      columns={['Date', 'Event', 'Before', 'After', 'Notes', 'By']}
      rows={rows.map((a) => ({
        id: a.id,
        cells: [when(a.at), a.type, a.previous || '—', a.next || '—', a.note || '—', a.by],
      }))}
      empty="Nothing recorded."
    />
  );
  const action = (name: string, run: () => void) => (
    <Button variant="outline" size="sm" onClick={run}>
      {name}
    </Button>
  );
  return (
    <Page
      title={t.id + ' · ' + t.subject}
      description={'Created ' + when(t.createdAt) + ' · Assigned to ' + agentName}
      actions={<Go to="tickets">All tickets</Go>}
    >
      <div className="cu-line">
        <div className="cu-cell flex-wrap">
          {badge(t.status)}
          {badge(t.priority)}
          {badge(q.data.slaStatus)}
          {t.archived && badge('Archived')}
        </div>
        {!['Closed', 'Cancelled'].includes(t.status) && (
          <Go to={'tickets/' + t.id + '/edit'}>Edit</Go>
        )}
        {!done && action(t.agentId ? 'Reassign' : 'Assign', () => asks.assign([t.id]))}
        {!done && action('Priority', () => asks.priority([t.id], t.priority))}
        {next.length > 0 && action('Change status', () => asks.status(t))}
        {next.includes('Resolved') && action('Resolve', () => asks.resolve(t.id))}
        {!done && action('Escalate', () => asks.escalate(t.id))}
        {!done && action('Merge', () => asks.merge(t.id))}
        {next.includes('Reopened') && action('Reopen', () => asks.reopen(t.id))}
        {next.includes('Closed') && action('Close', () => asks.close([t.id]))}
        {done && !t.archived && action('Archive', () => asks.archive([t.id]))}
        {dispute &&
          action('Record decision', () =>
            asks.show({
              title: 'Record a dispute decision',
              description: 'This records the support decision only. No money moves.',
              data: { note: '' },
              submit: (d) => ({ action: 'decision', id: t.id, note: String(d.note) }),
            }),
          )}
      </div>
      {t.mergedInto && (
        <p>
          Merged into{' '}
          <Link className="underline" to={root + 'tickets/' + t.mergedInto}>
            {t.mergedInto}
          </Link>
        </p>
      )}
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="cu min-w-0">
          <Panel title="Description">
            <p className="whitespace-pre-wrap break-words">{t.description}</p>
            <AttachmentList files={t.attachments} />
          </Panel>
          <Tabs
            label="Ticket sections"
            names={['Conversation', 'Activity', 'Resolution history', 'Requester history']}
            value={tab}
            set={setTab}
          />
          {tab === 'Conversation' && (
            <Conversation key={t.id} ticket={t} agentName={agentName} settings={settings} />
          )}
          {tab === 'Activity' && <Panel title="Activity timeline">{timeline(history)}</Panel>}
          {tab === 'Resolution history' && (
            <Panel title="Resolution history">
              {t.resolution && <p>{t.resolution}</p>}
              {timeline(
                history.filter(
                  (a) =>
                    a.type === 'Decision' ||
                    ['Resolved', 'Closed', 'Reopened', 'Cancelled'].includes(a.next),
                ),
              )}
            </Panel>
          )}
          {tab === 'Requester history' && (
            <Panel title="Other tickets from this requester">
              <Records
                columns={['Ticket', 'Subject', 'Status', 'Created']}
                rows={q.data.history.map((h) => ({
                  id: h.id,
                  cells: [
                    <Link key="l" className="underline" to={root + 'tickets/' + h.id}>
                      {h.id}
                    </Link>,
                    h.subject,
                    badge(h.status),
                    when(h.createdAt),
                  ],
                }))}
                empty="No other tickets."
              />
            </Panel>
          )}
        </div>
        <div className="cu min-w-0">
          <Panel title="Requester">
            <Facts
              data={{
                Name: requester.name,
                Type: requester.type,
                Status: requester.status,
                Email: requester.email || 'Unavailable',
                Phone: requester.phone || 'Unavailable',
              }}
            />
          </Panel>
          <Panel title="Ticket">
            <Facts
              data={{
                Agent: agentName,
                Category: t.category,
                Subcategory: t.subcategory,
                Priority: t.priority,
                Tags: t.tags.join(', ') || '—',
              }}
            />
          </Panel>
          <Panel title="SLA">
            <Facts
              data={{
                Policy: policy?.name ?? 'No policy',
                'First response due': t.sla.responseDue ? when(t.sla.responseDue) : '—',
                'First responded': t.firstResponseAt ? when(t.firstResponseAt) : 'Not yet',
                'Resolution due': t.sla.resolutionDue ? when(t.sla.resolutionDue) : '—',
                Resolved: t.resolvedAt ? when(t.resolvedAt) : 'Not yet',
                'Paused since': t.sla.pausedAt ? when(t.sla.pausedAt) : '—',
              }}
            />
          </Panel>
          <Panel title="Related records">
            {!q.data.related.length && <p>No linked records.</p>}
            {q.data.related.map((r) => (
              <p key={r.label}>
                {r.label}:{' '}
                <Link className="underline" to={r.path}>
                  {r.id}
                </Link>
              </p>
            ))}
          </Panel>
          {q.data.escalations.length > 0 && (
            <Panel title="Escalations">
              {q.data.escalations.map((e) => (
                <p key={e.id} className="cu-cell flex-wrap">
                  <Link className="underline" to={root + 'escalations'}>
                    {e.id}
                  </Link>
                  Level {e.level} {badge(e.status)}
                </p>
              ))}
            </Panel>
          )}
          {settings.satisfactionEnabled && q.data.satisfaction && (
            <Panel title="Customer feedback (read only)">
              <Facts
                data={{
                  Rating: q.data.satisfaction.rating + ' / 5',
                  Comment: q.data.satisfaction.comment || '—',
                  Submitted: when(q.data.satisfaction.submittedAt),
                }}
              />
            </Panel>
          )}
        </div>
      </div>
      {asks.dialog}
    </Page>
  );
}
