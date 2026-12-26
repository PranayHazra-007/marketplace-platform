import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Page, Panel, Table, Wait } from '../../../customers/shared/UI';
import { badge } from '../../../payments/shared/format';
import { Go, useStart } from '../../components/ui';
import { ScheduleDialog, asks, useAsk } from '../../components/use-actions';
import { categories, channels, root } from '../../constants';
import { useList, useSend } from '../../hooks/use-notifications';
import { listSource } from '../../services/notifications';

export default function Scheduled() {
  const { key, initial } = useStart();
  const [view, setView] = useState<'Table' | 'Timeline'>('Table');
  const [schedule, setSchedule] = useState<{ id: string; reschedule: boolean }>();
  const { ask, dialog } = useAsk();
  const send = useSend();
  return (
    <Page
      title="Scheduled notifications"
      description="Times are shown in the zone each schedule was set in. A simulated process sends due notifications while this application is open. Nothing is delivered when the browser is closed."
      actions={
        <>
          <Button
            variant="outline"
            disabled={send.isPending}
            onClick={() => send.mutate({ action: 'processDue' })}
          >
            Process due schedules
          </Button>
          <div className="cu-line" role="group" aria-label="View">
            {(['Table', 'Timeline'] as const).map((v) => (
              <Button
                key={v}
                size="sm"
                variant={view === v ? 'default' : 'outline'}
                aria-pressed={view === v}
                onClick={() => setView(v)}
              >
                {v} view
              </Button>
            ))}
          </div>
          <Go to="create" variant="default">
            Create notification
          </Go>
        </>
      }
    >
      {view === 'Table' ? (
        <Table
          key={key}
          resource="customers"
          source={listSource('scheduled', 'Notification ID or title')}
          initial={initial}
          filters={{
            category: categories,
            channel: channels,
            status: ['Scheduled', 'Paused', 'Due now', 'Cancelled'],
            from: 'date',
            to: 'date',
          }}
          columns
          to={(r) => root + r.id}
          actions={(r) => {
            const x = r.context ?? {};
            const id = r.id;
            return {
              'View notification': root + id,
              'Edit notification': x['can-edit'] === '1' && root + id + '/edit',
              Reschedule:
                x['can-reschedule'] === '1' && (() => setSchedule({ id, reschedule: true })),
              'Pause schedule':
                x['can-pause'] === '1' &&
                !x.paused &&
                (() =>
                  ask(
                    asks.confirmed(
                      'Pause ' + id,
                      'A paused schedule does not run until it is resumed.',
                      { action: 'pauseSchedule', id, paused: true },
                    ),
                  )),
              'Resume schedule':
                x['can-pause'] === '1' &&
                !!x.paused &&
                (() =>
                  ask(
                    asks.confirmed('Resume ' + id, 'The schedule runs again from its next time.', {
                      action: 'pauseSchedule',
                      id,
                      paused: false,
                    }),
                  )),
              'Send now (mock)': x['can-send'] === '1' && (() => ask(asks.send(id))),
              'Cancel schedule': x['can-cancel'] === '1' && (() => ask(asks.cancel(id))),
              'Schedule again':
                x.status === 'Cancelled' && (() => setSchedule({ id, reschedule: false })),
            };
          }}
        />
      ) : (
        <Timeline />
      )}
      {schedule && <ScheduleDialog id={schedule.id} close={() => setSchedule(undefined)} />}
      {dialog}
    </Page>
  );
}
function Timeline() {
  const q = useList('scheduled', { export: '1', sort: 'Date', dir: 'asc' });
  if (!q.data) return <Wait query={q} />;
  const days = new Map<string, typeof q.data.rows>();
  for (const r of q.data.rows.filter((x) => x.values.Status !== 'Cancelled')) {
    const d = String(r.values.Date);
    days.set(d, [...(days.get(d) ?? []), r]);
  }
  return (
    <Panel title="Timeline">
      {!days.size && <p>Nothing is scheduled.</p>}
      {[...days].map(([date, rows]) => (
        <section key={date} className="grid gap-1" aria-label={date}>
          <h3>{date}</h3>
          {rows.map((r) => (
            <div key={r.id} className="cu-line border-l-2 pl-4">
              <strong>{String(r.values.Time)}</strong>
              <Link className="underline" to={root + r.id}>
                {String(r.values.Title)}
              </Link>
              <span>{String(r.values.Channels)}</span>
              <span>
                {String(r.values.Recurrence)} · {String(r.values['Time zone'])}
              </span>
              {badge(String(r.values.Status))}
            </div>
          ))}
        </section>
      ))}
    </Panel>
  );
}
