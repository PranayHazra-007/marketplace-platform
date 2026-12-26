import { useSearchParams, useParams, Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Metrics, Page, Panel, Wait } from '../../../customers/shared/UI';
import { badge, when } from '../../../payments/shared/format';
import { Records } from '../../../payments/shared/UI';
import { Tabs } from '../../../shipping/shared/UI';
import { ChannelPreviews } from '../../components/Preview';
import { Channels, Facts, Go } from '../../components/ui';
import { ScheduleDialog, asks, useAsk } from '../../components/use-actions';
import { engagementEvents, root } from '../../constants';
import { useDetail } from '../../hooks/use-notifications';
import { isoToZoned, formatZoned } from '../../utils/time';
import { useState } from 'react';

const names = [
  'Overview',
  'Message content',
  'Channel previews',
  'Audience',
  'Recipient snapshot',
  'Scheduling',
  'Delivery results',
  'Engagement',
  'Activity timeline',
];
const rate = (n: number, d: number) => (d ? Math.round((1000 * n) / d) / 10 + '%' : 'Unavailable');
export default function NotificationDetails() {
  const { notificationId = '' } = useParams();
  const [params, set] = useSearchParams();
  const q = useDetail('notification', notificationId);
  const { ask, dialog } = useAsk();
  const [scheduling, setScheduling] = useState(false);
  if (!q.data) return <Wait query={q} />;
  const { notification: n, can, metrics: m, settings } = q.data;
  const tab = names.find((x) => x === params.get('tab')) ?? names[0];
  const sc = n.schedule;
  return (
    <Page
      title={n.id}
      description={n.title}
      actions={
        <>
          <Go to="all">All notifications</Go>
          {can.edit && <Go to={n.id + '/edit'}>Edit draft</Go>}
        </>
      }
    >
      <Panel title={n.title}>
        <div className="cu-line">
          {badge(n.status)}
          {badge(n.priority)}
          <span>{n.purpose}</span>
          <span>{n.category}</span>
          <span>{n.source}</span>
          <span>
            Created {when(n.createdAt)} by {n.createdBy}
          </span>
          {n.demo && <span>Demonstration data</span>}
        </div>
        <div className="cu-line">
          {can.send && <Button onClick={() => ask(asks.send(n.id))}>Send now</Button>}
          {can.schedule && (
            <Button variant="outline" onClick={() => setScheduling(true)}>
              Schedule
            </Button>
          )}
          {can.reschedule && (
            <Button variant="outline" onClick={() => setScheduling(true)}>
              Reschedule
            </Button>
          )}
          {can.pause && sc && (
            <Button
              variant="outline"
              onClick={() =>
                ask(
                  asks.confirmed(
                    (sc.paused ? 'Resume ' : 'Pause ') + n.id,
                    'A paused schedule does not run until it is resumed.',
                    { action: 'pauseSchedule', id: n.id, paused: !sc.paused },
                  ),
                )
              }
            >
              {sc.paused ? 'Resume schedule' : 'Pause schedule'}
            </Button>
          )}
          {can.cancel && (
            <Button variant="outline" onClick={() => ask(asks.cancel(n.id))}>
              Cancel schedule
            </Button>
          )}
          {can.retry && m.failed > 0 && (
            <Button variant="outline" onClick={() => ask(asks.retry(n.id))}>
              Retry failed deliveries
            </Button>
          )}
          <Button variant="outline" onClick={() => ask(asks.duplicate(n.id))}>
            Duplicate
          </Button>
          {can.archive && (
            <Button variant="outline" onClick={() => ask(asks.archive(n.id))}>
              Archive
            </Button>
          )}
          {can.delete && (
            <Button variant="destructive" onClick={() => ask(asks.remove(n.id))}>
              Delete draft
            </Button>
          )}
        </div>
      </Panel>
      <Metrics
        data={{
          'Eligible recipients': m.eligible,
          'Processed in mock batch': m.recipients,
          'Queued deliveries': m.queued,
          'Sent deliveries': m.sent + m.delivered + m.failed,
          Delivered: m.delivered,
          Failed: m.failed,
          Skipped: m.skipped,
          Opened: m.opened,
          Clicked: m.clicked,
        }}
      />
      <Tabs
        label="Notification sections"
        names={names}
        value={tab}
        set={(name) => set({ tab: name })}
      />
      {tab === 'Overview' && (
        <Panel title="Overview">
          <Facts
            data={{
              Description: n.description,
              Tags: n.tags.join(', '),
              Channels: <Channels list={n.channels} />,
              Template: q.data.template ? (
                <Link className="underline" to={root + 'templates/' + q.data.template.id}>
                  {q.data.template.name} · version {q.data.template.version}
                  {q.data.template.current !== q.data.template.version
                    ? ' (now ' + q.data.template.current + ')'
                    : ''}
                </Link>
              ) : (
                'None'
              ),
              'Automated rule': q.data.rule ? (
                <Link className="underline" to={root + 'automated-rules/' + q.data.rule.id}>
                  {q.data.rule.name}
                </Link>
              ) : (
                'None'
              ),
              Announcement: n.announcementId ? (
                <Link className="underline" to={root + 'announcements/' + n.announcementId}>
                  {n.announcementId}
                </Link>
              ) : (
                'None'
              ),
              'Business event': n.eventId && n.source === 'Automated' ? n.eventId : 'None',
              Sent: n.sentAt ? when(n.sentAt) : 'Not sent',
              'Delivery log': (
                <Link className="underline" to={root + 'delivery-logs?notificationId=' + n.id}>
                  Open the delivery logs
                </Link>
              ),
            }}
          />
          <p>Delivery results are simulated. No real message was sent.</p>
        </Panel>
      )}
      {tab === 'Message content' && (
        <Panel title="Message content">
          <p>
            {['Draft', 'Scheduled'].includes(n.status)
              ? 'This content can still be edited.'
              : 'This is the content that was sent. A sent notification cannot be edited. Duplicate it to send a changed message.'}
          </p>
          <Facts
            data={{
              Subject: n.content.subject,
              Title: n.content.title,
              Message: <span style={{ whiteSpace: 'pre-wrap' }}>{n.content.message}</span>,
              'Button label': n.content.ctaLabel,
              'Action link': n.content.ctaUrl,
              'Deep link': n.content.deepLink,
              Image: n.content.image,
            }}
          />
        </Panel>
      )}
      {tab === 'Channel previews' && (
        <Panel title="Channel previews">
          <ChannelPreviews
            channels={n.channels}
            content={n.content}
            platform={settings.platformName}
            sender={settings.senderName}
            footer={settings.emailFooter}
          />
        </Panel>
      )}
      {tab === 'Audience' && (
        <Panel title="Audience configuration">
          <Facts
            data={{
              'Target audience': n.audience.mode,
              Segment: n.audience.segmentId ? (
                <Link className="underline" to={root + 'audience/' + n.audience.segmentId}>
                  {n.audience.segmentId}
                </Link>
              ) : (
                '—'
              ),
              'Chosen recipients': n.audience.ids.length || '—',
              Filters:
                n.audience.conditions
                  .map((c) => c.field + ' ' + c.op + ' ' + c.value)
                  .join(' and ') || '—',
              'Eligible when sent': n.snapshot
                ? n.snapshot.eligible.toLocaleString('en-IN')
                : 'Resolved at dispatch',
              'Mock batch size': settings.batchSize,
            }}
          />
          <p>
            People who appear in several selections are counted once. A dynamic audience is resolved
            when the notification is sent.
          </p>
        </Panel>
      )}
      {tab === 'Recipient snapshot' && (
        <Panel title="Recipient snapshot">
          {!n.snapshot ? (
            <p>The audience is resolved when the notification is sent.</p>
          ) : (
            <>
              <p>
                Taken {when(n.snapshot.takenAt)}. {n.snapshot.eligible.toLocaleString('en-IN')}{' '}
                people matched. {n.snapshot.processed} {n.snapshot.processed === 1 ? 'was' : 'were'}{' '}
                processed{n.snapshot.capped ? ', because the mock batch size caps a dispatch' : ''}.
              </p>
              <Records
                empty="No recipients."
                columns={['Recipient', 'Type']}
                rows={q.data.recipients.map((r) => ({
                  id: r.type + r.id,
                  cells: [r.name, r.type],
                }))}
              />
            </>
          )}
        </Panel>
      )}
      {tab === 'Scheduling' && (
        <Panel title="Scheduling">
          {!sc ? (
            <p>This notification has no schedule.</p>
          ) : (
            <>
              <Facts
                data={{
                  'Next run': formatZoned(sc.at, sc.zone),
                  'In UTC': sc.at,
                  'Time zone': sc.zone,
                  Repeat: sc.recurrence,
                  Until: sc.until ? formatZoned(sc.until, sc.zone) : '—',
                  State: sc.paused ? 'Paused' : n.status,
                  'Local time': isoToZoned(sc.at, sc.zone).replace('T', ' '),
                }}
              />
              <Records
                empty="No run yet."
                columns={['Run', 'Time', 'Result']}
                rows={sc.runs.map((r) => ({ id: r.key, cells: [r.key, when(r.at), r.result] }))}
              />
              <p>
                Schedules run while this application is open, or when someone chooses Process due
                schedules. Nothing is delivered when the browser is closed.
              </p>
            </>
          )}
        </Panel>
      )}
      {tab === 'Delivery results' && (
        <>
          <Panel title="By channel">
            <Records
              empty="Not sent yet."
              columns={['Channel', 'Delivered', 'Failed', 'Skipped']}
              rows={q.data.byChannel.map((c) => ({
                id: c.channel,
                cells: [c.channel, c.delivered, c.failed, c.skipped],
              }))}
            />
          </Panel>
          <Panel title="Deliveries">
            <Records
              empty="No deliveries."
              columns={['Delivery', 'Recipient', 'Channel', 'Status', 'Attempts', 'Reason']}
              rows={q.data.deliveries.slice(0, 50).map((d) => ({
                id: d.id,
                cells: [
                  <Link key="l" className="underline" to={root + 'delivery-logs/' + d.id}>
                    {d.id}
                  </Link>,
                  d.recipientName,
                  d.channel,
                  badge(d.status),
                  d.attempts.length,
                  d.failureReason || '—',
                ],
              }))}
            />
            <Go to={'delivery-logs?notificationId=' + n.id}>All deliveries</Go>
          </Panel>
        </>
      )}
      {tab === 'Engagement' && (
        <Panel title="Engagement (simulated)">
          <Records
            empty="Not sent yet."
            columns={['Channel', 'Opened', 'Clicked']}
            rows={q.data.byChannel.map((c) => ({
              id: c.channel,
              cells: [
                c.channel,
                c.opened === null ? 'Not reported' : c.opened,
                c.clicked === null ? 'Not reported' : c.clicked,
              ],
            }))}
          />
          <Facts
            data={{
              [engagementEvents[0]]: rate(m.read, m.delivered),
              Opened: rate(m.opened, m.delivered),
              Clicked: rate(m.clicked, m.delivered),
            }}
          />
          <p>
            A channel that cannot report an event shows "Not reported" instead of zero. Delivery and
            engagement are separate from the notification status.
          </p>
        </Panel>
      )}
      {tab === 'Activity timeline' && (
        <Panel title="Activity timeline">
          {!q.data.activity.length && <p>No activity.</p>}
          {q.data.activity.map((a) => (
            <article key={a.id} className="border-l-2 pl-4 py-2 break-words">
              <strong>{a.type}</strong>
              <p>
                {a.description}{' '}
                {a.previous && a.next && a.previous !== a.next ? a.previous + ' → ' + a.next : ''}
              </p>
              <small>
                {when(a.at)} · {a.by}
              </small>
            </article>
          ))}
          <p>
            This history is stored in the browser for the demonstration. It is not a tamper-proof
            audit log.
          </p>
        </Panel>
      )}
      {scheduling && (
        <ScheduleDialog
          id={n.id}
          current={
            sc
              ? {
                  at: isoToZoned(sc.at, sc.zone),
                  zone: sc.zone,
                  recurrence: sc.recurrence,
                  until: sc.until ? isoToZoned(sc.until, sc.zone) : '',
                }
              : undefined
          }
          close={() => setScheduling(false)}
        />
      )}
      {dialog}
    </Page>
  );
}
