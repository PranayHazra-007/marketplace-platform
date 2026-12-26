import { zodResolver } from '@hookform/resolvers/zod';
import { useRef } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate, useParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { UnsavedWarning } from '../../../attributes/components/Common';
import { Page, Panel, Select, Wait } from '../../../customers/shared/UI';
import { ChannelPicker, ConditionsEditor } from '../../components/Pickers';
import { Go } from '../../components/ui';
import {
  conditionFields,
  dedupeModes,
  priorities,
  recipientTypes,
  resolutions,
  root,
} from '../../constants';
import { useConfig, useDetail, useSend } from '../../hooks/use-notifications';
import { ruleSchema, type RuleInput } from '../../schemas';

const pair: Record<string, string> = {
  'Customer of the event': 'Customer',
  'Seller of the event': 'Seller',
  'Delivery agent of the event': 'Delivery Agent',
  'All admin users': 'Admin',
};
export default function RuleForm() {
  const { ruleId = '' } = useParams();
  const q = useDetail('rule', ruleId);
  const config = useConfig();
  if (!config.data || (ruleId && !q.data)) return <Wait query={ruleId && !q.data ? q : config} />;
  const r = q.data?.rule;
  if (r?.status === 'Archived')
    return (
      <Page title="Edit rule">
        <Panel>
          <p>An archived rule cannot be edited.</p>
          <Go to={'automated-rules/' + r.id}>Back</Go>
        </Panel>
      </Page>
    );
  const initial: RuleInput = r
    ? {
        name: r.name,
        description: r.description,
        event: r.event,
        conditions: r.conditions,
        recipientType: r.recipientType,
        resolution: r.resolution,
        segmentId: r.segmentId,
        templateId: r.templateId,
        channels: r.channels,
        priority: r.priority,
        delayMinutes: r.delayMinutes,
        cooldownMinutes: r.cooldownMinutes,
        dedupe: r.dedupe,
      }
    : {
        name: '',
        description: '',
        event: 'Order created',
        conditions: [],
        recipientType: 'Customer',
        resolution: 'Customer of the event',
        segmentId: '',
        templateId: '',
        channels: ['In-App'],
        priority: 'Normal',
        delayMinutes: config.data.settings.defaultRuleDelayMinutes,
        cooldownMinutes: 0,
        dedupe: 'Event and rule',
      };
  return <Form key={ruleId || 'new'} id={ruleId} initial={initial} />;
}
function Form({ id, initial }: { id: string; initial: RuleInput }) {
  const config = useConfig().data!;
  const nav = useNavigate();
  const send = useSend('Rule saved');
  const committed = useRef(false);
  const form = useForm<RuleInput>({
    resolver: zodResolver(ruleSchema),
    defaultValues: initial,
    mode: 'onChange',
  });
  const v = form.watch();
  const err = form.formState.errors;
  const set = (k: keyof RuleInput, val: unknown) =>
    form.setValue(k, val as never, { shouldDirty: true, shouldValidate: true });
  const templates = config.templates.filter(
    (t) => t.status === 'Active' && (!t.event || t.event === v.event),
  );
  const tpl = config.templates.find((t) => t.id === v.templateId);
  const fields = conditionFields.map((f) => ({ key: f, label: f }));
  const resolution = (r: string) => {
    set('resolution', r);
    if (pair[r]) set('recipientType', pair[r]);
  };
  return (
    <Page
      title={id ? 'Edit ' + id : 'Create rule'}
      description="Event → Conditions → Recipient → Template → Channels → Mock dispatch"
      actions={<Go to={id ? 'automated-rules/' + id : 'automated-rules'}>Cancel</Go>}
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
            { action: 'rule', id, data: values },
            {
              onSuccess: (r) => {
                committed.current = true;
                nav(root + 'automated-rules/' + r.id);
              },
            },
          ),
        )}
      >
        <Panel title="1. Rule and event">
          <div className="cu-fields">
            <label>
              Rule name
              <input {...form.register('name')} aria-invalid={!!err.name} />
              {err.name && <small role="alert">{err.name.message}</small>}
            </label>
            <label>
              Description
              <input {...form.register('description')} />
            </label>
            <Select
              title="Trigger event"
              empty=""
              value={v.event}
              options={config.eventTypes}
              set={(e) => {
                set('event', e);
                set('templateId', '');
              }}
            />
          </div>
        </Panel>
        <Panel title="2. Conditions (all must match)">
          <ConditionsEditor
            value={v.conditions}
            fields={fields}
            onChange={(c) => set('conditions', c)}
          />
          <p>
            Conditions test values that the event carries, such as the order total or the city. A
            rule without conditions runs for every event of this kind.
          </p>
        </Panel>
        <Panel title="3. Recipient resolution">
          <div className="cu-fields">
            <Select
              title="Who gets it"
              empty=""
              value={v.resolution}
              options={resolutions}
              set={resolution}
            />
            <Select
              title="Recipient type"
              empty=""
              value={v.recipientType}
              options={recipientTypes}
              set={(t) => set('recipientType', t)}
            />
            {v.resolution === 'Audience segment' && (
              <Select
                title="Audience segment"
                empty="Choose a segment"
                value={v.segmentId}
                options={config.segments
                  .filter((g) => g.status === 'Active' && g.recipientType === v.recipientType)
                  .map((g) => ({ id: g.id, name: g.name }))}
                set={(x) => set('segmentId', x)}
              />
            )}
          </div>
        </Panel>
        <Panel title="4. Template and channels">
          <Select
            title="Notification template"
            empty="Choose a template"
            value={v.templateId}
            options={templates.map((t) => ({ id: t.id, name: t.name + ' · v' + t.version }))}
            set={(t) => {
              set('templateId', t);
              const x = config.templates.find((y) => y.id === t);
              if (x)
                set(
                  'channels',
                  v.channels.filter((c) => x.channels.includes(c)),
                );
            }}
          />
          {err.templateId && <small role="alert">Choose a template.</small>}
          <ChannelPicker
            value={v.channels}
            enabled={
              Object.fromEntries(
                Object.entries(config.settings.channelEnabled).map(([k, on]) => [
                  k,
                  on && (!tpl || tpl.channels.includes(k as never)),
                ]),
              ) as never
            }
            onChange={(c) => set('channels', c)}
          />
          {err.channels && <small role="alert">{err.channels.message}</small>}
        </Panel>
        <Panel title="5. Timing and duplicates">
          <div className="cu-fields">
            <Select
              title="Priority"
              empty=""
              value={v.priority}
              options={priorities}
              set={(x) => set('priority', x)}
            />
            <label>
              Delay (minutes)
              <input
                type="number"
                min={0}
                {...form.register('delayMinutes', { valueAsNumber: true })}
              />
            </label>
            <label>
              Cooldown (minutes)
              <input
                type="number"
                min={0}
                {...form.register('cooldownMinutes', { valueAsNumber: true })}
              />
            </label>
            <Select
              title="Duplicate prevention"
              empty=""
              value={v.dedupe}
              options={dedupeModes}
              set={(x) => set('dedupe', x)}
            />
          </div>
          <p>
            A new rule starts disabled. A delayed notification is sent by the simulated scheduler
            while the application is open.
          </p>
        </Panel>
        {send.error && <p role="alert">{send.error.message}</p>}
        <div className="cu-line">
          <Button type="submit" disabled={send.isPending}>
            {send.isPending ? 'Saving…' : 'Save rule'}
          </Button>
        </div>
      </form>
    </Page>
  );
}
