import { Link, useParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Page, Panel, Wait } from '../../../customers/shared/UI';
import { badge, when } from '../../../payments/shared/format';
import { Facts, Go } from '../../components/ui';
import { asks, useAsk } from '../../components/use-actions';
import { root } from '../../constants';
import { useDetail } from '../../hooks/use-notifications';
import { formatZoned } from '../../utils/time';

export default function AnnouncementDetails() {
  const { announcementId = '' } = useParams();
  const q = useDetail('announcement', announcementId);
  const { ask, dialog } = useAsk();
  if (!q.data) return <Wait query={q} />;
  const { announcement: a, notification, segment } = q.data;
  const op =
    (
      name: 'publish' | 'schedule' | 'unpublish' | 'duplicate' | 'archive',
      label: string,
      text: string,
    ) =>
    () =>
      ask(
        asks.confirmed(
          label + ' ' + a.id,
          text,
          { action: 'announcementOp', id: a.id, op: name, by: '' },
          name === 'archive',
        ),
      );
  const editable = a.status === 'Draft' || a.status === 'Scheduled';
  return (
    <Page
      title={a.id}
      description={a.title}
      actions={
        <>
          <Go to="announcements">All announcements</Go>
          {editable && <Go to={'announcements/' + a.id + '/edit'}>Edit</Go>}
        </>
      }
    >
      <Panel title="Preview">
        <div
          style={{
            border: '1px solid var(--border)',
            borderRadius: 10,
            padding: 14,
            maxWidth: 640,
          }}
          role="note"
          aria-label={a.type}
        >
          <div className="cu-line">
            {badge(a.priority)}
            <strong>{a.title}</strong>
            {a.pinned && <small>Pinned</small>}
          </div>
          <p style={{ whiteSpace: 'pre-wrap' }}>{a.content}</p>
          {a.ctaLabel && (
            <p>
              <span className="underline">{a.ctaLabel}</span>
            </p>
          )}
          <small>
            {a.dismissible ? 'Can be dismissed' : 'Cannot be dismissed'}
            {a.acknowledgement ? ' · Needs acknowledgement' : ''} · shows in: {a.location}
          </small>
        </div>
      </Panel>
      <Panel title="Details">
        <div className="cu-line">
          {badge(a.status)}
          {editable && (
            <Button
              onClick={op(
                'publish',
                'Publish',
                'It shows from its start date and creates one in-app notification.',
              )}
            >
              Publish
            </Button>
          )}
          {a.status === 'Draft' && (
            <Button
              variant="outline"
              onClick={op(
                'schedule',
                'Schedule',
                'It publishes at its start date while this application is open.',
              )}
            >
              Schedule
            </Button>
          )}
          {(a.status === 'Published' || a.status === 'Scheduled') && (
            <Button
              variant="outline"
              onClick={op('unpublish', 'Unpublish', 'It goes back to a draft.')}
            >
              Unpublish
            </Button>
          )}
          <Button variant="outline" onClick={op('duplicate', 'Duplicate', 'A new draft is made.')}>
            Duplicate
          </Button>
          {a.status !== 'Archived' && (
            <Button variant="outline" onClick={op('archive', 'Archive', 'It is no longer shown.')}>
              Archive
            </Button>
          )}
        </div>
        <Facts
          data={{
            Type: a.type,
            Audience: a.audience + (segment ? ' · ' + segment : ''),
            Priority: a.priority,
            'Display location': a.location,
            Starts: formatZoned(a.startAt),
            Ends: formatZoned(a.endAt),
            Dismissible: a.dismissible ? 'Yes' : 'No',
            Pinned: a.pinned ? 'Yes' : 'No',
            Acknowledgement: a.acknowledgement
              ? 'Required · ' + a.acknowledgedBy.length + ' acknowledged'
              : 'Not required',
            'In-app notification': notification ? (
              <Link className="underline" to={root + notification.id}>
                {notification.id}
              </Link>
            ) : (
              'None yet'
            ),
            Created: when(a.createdAt) + ' by ' + a.createdBy,
          }}
        />
      </Panel>
      <Panel title="Activity">
        {!q.data.activity.length && <p>No activity.</p>}
        {q.data.activity.map((x) => (
          <article key={x.id} className="border-l-2 pl-4 py-2">
            <strong>{x.type}</strong> <small>{when(x.at)}</small>
          </article>
        ))}
      </Panel>
      {dialog}
    </Page>
  );
}
