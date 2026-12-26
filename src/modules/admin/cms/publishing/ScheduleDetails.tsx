import { Link, useParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Facts, Page, Panel, Wait } from '../../customers/shared/UI';
import { badge, when } from '../../payments/shared/format';
import { Records } from '../../payments/shared/UI';
import { asks } from '../shared/asks';
import { Go } from '../shared/components/Go';
import { useCmsAsk } from '../shared/hooks/use-ask';
import { useScheduleDetail } from '../shared/services/cms-service';
import { kindNames, kindPaths, root } from '../shared/types/domain';

export default function ScheduleDetails() {
  const { id = '' } = useParams();
  const q = useScheduleDetail(id);
  const { ask, schedule, dialog } = useCmsAsk();
  if (!q.data) return <Wait query={q} />;
  const { schedule: s, conflict, history, activity } = q.data;
  const pending = s.status === 'Pending';
  return (
    <Page
      title={'Schedule ' + s.id}
      description={kindNames[s.kind] + ' · ' + s.title}
      actions={<Go to="publishing">Publishing queue</Go>}
    >
      <div className="cu-line">
        {badge(s.status)}
        {conflict && (
          <strong role="status" style={{ color: 'var(--destructive)' }}>
            Conflicts with another scheduled release
          </strong>
        )}
      </div>
      <Panel title="Release">
        <Facts
          data={{
            Content: s.title,
            Type: kindNames[s.kind],
            'Version released': 'v' + s.version,
            'Publish at': when(s.publishAt),
            'Unpublish at': s.unpublishAt ? when(s.unpublishAt) : '—',
            'Time zone': s.timeZone,
            Status: s.status,
            Error: s.error || '—',
            'Created by': s.createdBy + ' · ' + when(s.createdAt),
            Executed: s.executedAt ? when(s.executedAt) : '—',
          }}
        />
        <div className="cu-line">
          {pending && (
            <Button
              variant="outline"
              onClick={() => schedule({ id: s.entryId, title: s.title, schedule: s })}
            >
              Edit schedule
            </Button>
          )}
          {pending && (
            <Button variant="outline" onClick={() => ask(asks.simulate(s.publishAt, s.id))}>
              Simulate this release
            </Button>
          )}
          {pending && (
            <Button variant="outline" onClick={() => ask(asks.scheduleCancel(s.id))}>
              Cancel schedule
            </Button>
          )}
          <Button variant="outline" asChild>
            <Link
              to={
                root +
                kindPaths[s.kind] +
                (s.kind === 'homepage' || s.kind === 'footer'
                  ? ''
                  : '/' + s.entryId + '?tab=Preview')
              }
            >
              Preview scheduled content
            </Link>
          </Button>
        </div>
        <p>
          Nothing runs in the background. Production scheduling needs a backend or a hosted
          scheduler.
        </p>
      </Panel>
      <Panel title="Publishing history of this content">
        <Records
          columns={['Schedule', 'Version', 'Publish at', 'Status', 'Error']}
          empty="No other schedule."
          rows={history.map((h) => ({
            id: h.id,
            cells: [
              <Link key="l" className="underline" to={root + 'publishing/' + h.id}>
                {h.id}
              </Link>,
              'v' + h.version,
              when(h.publishAt),
              badge(h.status),
              h.error || '—',
            ],
          }))}
        />
      </Panel>
      <Panel title="Activity">
        <Records
          columns={['Event', 'Details', 'Date']}
          empty="No activity."
          rows={activity.map((a) => ({
            id: a.id,
            cells: [a.type, a.description || '—', when(a.date)],
          }))}
        />
      </Panel>
      {dialog}
    </Page>
  );
}
