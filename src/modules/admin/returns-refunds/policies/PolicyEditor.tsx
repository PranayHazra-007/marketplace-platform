import { useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { UnsavedWarning } from '../../attributes/components/Common';
import { Fields, Page, Panel, Select, Wait } from '../../customers/shared/UI';
import { todayKey } from '../../dashboard/utils/dates';
import {
  policySchema,
  reasons,
  refundModes,
  root,
  scopes,
  type Config,
  type PolicyInput,
} from '../shared/domain';
import { useReturnsConfig, useSend } from '../shared/service';
import { Checks, Go } from '../shared/UI';

export default function PolicyEditor() {
  const { id = '' } = useParams();
  const config = useReturnsConfig();
  if (!config.data) return <Wait query={config} />;
  const old = config.data.policies.find((p) => p.id === id);
  if (id && !old) return <Panel title="Policy not found">Open it from the list again.</Panel>;
  return <Form key={id} config={config.data} old={old} />;
}
function Form({ config: c, old }: { config: Config; old?: PolicyInput }) {
  const [initial] = useState(() => {
    const d: PolicyInput = old ?? {
      id: '',
      name: '',
      code: '',
      scope: 'Category',
      targetId: '',
      returnable: true,
      returnDays: c.settings.returnDays,
      replacementDays: c.settings.replacementDays,
      exchange: true,
      reasons: [...reasons],
      evidence: false,
      inspection: true,
      reversePickup: true,
      refundShipping: false,
      methods: [...refundModes],
      restock: true,
      from: todayKey(),
      to: '',
      priority: 10,
      active: true,
    };
    return {
      ...d,
      'returnWindow(days)': d.returnDays,
      'replacementWindow(days)': d.replacementDays,
    };
  });
  const [draft, set] = useState(initial);
  const committed = useRef(false);
  const send = useSend();
  const nav = useNavigate();
  const parsed = policySchema.safeParse({
    ...draft,
    returnDays: draft['returnWindow(days)'],
    replacementDays: draft['replacementWindow(days)'],
  });
  const dirty = draft !== initial;
  const back = old ? 'policies/' + old.id : 'policies';
  const targets =
    draft.scope === 'Category' ? c.categories : draft.scope === 'Product' ? c.products : c.sellers;
  return (
    <Page
      title={old ? 'Edit ' + old.name : 'Create return policy'}
      description="Changes apply to new orders. Earlier orders keep the policy that was active when they were placed."
      actions={<Go to={back}>Cancel</Go>}
    >
      <UnsavedWarning dirty={dirty} pending={send.isPending} committed={committed} />
      <form
        className="cu"
        onSubmit={(e) => {
          e.preventDefault();
          if (!parsed.success) return;
          send.mutate(
            { action: 'policy', data: parsed.data },
            {
              onSuccess: ({ id }) => {
                committed.current = true;
                void nav(root + 'policies/' + id, { replace: true });
              },
            },
          );
        }}
      >
        <Panel title="Scope">
          <Fields data={draft} set={set} keys={['name', 'code']} />
          <div className="cu-fields">
            <Select
              title="Scope"
              empty=""
              value={draft.scope}
              set={(x) => set({ ...draft, scope: x as PolicyInput['scope'], targetId: '' })}
              options={scopes}
            />
            {draft.scope !== 'Default' && (
              <Select
                title={draft.scope}
                empty="Choose"
                value={draft.targetId}
                set={(targetId) => set({ ...draft, targetId })}
                options={targets}
              />
            )}
          </div>
          <Fields data={draft} set={set} keys={['priority', 'from', 'to', 'active']} />
          <p>
            Priority 1 wins over priority 2 inside the same scope. Two active policies for the same
            target cannot share a priority and dates.
          </p>
        </Panel>
        <Panel title="Rules">
          <Fields
            data={draft}
            set={set}
            keys={[
              'returnWindow(days)',
              'replacementWindow(days)',
              'returnable',
              'exchange',
              'evidence',
              'inspection',
              'reversePickup',
              'refundShipping',
              'restock',
            ]}
          />
          <Checks
            title="Accepted reasons"
            options={reasons}
            value={draft.reasons}
            set={(x) => set({ ...draft, reasons: x as PolicyInput['reasons'] })}
          />
          <Checks
            title="Allowed refund methods"
            options={refundModes}
            value={draft.methods}
            set={(x) => set({ ...draft, methods: x as PolicyInput['methods'] })}
          />
        </Panel>
        {dirty && !parsed.success && (
          <ul role="alert">
            {parsed.error.issues.map((i) => (
              <li key={i.path.join('.') + i.message}>{i.path.join('.') + ': ' + i.message}</li>
            ))}
          </ul>
        )}
        {send.error && <p role="alert">{send.error.message}</p>}
        <div className="cu-line">
          <Button type="submit" disabled={!dirty || !parsed.success || send.isPending}>
            {send.isPending ? 'Saving…' : 'Save policy'}
          </Button>
          <Go to={back}>Cancel</Go>
        </div>
      </form>
    </Page>
  );
}
