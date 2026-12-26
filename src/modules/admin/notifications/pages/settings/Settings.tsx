import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { UnsavedWarning } from '../../../attributes/components/Common';
import { Fields, Page, Panel, Select, Wait } from '../../../customers/shared/UI';
import { categories, channels, languages, priorities, zones } from '../../constants';
import { useConfig, useSend } from '../../hooks/use-notifications';
import type { NotificationSettings } from '../../types';
import { Go } from '../../components/ui';

type S = NotificationSettings;
const sections: { title: string; keys: (keyof S & string)[]; note?: string }[] = [
  {
    title: 'Email configuration (mock)',
    keys: ['senderName', 'senderEmail', 'replyTo', 'emailFooter', 'supportContact'],
    note: 'These values only appear in previews and simulated messages. No mail server is used.',
  },
  {
    title: 'Delivery configuration',
    keys: [
      'maxRetries',
      'retryDelayMinutes',
      'batchSize',
      'rateLimitPerMinute',
      'duplicatePrevention',
      'retentionDays',
      'quietFrom',
      'quietTo',
      'latency',
    ],
    note: 'The mock batch size caps how many people one dispatch handles. Quiet hours (HH:MM) hold back promotional messages only. Retention is stored for the future backend. Nothing is deleted here.',
  },
  {
    title: 'Automation configuration',
    keys: ['automationEnabled', 'defaultRuleDelayMinutes'],
    note: 'Rules only look at events that happen after they are enabled.',
  },
  { title: 'Announcement configuration', keys: ['announcementDays', 'announcementDismissible'] },
];
export default function Settings() {
  const q = useConfig();
  const [draft, set] = useState<S>();
  const committed = useRef(false);
  const send = useSend('Notification settings saved');
  if (!q.data) return <Wait query={q} />;
  const value = draft ?? q.data.settings;
  const patch = (p: Partial<S>) => set({ ...value, ...p });
  const dirty = !!draft && JSON.stringify(draft) !== JSON.stringify(q.data.settings);
  return (
    <Page
      title="Notification settings"
      description="Simulation settings kept in this browser. They hold no provider credentials or secrets."
      actions={<Go to="dashboard">Dashboard</Go>}
    >
      <UnsavedWarning dirty={dirty} pending={send.isPending} committed={committed} />
      <Panel title="General settings">
        <div className="cu-fields">
          <label>
            Platform display name
            <input
              value={value.platformName}
              maxLength={60}
              onChange={(e) => patch({ platformName: e.target.value })}
            />
          </label>
          <Select
            title="Default language"
            empty=""
            value={value.defaultLanguage}
            options={languages}
            set={(x) => patch({ defaultLanguage: x as S['defaultLanguage'] })}
          />
          <Select
            title="Default time zone"
            empty=""
            value={value.defaultZone}
            options={zones}
            set={(x) => patch({ defaultZone: x as S['defaultZone'] })}
          />
          <Select
            title="Default priority"
            empty=""
            value={value.defaultPriority}
            options={priorities}
            set={(x) => patch({ defaultPriority: x as S['defaultPriority'] })}
          />
          <Select
            title="Default category"
            empty=""
            value={value.defaultCategory}
            options={categories}
            set={(x) => patch({ defaultCategory: x as S['defaultCategory'] })}
          />
          <Select
            title="Default announcement priority"
            empty=""
            value={value.announcementPriority}
            options={priorities}
            set={(x) => patch({ announcementPriority: x as S['announcementPriority'] })}
          />
        </div>
      </Panel>
      <Panel title="Channel configuration">
        <div className="cu-line">
          {channels.map((c) => (
            <label key={c} className="cu-check">
              <input
                type="checkbox"
                checked={value.channelEnabled[c]}
                onChange={(e) =>
                  patch({ channelEnabled: { ...value.channelEnabled, [c]: e.target.checked } })
                }
              />
              {c}
            </label>
          ))}
        </div>
        <p>
          A channel that is off cannot be chosen for a new notification, and sends on it are
          refused. At least one channel must stay on.
        </p>
      </Panel>
      {sections.map(({ title, keys, note }) => (
        <Panel key={title} title={title}>
          <Fields
            data={value}
            set={(d) => set(d)}
            keys={keys}
            choices={{
              duplicateEvents: ['Skip', 'Allow after cooldown'],
              failedExecution: ['Record and continue', 'Record and stop'],
            }}
          />
          {title === 'Automation configuration' && (
            <div className="cu-fields">
              <Select
                title="Duplicate event handling"
                empty=""
                value={value.duplicateEvents}
                options={['Skip', 'Allow after cooldown']}
                set={(x) => patch({ duplicateEvents: x as S['duplicateEvents'] })}
              />
              <Select
                title="Failed execution handling"
                empty=""
                value={value.failedExecution}
                options={['Record and continue', 'Record and stop']}
                set={(x) => patch({ failedExecution: x as S['failedExecution'] })}
              />
            </div>
          )}
          {note && <p>{note}</p>}
        </Panel>
      ))}
      {send.error && <p role="alert">{send.error.message}</p>}
      <div className="cu-line">
        <Button
          disabled={!dirty || send.isPending}
          onClick={() =>
            send.mutate(
              { action: 'settings', data: { ...value } },
              {
                onSuccess: () => {
                  committed.current = true;
                  set(undefined);
                },
              },
            )
          }
        >
          Save settings
        </Button>
        <Button variant="outline" disabled={!dirty} onClick={() => set(undefined)}>
          Cancel changes
        </Button>
        <Button
          variant="ghost"
          disabled={send.isPending}
          onClick={() => set({ ...value, ...defaultsOf(value) })}
        >
          Reset to defaults
        </Button>
      </div>
    </Page>
  );
}
/** The factory values. They are only filled into the form. Nothing is saved until Save settings. */
const defaultsOf = (v: S): Partial<S> => ({
  latency: 120,
  platformName: 'Commerce Admin',
  defaultLanguage: 'English',
  defaultZone: 'Asia/Kolkata',
  defaultPriority: 'Normal',
  defaultCategory: 'Platform Announcements',
  channelEnabled: { 'In-App': true, Email: true, SMS: true, Push: true, WhatsApp: true },
  senderName: 'Commerce Admin (mock)',
  senderEmail: 'no-reply@example.test',
  replyTo: 'support@example.test',
  emailFooter: v.emailFooter,
  supportContact: 'support@example.test',
  maxRetries: 3,
  retryDelayMinutes: 15,
  batchSize: 250,
  rateLimitPerMinute: 600,
  duplicatePrevention: true,
  retentionDays: 180,
  quietFrom: '22:00',
  quietTo: '07:00',
  automationEnabled: true,
  defaultRuleDelayMinutes: 0,
  duplicateEvents: 'Skip',
  failedExecution: 'Record and continue',
  announcementDays: 7,
  announcementPriority: 'Normal',
  announcementDismissible: true,
});
