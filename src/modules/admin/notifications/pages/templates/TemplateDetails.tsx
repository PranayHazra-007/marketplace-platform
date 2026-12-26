import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Page, Panel, Wait } from '../../../customers/shared/UI';
import { badge, when } from '../../../payments/shared/format';
import { Records } from '../../../payments/shared/UI';
import { Tabs } from '../../../shipping/shared/UI';
import { ChannelPreviews } from '../../components/Preview';
import { Channels, Facts, Go } from '../../components/ui';
import { asks, useAsk } from '../../components/use-actions';
import { root } from '../../constants';
import { useConfig, useDetail } from '../../hooks/use-notifications';
import { emptyContent } from '../../utils/render';

const names = ['Overview', 'Preview', 'Version history', 'Usage', 'Activity'];
export default function TemplateDetails() {
  const { templateId = '' } = useParams();
  const [params, set] = useSearchParams();
  const q = useDetail('template', templateId);
  const config = useConfig();
  const { ask, dialog } = useAsk();
  if (!q.data || !config.data) return <Wait query={q} />;
  const { template: t } = q.data;
  const tab = names.find((n) => n === params.get('tab')) ?? names[0];
  const op =
    (
      name: 'activate' | 'deactivate' | 'archive' | 'duplicate' | 'restore',
      title: string,
      text: string,
      version?: number,
    ) =>
    () =>
      ask(
        asks.confirmed(
          title + ' ' + t.id,
          text,
          { action: 'templateOp', id: t.id, op: name, version },
          name === 'archive',
        ),
      );
  return (
    <Page
      title={t.id}
      description={t.name}
      actions={
        <>
          <Go to="templates">All templates</Go>
          {t.status !== 'Archived' && <Go to={'templates/' + t.id + '/edit'}>Edit</Go>}
        </>
      }
    >
      <Panel title={t.name}>
        <div className="cu-line">
          {badge(t.status)}
          <span>Version {t.version}</span>
          <span>{t.purpose}</span>
          <span>{t.language}</span>
          {t.status === 'Inactive' && (
            <Button onClick={op('activate', 'Activate', 'Rules and the composer can use it.')}>
              Activate
            </Button>
          )}
          {t.status === 'Active' && (
            <Button
              variant="outline"
              onClick={op(
                'deactivate',
                'Deactivate',
                'It cannot be chosen until it is activated again.',
              )}
            >
              Deactivate
            </Button>
          )}
          <Button
            variant="outline"
            onClick={op('duplicate', 'Duplicate', 'A copy is made as an inactive template.')}
          >
            Duplicate
          </Button>
          {t.status !== 'Archived' && (
            <Button
              variant="outline"
              onClick={op('archive', 'Archive', 'An archived template cannot be used.')}
            >
              Archive
            </Button>
          )}
        </div>
      </Panel>
      <Tabs label="Template sections" names={names} value={tab} set={(n) => set({ tab: n })} />
      {tab === 'Overview' && (
        <Panel title="Overview">
          <Facts
            data={{
              Key: t.key,
              Description: t.description,
              Group: t.templateCategory,
              Category: t.category,
              Event: t.event || 'Any',
              Channels: <Channels list={t.channels} />,
              Subject: t.subject,
              Title: t.title,
              Message: <span style={{ whiteSpace: 'pre-wrap' }}>{t.body}</span>,
              'Created by': t.createdBy,
              Updated: when(t.updatedAt),
            }}
          />
          <p>
            Variables for this template:{' '}
            {q.data.variables.map((v) => '{{' + v.key + '}}').join(', ')}
          </p>
        </Panel>
      )}
      {tab === 'Preview' && (
        <Panel title="Preview with sample data">
          <ChannelPreviews
            channels={t.channels}
            content={{
              ...emptyContent,
              subject: t.subject,
              title: t.title,
              message: t.body,
              html: t.html,
            }}
            platform={config.data.settings.platformName}
            sender={config.data.settings.senderName}
            footer={config.data.settings.emailFooter}
            keys={q.data.variables.map((v) => v.key)}
          />
        </Panel>
      )}
      {tab === 'Version history' && (
        <Panel title="Version history">
          <Records
            columns={['Version', 'Saved', 'By', 'Note', 'Subject', 'Message', 'Restore']}
            rows={t.versions.map((v) => ({
              id: String(v.version),
              cells: [
                'v' + v.version + (v.version === t.version ? ' (current)' : ''),
                when(v.at),
                v.by,
                v.note,
                v.subject,
                v.body,
                v.version !== t.version && t.status !== 'Archived' ? (
                  <Button
                    key="b"
                    size="sm"
                    variant="outline"
                    onClick={op(
                      'restore',
                      'Restore version ' + v.version + ' of',
                      'The text of version ' +
                        v.version +
                        ' becomes a new version. Earlier notifications keep what they sent.',
                      v.version,
                    )}
                  >
                    Restore
                  </Button>
                ) : (
                  '—'
                ),
              ],
            }))}
          />
        </Panel>
      )}
      {tab === 'Usage' && (
        <>
          <Panel title="Automated rules">
            <Records
              empty="No rule uses this template."
              columns={['Rule', 'Name', 'Status']}
              rows={q.data.usedBy.map((r) => ({
                id: r.id,
                cells: [
                  <Link key="l" className="underline" to={root + 'automated-rules/' + r.id}>
                    {r.id}
                  </Link>,
                  r.name,
                  badge(r.status),
                ],
              }))}
            />
          </Panel>
          <Panel title="Notifications sent with it">
            <Records
              empty="None yet."
              columns={['Notification', 'Title', 'Version used', 'Status']}
              rows={q.data.sent.map((n) => ({
                id: n.id,
                cells: [
                  <Link key="l" className="underline" to={root + n.id}>
                    {n.id}
                  </Link>,
                  n.title,
                  'v' + n.version,
                  badge(n.status),
                ],
              }))}
            />
            <p>Each notification keeps the version it was sent with.</p>
          </Panel>
        </>
      )}
      {tab === 'Activity' && (
        <Panel title="Activity">
          {!q.data.activity.length && <p>No activity.</p>}
          {q.data.activity.map((x) => (
            <article key={x.id} className="border-l-2 pl-4 py-2">
              <strong>{x.type}</strong> <p>{x.description}</p>
              <small>
                {when(x.at)} · {x.by}
              </small>
            </article>
          ))}
        </Panel>
      )}
      {dialog}
    </Page>
  );
}
