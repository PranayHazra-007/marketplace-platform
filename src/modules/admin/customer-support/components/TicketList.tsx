import { useSearchParams } from 'react-router-dom';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Page, Table, type FilterSpec } from '../../customers/shared/UI';
import { encodeCsv } from '../../customers/shared/csv';
import type { Row } from '../../customers/shared/contracts';
import { doneStatuses, root, transitions } from '../constants';
import { source } from '../hooks/use-support';
import type { SupportTicketStatus } from '../types';
import { downloadCsv } from '../utils/download';
import { Go } from './ui';
import { useTicketAsks } from './use-ticket-asks';

/** Every queue page is this list with a fixed filter, so no ticket is ever copied. */
export function TicketList({
  title,
  description,
  queue,
  children,
}: {
  title: string;
  description: string;
  queue?: 'complaint' | 'dispute' | 'order' | 'payment' | 'refund';
  children?: ReactNode;
}) {
  const [params] = useSearchParams();
  const asks = useTicketAsks();
  const filters: FilterSpec = {
    status: 'options',
    priority: 'options',
    ...(queue ? { issue: 'options' } : { category: 'options' }),
    requesterType: 'options',
    agent: 'options',
    sla: 'options',
    archived: 'options',
    createdFrom: 'date',
    createdTo: 'date',
    updatedFrom: 'date',
    updatedTo: 'date',
  };
  function actions(r: Row) {
    const status = r.context?.status as SupportTicketStatus;
    const done = doneStatuses.includes(status);
    const next = transitions[status];
    return {
      Edit: !['Closed', 'Cancelled'].includes(status) && root + 'tickets/' + r.id + '/edit',
      [r.values.Agent === 'Unassigned' ? 'Assign agent' : 'Reassign agent']:
        !done && (() => asks.assign([r.id])),
      'Change priority': !done && (() => asks.priority([r.id], r.context?.priority)),
      'Change status':
        next.length > 0 && (() => asks.status({ id: r.id, status, priority: 'Medium' })),
      Escalate: !done && (() => asks.escalate(r.id)),
      'Merge duplicate': !done && (() => asks.merge(r.id)),
      Reopen: next.includes('Reopened') && (() => asks.reopen(r.id)),
      Close: next.includes('Closed') && (() => asks.close([r.id])),
      Archive: done && !r.context?.archived && (() => asks.archive([r.id])),
      Export: () => downloadCsv('support-' + r.id, encodeCsv([r])),
    };
  }
  return (
    <Page
      title={title}
      description={description}
      actions={
        <Go to="tickets/create" primary>
          Create ticket
        </Go>
      }
    >
      <Table
        key={params.toString()}
        source={source(
          queue ?? 'tickets',
          'tickets',
          'Ticket ID, subject or requester',
          queue ? { queue } : {},
        )}
        resource="customers"
        initial={Object.fromEntries(params)}
        filters={filters}
        columns
        actions={actions}
        to={(r) => root + 'tickets/' + r.id}
        bulk={(ids, clear) => (
          <>
            {(
              [
                ['Assign', asks.assign],
                ['Priority', asks.priority],
                ['Close', asks.close],
                ['Archive', asks.archive],
              ] as const
            ).map(([name, run]) => (
              <Button key={name} variant="outline" size="sm" onClick={() => run(ids)}>
                {name}
              </Button>
            ))}
            {ids.length > 1 && (
              <Button variant="outline" size="sm" onClick={() => asks.mergeSelected(ids)}>
                Merge
              </Button>
            )}
            <Button variant="ghost" size="sm" onClick={clear}>
              Done
            </Button>
          </>
        )}
      />
      {children}
      {asks.dialog}
    </Page>
  );
}
