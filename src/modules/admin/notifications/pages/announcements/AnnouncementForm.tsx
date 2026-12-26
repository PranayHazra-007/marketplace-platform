import { zodResolver } from '@hookform/resolvers/zod';
import { useRef } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate, useParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { UnsavedWarning } from '../../../attributes/components/Common';
import { Page, Panel, Select, Wait } from '../../../customers/shared/UI';
import { Go } from '../../components/ui';
import {
  announcementAudiences,
  announcementTypes,
  displayLocations,
  priorities,
  root,
} from '../../constants';
import { useConfig, useDetail, useSend } from '../../hooks/use-notifications';
import { announcementSchema, type AnnouncementInput } from '../../schemas';
import { isoToZoned, zonedToIso } from '../../utils/time';

type FormValues = AnnouncementInput;
const zone = 'Asia/Kolkata';
export default function AnnouncementForm() {
  const { announcementId = '' } = useParams();
  const q = useDetail('announcement', announcementId);
  const config = useConfig();
  if (!config.data || (announcementId && !q.data))
    return <Wait query={announcementId && !q.data ? q : config} />;
  const a = q.data?.announcement;
  if (a && !['Draft', 'Scheduled'].includes(a.status))
    return (
      <Page title="Edit announcement">
        <Panel>
          <p>Unpublish the announcement before editing it.</p>
          <Go to={'announcements/' + a.id}>Back</Go>
        </Panel>
      </Page>
    );
  const s = config.data.settings;
  const start = new Date(Date.now() + 3600_000).toISOString();
  const initial: FormValues = a
    ? {
        title: a.title,
        description: a.description,
        content: a.content,
        type: a.type,
        priority: a.priority,
        audience: a.audience,
        segmentId: a.segmentId,
        location: a.location,
        startAt: isoToZoned(a.startAt, zone),
        endAt: isoToZoned(a.endAt, zone),
        dismissible: a.dismissible,
        pinned: a.pinned,
        acknowledgement: a.acknowledgement,
        ctaLabel: a.ctaLabel,
        ctaUrl: a.ctaUrl,
      }
    : {
        title: '',
        description: '',
        content: '',
        type: 'General announcement',
        priority: s.announcementPriority,
        audience: 'All users',
        segmentId: '',
        location: 'Notification center',
        startAt: isoToZoned(start, zone),
        endAt: isoToZoned(
          new Date(Date.parse(start) + s.announcementDays * 86_400_000).toISOString(),
          zone,
        ),
        dismissible: s.announcementDismissible,
        pinned: false,
        acknowledgement: false,
        ctaLabel: '',
        ctaUrl: '',
      };
  return <Form key={announcementId || 'new'} id={announcementId} initial={initial} />;
}
function Form({ id, initial }: { id: string; initial: FormValues }) {
  const config = useConfig().data!;
  const nav = useNavigate();
  const send = useSend('Announcement saved');
  const committed = useRef(false);
  const form = useForm<FormValues>({
    resolver: zodResolver(announcementSchema),
    defaultValues: initial,
    mode: 'onChange',
  });
  const v = form.watch();
  const err = form.formState.errors;
  const set = (k: keyof FormValues, val: unknown) =>
    form.setValue(k, val as never, { shouldDirty: true, shouldValidate: true });
  const field = (k: keyof FormValues, label: string, type = 'text') => (
    <label>
      {label}
      <input type={type} {...form.register(k as never)} aria-invalid={!!err[k]} />
      {err[k] && <small role="alert">{String(err[k]?.message)}</small>}
    </label>
  );
  return (
    <Page
      title={id ? 'Edit ' + id : 'Create announcement'}
      description={
        'Times are in ' +
        zone +
        '. The announcement shows in the chosen place while it is published.'
      }
      actions={<Go to={id ? 'announcements/' + id : 'announcements'}>Cancel</Go>}
    >
      <UnsavedWarning
        dirty={form.formState.isDirty}
        pending={send.isPending}
        committed={committed}
      />
      <form
        className="grid gap-4"
        onSubmit={form.handleSubmit((values) =>
          send.mutate(
            {
              action: 'announcement',
              id,
              data: {
                ...values,
                startAt: zonedToIso(values.startAt, zone),
                endAt: zonedToIso(values.endAt, zone),
              },
            },
            {
              onSuccess: (r) => {
                committed.current = true;
                nav(root + 'announcements/' + r.id);
              },
            },
          ),
        )}
      >
        <Panel title="Announcement">
          <div className="cu-fields">
            {field('title', 'Title')}
            {field('description', 'Short description')}
            <Select
              title="Announcement type"
              empty=""
              value={v.type}
              options={announcementTypes}
              set={(x) => set('type', x)}
            />
            <Select
              title="Priority"
              empty=""
              value={v.priority}
              options={priorities}
              set={(x) => set('priority', x)}
            />
            <Select
              title="Target audience"
              empty=""
              value={v.audience}
              options={announcementAudiences}
              set={(x) => set('audience', x)}
            />
            {v.audience === 'Audience segment' && (
              <Select
                title="Audience segment"
                empty="Choose a segment"
                value={v.segmentId}
                options={config.segments
                  .filter((g) => g.status === 'Active')
                  .map((g) => ({ id: g.id, name: g.name }))}
                set={(x) => set('segmentId', x)}
              />
            )}
            <Select
              title="Display location"
              empty=""
              value={v.location}
              options={displayLocations}
              set={(x) => set('location', x)}
            />
            {field('startAt', 'Starts', 'datetime-local')}
            {field('endAt', 'Ends', 'datetime-local')}
            {field('ctaLabel', 'Button label')}
            {field('ctaUrl', 'Button link')}
          </div>
          <label>
            Content
            <textarea
              rows={6}
              style={{ width: '100%' }}
              {...form.register('content')}
              aria-invalid={!!err.content}
            />
            {err.content && <small role="alert">{err.content.message}</small>}
          </label>
          <div className="cu-line">
            <label className="cu-check">
              <input type="checkbox" {...form.register('dismissible')} /> Can be dismissed
            </label>
            <label className="cu-check">
              <input type="checkbox" {...form.register('pinned')} /> Pinned
            </label>
            <label className="cu-check">
              <input type="checkbox" {...form.register('acknowledgement')} /> Needs an
              acknowledgement
            </label>
          </div>
        </Panel>
        {send.error && <p role="alert">{send.error.message}</p>}
        <div className="cu-line">
          <Button type="submit" disabled={send.isPending}>
            {send.isPending ? 'Saving…' : 'Save announcement'}
          </Button>
        </div>
      </form>
    </Page>
  );
}
