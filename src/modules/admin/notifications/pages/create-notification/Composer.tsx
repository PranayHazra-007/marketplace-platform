import { zodResolver } from '@hookform/resolvers/zod';
import { useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { prepareImageUpload } from '@/lib/image-upload';
import { UnsavedWarning } from '../../../attributes/components/Common';
import { Page, Panel, Select, Wait } from '../../../customers/shared/UI';
import { Tabs } from '../../../shipping/shared/UI';
import { persistProductImage } from '../../../products/utils/product-media';
import { AudienceFields } from '../../components/AudienceFields';
import { ChannelPicker, VariablePalette } from '../../components/Pickers';
import { ChannelPreviews } from '../../components/Preview';
import { RichEditor, type RichHandle } from '../../components/RichEditor';
import { ScheduleFields, emptySchedule, type ScheduleValue } from '../../components/ScheduleFields';
import { Facts, Go } from '../../components/ui';
import { categories, categoryPurpose, priorities, purposes, root } from '../../constants';
import { useConfig, useDetail, useSend } from '../../hooks/use-notifications';
import { notificationSchema, type NotificationInput } from '../../schemas';
import {
  contentIssues,
  emptyContent,
  manualVariables,
  placeholdersIn,
  safeAction,
} from '../../utils/render';
import { previewAudience } from '../../services/notifications';
import { useQuery } from '@tanstack/react-query';

const steps = ['General', 'Audience', 'Channels', 'Content', 'Preview', 'Delivery'];
const base: NotificationInput = {
  title: '',
  category: 'Platform Announcements',
  purpose: 'Operational',
  description: '',
  priority: 'Normal',
  tags: [],
  audience: {
    mode: 'Specific customers',
    ids: [],
    segmentId: '',
    recipientType: 'Customer',
    conditions: [],
  },
  channels: ['In-App'],
  content: emptyContent,
  templateId: '',
};
export default function Composer() {
  const { notificationId = '' } = useParams();
  const q = useDetail('notification', notificationId);
  const config = useConfig();
  if (!config.data || (notificationId && !q.data))
    return <Wait query={notificationId && !q.data ? q : config} />;
  if (q.data && !q.data.can.edit)
    return (
      <Page title="Edit notification">
        <Panel>
          <p>
            This notification was already sent, so its content cannot change. Duplicate it to send a
            changed message.
          </p>
          <Go to={notificationId}>Back to the notification</Go>
        </Panel>
      </Page>
    );
  const n = q.data?.notification;
  return (
    <Form
      key={notificationId || 'new'}
      id={notificationId}
      initial={
        n
          ? {
              title: n.title,
              category: n.category,
              purpose: n.purpose,
              description: n.description,
              priority: n.priority,
              tags: n.tags,
              audience: n.audience,
              channels: n.channels,
              content: n.content,
              templateId: n.templateId,
            }
          : base
      }
    />
  );
}

function Form({ id, initial }: { id: string; initial: NotificationInput }) {
  const config = useConfig().data!;
  const nav = useNavigate();
  const send = useSend('Notification saved');
  const committed = useRef(false);
  const [token] = useState(() => crypto.randomUUID());
  const [step, go] = useState(0);
  const [mode, setMode] = useState<'draft' | 'now' | 'schedule'>('draft');
  const [schedule, setSchedule] = useState<ScheduleValue>(emptySchedule);
  const [confirmed, confirm] = useState(false);
  const [tags, setTags] = useState(initial.tags.join(', '));
  const [focus, setFocus] = useState<'subject' | 'title' | 'message' | 'html' | 'ctaLabel'>(
    'message',
  );
  const rich = useRef<RichHandle>(null);
  const form = useForm<NotificationInput>({
    resolver: zodResolver(notificationSchema),
    defaultValues: initial,
    mode: 'onChange',
  });
  const v = form.watch();
  const enabled = config.settings.channelEnabled;
  const tpl = config.templates.find((t) => t.id === v.templateId);
  const keys = tpl?.event
    ? [...(config.eventVariables[tpl.event] ?? []), 'platformName', 'supportEmail']
    : manualVariables(v.audience);
  const issues = contentIssues(v.channels, v.content);
  const used = placeholdersIn(
    v.content.subject,
    v.content.title,
    v.content.message,
    v.content.html,
    v.content.ctaLabel,
    v.content.ctaUrl,
  );
  const stray = used.filter((k) => !keys.includes(k));
  const audienceIssue = v.audience.mode.startsWith('Specific')
    ? v.audience.ids.length
      ? ''
      : 'Choose at least one recipient.'
    : v.audience.mode === 'Audience segment'
      ? v.audience.segmentId
        ? ''
        : 'Choose an audience segment.'
      : v.audience.mode === 'Custom filters'
        ? v.audience.conditions.length && v.audience.conditions.every((c) => c.value)
          ? ''
          : 'Add at least one filter with a value.'
        : '';
  const estimate = useQuery({
    queryKey: ['admin', 'notifications', 'estimate', v.audience],
    queryFn: () => previewAudience(v.audience),
    enabled: step === 5 && !audienceIssue,
  });
  const dirty = form.formState.isDirty || tags !== initial.tags.join(', ');
  const set = <K extends keyof NotificationInput>(k: K, val: NotificationInput[K]) =>
    form.setValue(k as never, val as never, { shouldDirty: true, shouldValidate: true });
  const content = (patch: Partial<NotificationInput['content']>) =>
    set('content', { ...v.content, ...patch });
  const problems = [
    ...(form.formState.errors.title
      ? [form.formState.errors.title.message ?? 'Enter a title.']
      : []),
    ...(audienceIssue ? [audienceIssue] : []),
    ...(v.channels.length ? [] : ['Choose at least one channel.']),
    ...issues,
    ...(stray.length
      ? [
          'These placeholders have no value here: ' +
            stray.map((k) => '{{' + k + '}}').join(', ') +
            '.',
        ]
      : []),
  ];
  const ok = [
    !form.formState.errors.title && v.title.trim().length >= 3,
    !audienceIssue,
    v.channels.length > 0,
    !issues.length && !stray.length,
    true,
    true,
  ];
  const insert = (key: string) => {
    const token = '{{' + key + '}}';
    if (focus === 'html') return rich.current?.insert(token);
    content({ [focus]: v.content[focus] + token } as Partial<NotificationInput['content']>);
  };
  function pickTemplate(templateId: string) {
    const t = config.templates.find((x) => x.id === templateId);
    set('templateId', templateId);
    if (!t) return;
    set('category', t.category as NotificationInput['category']);
    set('purpose', t.purpose as NotificationInput['purpose']);
    set(
      'channels',
      t.channels.filter((c) => enabled[c]),
    );
    set('content', {
      ...v.content,
      subject: t.subject,
      title: t.title,
      message: t.body,
      html: t.html,
    });
  }
  async function upload(file?: File) {
    if (!file) return;
    try {
      content({ image: await persistProductImage(await prepareImageUpload(file, 900)) });
      toast.success('Image attached');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'The image could not be read.');
    }
  }
  function submit() {
    const parsed = notificationSchema.safeParse({
      ...v,
      tags: tags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
    });
    if (!parsed.success) return toast.error(parsed.error.issues[0].message);
    send.mutate(
      {
        action: 'save',
        token,
        id,
        data: parsed.data,
        delivery: { mode, schedule: mode === 'schedule' ? schedule : undefined },
        confirmed,
      },
      {
        onSuccess: (r) => {
          committed.current = true;
          nav(root + r.id);
        },
      },
    );
  }
  const has = (c: string) => v.channels.includes(c as never);
  const last = steps.length - 1;
  const canSend = mode === 'draft' || (confirmed && (mode === 'now' || !!schedule.at));
  return (
    <Page
      title={id ? 'Edit ' + id : 'Create notification'}
      description="Compose, preview and send. Sending is simulated. No real message is delivered."
      actions={<Go to={id || 'all'}>Cancel</Go>}
    >
      <UnsavedWarning dirty={dirty} pending={send.isPending} committed={committed} />
      <Tabs
        label="Steps"
        names={steps.map((s, i) => i + 1 + '. ' + s)}
        value={steps[step] && step + 1 + '. ' + steps[step]}
        set={(n) => {
          const i = Number(n.split('.')[0]) - 1;
          if (i <= step || ok.slice(0, i).every(Boolean)) go(i);
        }}
      />
      {step === 0 && (
        <Panel title="General information">
          <div className="cu-fields">
            <label>
              Notification title
              <input {...form.register('title')} aria-invalid={!!form.formState.errors.title} />
              {form.formState.errors.title && (
                <small role="alert">{form.formState.errors.title.message}</small>
              )}
            </label>
            <Select
              title="Category"
              empty=""
              value={v.category}
              options={categories}
              set={(c) => {
                set('category', c as NotificationInput['category']);
                set('purpose', categoryPurpose[c as keyof typeof categoryPurpose]);
              }}
            />
            <Select
              title="Notification purpose"
              empty=""
              value={v.purpose}
              options={purposes}
              set={(p) => set('purpose', p as NotificationInput['purpose'])}
            />
            <Select
              title="Priority"
              empty=""
              value={v.priority}
              options={priorities}
              set={(p) => set('priority', p as NotificationInput['priority'])}
            />
            <label>
              Internal description
              <input {...form.register('description')} />
            </label>
            <label>
              Tags (comma separated)
              <input value={tags} onChange={(e) => setTags(e.target.value)} />
            </label>
          </div>
          {v.purpose === 'Promotional' && (
            <p role="status">
              Promotional messages go only to people who opted in. They never bypass an opt-out.
            </p>
          )}
        </Panel>
      )}
      {step === 1 && (
        <Panel title="Target audience">
          <AudienceFields value={v.audience} onChange={(a) => set('audience', a)} />
          {audienceIssue && <p role="alert">{audienceIssue}</p>}
        </Panel>
      )}
      {step === 2 && (
        <Panel title="Channels">
          <ChannelPicker
            value={v.channels}
            enabled={enabled}
            onChange={(c) => set('channels', c)}
          />
          <p>
            A channel that is off in the settings cannot be chosen. Recipients without a valid
            address, phone number or device are skipped on that channel and shown in the delivery
            logs.
          </p>
        </Panel>
      )}
      {step === 3 && (
        <Panel title="Content">
          <Select
            title="Start from a template"
            value={v.templateId}
            options={config.templates
              .filter((t) => t.status === 'Active')
              .map((t) => ({ id: t.id, name: t.name + ' · v' + t.version }))}
            set={pickTemplate}
            empty="No template"
          />
          <div className="cu-fields">
            {has('Email') && (
              <label>
                Email subject
                <input
                  value={v.content.subject}
                  maxLength={150}
                  onFocus={() => setFocus('subject')}
                  onChange={(e) => content({ subject: e.target.value })}
                />
              </label>
            )}
            {(has('In-App') || has('Push') || has('Email')) && (
              <label>
                {has('Email') && !has('In-App') && !has('Push')
                  ? 'Email heading'
                  : 'Notification title'}
                <input
                  value={v.content.title}
                  maxLength={100}
                  onFocus={() => setFocus('title')}
                  onChange={(e) => content({ title: e.target.value })}
                />
              </label>
            )}
          </div>
          <label>
            Message
            <textarea
              rows={4}
              style={{ width: '100%' }}
              maxLength={2000}
              value={v.content.message}
              onFocus={() => setFocus('message')}
              onChange={(e) => content({ message: e.target.value })}
            />
          </label>
          {has('SMS') && (
            <small>SMS and WhatsApp use the message text only. Rich text is for email.</small>
          )}
          {has('Email') && (
            <RichEditor
              ref={rich}
              value={v.content.html}
              onFocus={() => setFocus('html')}
              onChange={(html) => content({ html })}
              label="Rich-text email content"
            />
          )}
          {(has('Email') || has('Push') || has('WhatsApp')) && (
            <div className="cu-fields">
              <label>
                Image link or path
                <input
                  value={
                    v.content.image.startsWith('product-media:')
                      ? 'Uploaded image'
                      : v.content.image
                  }
                  readOnly={v.content.image.startsWith('product-media:')}
                  onChange={(e) => content({ image: e.target.value })}
                  placeholder="https://… or /path/image.png"
                />
              </label>
              <label>
                Or upload an image (PNG, JPG, WebP)
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => {
                    void upload(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
              </label>
              {v.content.image && (
                <Button type="button" variant="outline" onClick={() => content({ image: '' })}>
                  Remove image
                </Button>
              )}
            </div>
          )}
          {(has('In-App') || has('Email') || has('Push') || has('WhatsApp')) && (
            <div className="cu-fields">
              <label>
                Action button label
                <input
                  value={v.content.ctaLabel}
                  maxLength={40}
                  onFocus={() => setFocus('ctaLabel')}
                  onChange={(e) => content({ ctaLabel: e.target.value })}
                />
              </label>
              <label>
                Action URL
                <input
                  value={v.content.ctaUrl}
                  aria-invalid={!safeAction(v.content.ctaUrl)}
                  onChange={(e) => content({ ctaUrl: e.target.value })}
                  placeholder="/admin/orders or https://…"
                />
              </label>
              {has('Push') && (
                <label>
                  Deep link
                  <input
                    value={v.content.deepLink}
                    onChange={(e) => content({ deepLink: e.target.value })}
                    placeholder="app://orders/ORD-1"
                  />
                </label>
              )}
            </div>
          )}
          <VariablePalette keys={keys} onInsert={insert} />
          {problems.length > 0 && (
            <ul role="alert">
              {problems.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          )}
        </Panel>
      )}
      {step === 4 && (
        <Panel title="Preview">
          <ChannelPreviews
            channels={v.channels}
            content={v.content}
            platform={config.settings.platformName}
            sender={config.settings.senderName}
            footer={config.settings.emailFooter}
            keys={keys}
          />
        </Panel>
      )}
      {step === 5 && (
        <Panel title="Delivery options">
          <fieldset className="grid gap-2" style={{ border: 0, padding: 0 }}>
            <legend>When to send</legend>
            {(
              [
                ['draft', 'Save as draft'],
                ['now', 'Send now'],
                ['schedule', 'Schedule for later'],
              ] as const
            ).map(([m, label]) => (
              <label key={m} className="cu-check">
                <input
                  type="radio"
                  name="mode"
                  checked={mode === m}
                  onChange={() => {
                    setMode(m);
                    confirm(false);
                  }}
                />
                {label}
              </label>
            ))}
          </fieldset>
          {mode === 'schedule' && <ScheduleFields value={schedule} onChange={setSchedule} />}
          <Facts
            data={{
              Title: v.title,
              Category: v.category,
              Purpose: v.purpose,
              Channels: v.channels.join(', '),
              Audience: v.audience.mode,
              'Eligible recipients': estimate.data
                ? estimate.data.eligible.toLocaleString('en-IN') +
                  ' (' +
                  estimate.data.processed +
                  ' in the mock batch)'
                : audienceIssue || 'Counting…',
            }}
          />
          {problems.length > 0 && mode !== 'draft' && (
            <ul role="alert">
              {problems.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          )}
          {mode !== 'draft' && (
            <label className="cu-check">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(e) => confirm(e.target.checked)}
              />
              I understand that this is a simulated dispatch. No real message is sent, and
              recipients who opted out are skipped.
            </label>
          )}
          {send.error && <p role="alert">{send.error.message}</p>}
          <Button
            type="button"
            disabled={
              send.isPending ||
              !canSend ||
              (!ok.slice(0, 4).every(Boolean) && mode !== 'draft') ||
              !v.title.trim()
            }
            onClick={submit}
          >
            {send.isPending
              ? 'Saving…'
              : mode === 'draft'
                ? 'Save draft'
                : mode === 'now'
                  ? 'Send now (simulated)'
                  : 'Save schedule'}
          </Button>
        </Panel>
      )}
      <div className="cu-line">
        <Button type="button" variant="outline" disabled={step === 0} onClick={() => go(step - 1)}>
          Back
        </Button>
        {step < last && (
          <Button type="button" disabled={!ok[step]} onClick={() => go(step + 1)}>
            Next
          </Button>
        )}
      </div>
    </Page>
  );
}
