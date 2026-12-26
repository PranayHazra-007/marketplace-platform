import { zodResolver } from '@hookform/resolvers/zod';
import { useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate, useParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { UnsavedWarning } from '../../../attributes/components/Common';
import { Page, Panel, Select, Wait } from '../../../customers/shared/UI';
import { ChannelPicker, VariablePalette } from '../../components/Pickers';
import { ChannelPreviews } from '../../components/Preview';
import { RichEditor, type RichHandle } from '../../components/RichEditor';
import { Go } from '../../components/ui';
import {
  categories,
  categoryPurpose,
  languages,
  purposes,
  root,
  templateCategories,
} from '../../constants';
import { useConfig, useDetail, useSend } from '../../hooks/use-notifications';
import { templateSchema, type TemplateInput } from '../../schemas';
import { checkPlaceholders, emptyContent } from '../../utils/render';

export default function TemplateForm() {
  const { templateId = '' } = useParams();
  const q = useDetail('template', templateId);
  const config = useConfig();
  if (!config.data || (templateId && !q.data))
    return <Wait query={templateId && !q.data ? q : config} />;
  const t = q.data?.template;
  if (t?.status === 'Archived')
    return (
      <Page title="Edit template">
        <Panel>
          <p>Restore an archived template before editing it.</p>
          <Go to={'templates/' + t.id}>Back</Go>
        </Panel>
      </Page>
    );
  const initial: TemplateInput = t
    ? {
        key: t.key,
        name: t.name,
        description: t.description,
        templateCategory: t.templateCategory,
        category: t.category,
        purpose: t.purpose,
        channels: t.channels,
        language: t.language,
        event: t.event,
        subject: t.subject,
        title: t.title,
        body: t.body,
        html: t.html,
      }
    : {
        key: '',
        name: '',
        description: '',
        templateCategory: templateCategories[0],
        category: 'Order Updates',
        purpose: 'Transactional',
        channels: ['In-App', 'Email'],
        language: 'English',
        event: '',
        subject: '',
        title: '',
        body: '',
        html: '',
      };
  return <Form key={templateId || 'new'} id={templateId} initial={initial} />;
}
function Form({ id, initial }: { id: string; initial: TemplateInput }) {
  const config = useConfig().data!;
  const nav = useNavigate();
  const send = useSend('Template saved');
  const committed = useRef(false);
  const rich = useRef<RichHandle>(null);
  const [note, setNote] = useState('');
  const [focus, setFocus] = useState<'subject' | 'title' | 'body' | 'html'>('body');
  const form = useForm<TemplateInput>({
    resolver: zodResolver(templateSchema),
    defaultValues: initial,
    mode: 'onChange',
  });
  const v = form.watch();
  const err = form.formState.errors;
  const set = (k: keyof TemplateInput, val: unknown) =>
    form.setValue(k, val as never, { shouldDirty: true, shouldValidate: true });
  const keys = v.event
    ? [...(config.eventVariables[v.event] ?? []), 'platformName', 'supportEmail']
    : config.variables.map((x) => x.key);
  const check = checkPlaceholders([v.subject, v.title, v.body, v.html], keys);
  const insert = (key: string) => {
    const token = '{{' + key + '}}';
    if (focus === 'html') return rich.current?.insert(token);
    set(focus, v[focus] + token);
  };
  const text = (k: 'key' | 'name' | 'description' | 'subject' | 'title', label: string) => (
    <label>
      {label}
      <input
        {...form.register(k)}
        aria-invalid={!!err[k]}
        onFocus={() => (k === 'subject' || k === 'title') && setFocus(k)}
      />
      {err[k] && <small role="alert">{err[k]?.message}</small>}
    </label>
  );
  return (
    <Page
      title={id ? 'Edit ' + id : 'Create template'}
      description="A change to the message saves a new version. Earlier versions stay."
      actions={<Go to={id ? 'templates/' + id : 'templates'}>Cancel</Go>}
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
            { action: 'template', id, data: values, note },
            {
              onSuccess: (r) => {
                committed.current = true;
                nav(root + 'templates/' + r.id);
              },
            },
          ),
        )}
      >
        <Panel title="Template">
          <div className="cu-fields">
            {text('name', 'Template name')}
            {text('key', 'Template key')}
            {text('description', 'Description')}
            <Select
              title="Template group"
              empty=""
              value={v.templateCategory}
              options={templateCategories}
              set={(x) => set('templateCategory', x)}
            />
            <Select
              title="Notification category"
              empty=""
              value={v.category}
              options={categories}
              set={(c) => {
                set('category', c);
                set('purpose', categoryPurpose[c as keyof typeof categoryPurpose]);
              }}
            />
            <Select
              title="Notification purpose"
              empty=""
              value={v.purpose}
              options={purposes}
              set={(x) => set('purpose', x)}
            />
            <Select
              title="Language"
              empty=""
              value={v.language}
              options={languages}
              set={(x) => set('language', x)}
            />
            <Select
              title="Event it belongs to"
              empty="Any (general use)"
              value={v.event}
              options={config.eventTypes}
              set={(x) => set('event', x)}
            />
          </div>
          <ChannelPicker
            value={v.channels}
            enabled={config.settings.channelEnabled}
            onChange={(c) => set('channels', c)}
          />
          {err.channels && <small role="alert">{err.channels.message}</small>}
        </Panel>
        <Panel title="Message">
          <div className="cu-fields">
            {text('subject', 'Email subject')}
            {text('title', 'Title')}
          </div>
          <label>
            Message body
            <textarea
              rows={4}
              style={{ width: '100%' }}
              {...form.register('body')}
              onFocus={() => setFocus('body')}
            />
          </label>
          <RichEditor
            ref={rich}
            value={v.html}
            onFocus={() => setFocus('html')}
            onChange={(html) => set('html', html)}
            label="Rich-text email content"
          />
          <VariablePalette keys={keys} onInsert={insert} />
          {check.unknown.length > 0 && (
            <p role="alert">
              Unknown placeholders: {check.unknown.map((k) => '{{' + k + '}}').join(', ')}
            </p>
          )}
          {check.outsideEvent.length > 0 && (
            <p role="alert">
              These placeholders do not belong to "{v.event}":{' '}
              {check.outsideEvent.map((k) => '{{' + k + '}}').join(', ')}
            </p>
          )}
          {check.forbidden && (
            <p role="alert">A template must never carry a password, token or other secret.</p>
          )}
          {id && (
            <label>
              Version note
              <input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="What changed"
                maxLength={200}
              />
            </label>
          )}
        </Panel>
        <Panel title="Live preview">
          <ChannelPreviews
            channels={v.channels}
            content={{
              ...emptyContent,
              subject: v.subject,
              title: v.title,
              message: v.body,
              html: v.html,
            }}
            platform={config.settings.platformName}
            sender={config.settings.senderName}
            footer={config.settings.emailFooter}
            keys={keys}
          />
        </Panel>
        {send.error && <p role="alert">{send.error.message}</p>}
        <div className="cu-line">
          <Button type="submit" disabled={send.isPending}>
            {send.isPending ? 'Saving…' : 'Save template'}
          </Button>
        </div>
      </form>
    </Page>
  );
}
