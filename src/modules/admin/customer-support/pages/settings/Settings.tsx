import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { UnsavedWarning } from '@/modules/admin/attributes/components/Common';
import { Page, Panel, Select, Wait } from '../../../customers/shared/UI';
import { Tabs } from '../../../shipping/shared/UI';
import { Go } from '../../components/ui';
import { attachmentTypes, priorities, queues } from '../../constants';
import { useSend, useSupport } from '../../hooks/use-support';
import { settingsSchema } from '../../schemas';
import { defaultSettings } from '../../constants/defaults';
import type { SupportSettings } from '../../types';
import { Templates } from './Templates';

const sections = [
  'General',
  'Categories',
  'Teams',
  'Hours',
  'Rules',
  'Attachments',
  'Response templates',
];
const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export default function Settings() {
  const q = useSupport<SupportSettings>('settings');
  if (!q.data) return <Wait query={q} />;
  return <Form key={JSON.stringify(q.data)} saved={q.data} />;
}

function Form({ saved }: { saved: SupportSettings }) {
  const [tab, setTab] = useState(sections[0]);
  const [d, set] = useState(saved);
  const [errors, setErrors] = useState<string[]>([]);
  const send = useSend();
  const dirty = JSON.stringify(d) !== JSON.stringify(saved);
  const put = <K extends keyof SupportSettings>(key: K, value: SupportSettings[K]) =>
    set({ ...d, [key]: value });
  function save() {
    const parsed = settingsSchema.safeParse(d);
    if (!parsed.success) {
      setErrors(parsed.error.issues.map((i) => i.path.join(' › ') + ': ' + i.message));
      toast.error('Fix the highlighted settings.');
      return;
    }
    setErrors([]);
    send.mutate({ action: 'settings', data: parsed.data });
  }
  const text = (
    key: 'supportEmail' | 'ticketPrefix' | 'satisfactionPrompt' | 'dayStart' | 'dayEnd',
    title: string,
    type = 'text',
  ) => (
    <label>
      {title}
      <input type={type} value={d[key]} onChange={(e) => put(key, e.target.value)} />
    </label>
  );
  const number = (
    key:
      | 'ticketDigits'
      | 'escalationDueHours'
      | 'autoCloseDays'
      | 'reopenDays'
      | 'maxAttachments'
      | 'maxAttachmentMb',
    title: string,
  ) => (
    <label>
      {title}
      <input
        type="number"
        value={Number.isNaN(d[key]) ? '' : d[key]}
        onChange={(e) => put(key, e.target.valueAsNumber)}
      />
    </label>
  );
  const check = (
    key: 'autoAssign' | 'requireAssigneeToResolve' | 'allowReopen' | 'satisfactionEnabled',
    title: string,
  ) => (
    <label className="cu-check">
      <input type="checkbox" checked={d[key]} onChange={(e) => put(key, e.target.checked)} />
      {title}
    </label>
  );
  const toggle = <T,>(list: T[], item: T, on: boolean) =>
    on ? [...list, item] : list.filter((x) => x !== item);
  type Category = SupportSettings['categories'][number];
  const category = (i: number, patch: Partial<Category>) =>
    put(
      'categories',
      d.categories.map((c, x) => (x === i ? { ...c, ...patch } : c)),
    );
  return (
    <Page title="Support Settings" description="No notifications are delivered in this phase.">
      <UnsavedWarning dirty={dirty} pending={send.isPending} committed={{ current: false }} />
      <Tabs label="Settings section" names={sections} value={tab} set={setTab} />
      {tab === 'Response templates' ? (
        <Templates />
      ) : (
        <>
          <Panel title={tab}>
            {tab === 'General' && (
              <div className="cu-fields">
                {text('supportEmail', 'Support email', 'email')}
                <Select
                  title="Default priority"
                  empty=""
                  options={priorities}
                  value={d.defaultPriority}
                  set={(v) => put('defaultPriority', v as SupportSettings['defaultPriority'])}
                />
                {text('ticketPrefix', 'Ticket number prefix')}
                {number('ticketDigits', 'Ticket number digits')}
                {check('satisfactionEnabled', 'Show satisfaction feedback')}
                {text('satisfactionPrompt', 'Feedback question for future requester screens')}
              </div>
            )}
            {tab === 'Categories' && (
              <>
                {d.categories.map((c, i) => (
                  <div className="cu-fields border-b pb-3" key={i}>
                    <label>
                      Category name
                      <input
                        value={c.name}
                        onChange={(e) => category(i, { name: e.target.value })}
                      />
                    </label>
                    <Select
                      title="Queue page"
                      empty=""
                      options={queues}
                      value={c.queue}
                      set={(v) => category(i, { queue: v as Category['queue'] })}
                    />
                    <Select
                      title="Assignment team"
                      empty=""
                      options={d.teams}
                      value={c.teamId}
                      set={(teamId) => category(i, { teamId })}
                    />
                    <label>
                      Subcategories (one per line)
                      <textarea
                        rows={4}
                        value={c.subcategories.join('\n')}
                        onChange={(e) => category(i, { subcategories: e.target.value.split('\n') })}
                        onBlur={() =>
                          category(i, { subcategories: c.subcategories.filter((x) => x.trim()) })
                        }
                      />
                    </label>
                    <label className="cu-check">
                      <input
                        type="checkbox"
                        checked={c.active}
                        onChange={(e) => category(i, { active: e.target.checked })}
                      />
                      Active
                    </label>
                  </div>
                ))}
                <Button
                  variant="outline"
                  onClick={() =>
                    put('categories', [
                      ...d.categories,
                      {
                        name: '',
                        queue: 'general',
                        teamId: d.teams[0].id,
                        subcategories: ['Other'],
                        active: true,
                      },
                    ])
                  }
                >
                  Add category
                </Button>
              </>
            )}
            {tab === 'Teams' && (
              <>
                {d.teams.map((t, i) => (
                  <div className="cu-line" key={t.id}>
                    <label>
                      Team name
                      <input
                        value={t.name}
                        onChange={(e) =>
                          put(
                            'teams',
                            d.teams.map((x, n) => (n === i ? { ...x, name: e.target.value } : x)),
                          )
                        }
                      />
                    </label>
                    <Button
                      variant="ghost"
                      onClick={() =>
                        put(
                          'teams',
                          d.teams.filter((x) => x.id !== t.id),
                        )
                      }
                    >
                      Remove
                    </Button>
                  </div>
                ))}
                <Button
                  variant="outline"
                  onClick={() =>
                    put('teams', [...d.teams, { id: 'team-' + crypto.randomUUID(), name: '' }])
                  }
                >
                  Add team
                </Button>
              </>
            )}
            {tab === 'Hours' && (
              <>
                <div className="cu-fields">
                  {text('dayStart', 'Business day starts', 'time')}
                  {text('dayEnd', 'Business day ends', 'time')}
                </div>
                <fieldset className="cu-line">
                  <legend>Working days</legend>
                  {days.map((name, n) => (
                    <label className="cu-check" key={name}>
                      <input
                        type="checkbox"
                        checked={d.workingDays.includes(n)}
                        onChange={(e) =>
                          put('workingDays', toggle(d.workingDays, n, e.target.checked))
                        }
                      />
                      {name}
                    </label>
                  ))}
                </fieldset>
              </>
            )}
            {tab === 'Rules' && (
              <>
                <div className="cu-fields">
                  {check('autoAssign', 'Assign new tickets to the least busy team agent')}
                  {check('requireAssigneeToResolve', 'Require an agent before resolving')}
                  {check('allowReopen', 'Allow reopening')}
                  {number('reopenDays', 'Reopen window (days)')}
                  {number('autoCloseDays', 'Close resolved tickets after (days)')}
                  {number('escalationDueHours', 'Escalation due in (hours)')}
                </div>
                <p>
                  SLA targets, pause conditions and escalation levels belong to each SLA policy.
                </p>
                <Go to="escalations">Manage SLA policies</Go>
              </>
            )}
            {tab === 'Attachments' && (
              <>
                <div className="cu-fields">
                  {number('maxAttachments', 'Files per message')}
                  {number('maxAttachmentMb', 'Largest file (MB)')}
                </div>
                <fieldset className="cu-line">
                  <legend>Allowed types</legend>
                  {attachmentTypes.map((type) => (
                    <label className="cu-check" key={type}>
                      <input
                        type="checkbox"
                        checked={d.allowedTypes.includes(type)}
                        onChange={(e) =>
                          put('allowedTypes', toggle(d.allowedTypes, type, e.target.checked))
                        }
                      />
                      {type}
                    </label>
                  ))}
                </fieldset>
              </>
            )}
          </Panel>
          {errors.length > 0 && (
            <ul role="alert">
              {errors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          )}
          <div className="cu-line">
            <Button onClick={save} disabled={!dirty || send.isPending}>
              {send.isPending ? 'Saving…' : 'Save changes'}
            </Button>
            <Button variant="outline" disabled={!dirty} onClick={() => set(saved)}>
              Cancel changes
            </Button>
            <Button variant="outline" onClick={() => set(structuredClone(defaultSettings))}>
              Reset to defaults
            </Button>
          </div>
        </>
      )}
    </Page>
  );
}
