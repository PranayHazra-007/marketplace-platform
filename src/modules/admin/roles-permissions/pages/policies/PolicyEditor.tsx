import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, useWatch } from 'react-hook-form';
import { useNavigate, useParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { permissions, type PermissionKey } from '@/shared/access-control/constants/permissions';
import type { AccessPolicy, PolicyCondition } from '@/shared/access-control/types';
import { Page, Panel, Wait } from '../../../customers/shared/UI';
import { Changes, CheckList, ScopeFields } from '../../components/common';
import { useAccessData, useOptions, useSend } from '../../hooks/use-access';
import { policySchema, type PolicyInput } from '../../schemas';
import { root } from '../../services/access';

const blank: PolicyInput = {
  name: '', description: '', effect: 'deny', status: 'active', roleIds: [], userIds: [], permissions: [],
  scope: { type: 'all', ids: [] }, conditions: [], validFrom: '', validUntil: '',
};
const conditions: Record<PolicyCondition['type'], [string, PolicyCondition]> = {
  account_status: ['Account status', { type: 'account_status', values: ['SUSPENDED'] }],
  assignment_status: ['Role assignment status', { type: 'assignment_status', values: ['current'] }],
  resource_assigned: ['Resource is assigned to the admin', { type: 'resource_assigned' }],
  ownership: ['Admin owns the record', { type: 'ownership' }],
  date_range: ['Date range', { type: 'date_range', from: '', to: '' }],
  business_hours: ['Business hours (browser clock)', { type: 'business_hours', startHour: 9, endHour: 18, days: [1, 2, 3, 4, 5] }],
};

export default function PolicyEditor() {
  const { policyId } = useParams();
  const query = useAccessData<AccessPolicy>('access-policies/' + policyId, Boolean(policyId));
  if (policyId && !query.data) return <Wait query={query} />;
  return <Form key={policyId ?? 'new'} id={policyId} initial={query.data ? policySchema.parse(query.data) : blank} />;
}

function Form({ id, initial }: { id?: string; initial: PolicyInput }) {
  const nav = useNavigate();
  const options = useOptions();
  const save = useSend();
  const preview = useSend<{ changes: { userId: string; name: string; gained: string[]; lost: string[] }[] }>();
  const { register, handleSubmit, setValue, control, formState: { errors } } = useForm<PolicyInput>({
    resolver: zodResolver(policySchema),
    defaultValues: initial,
  });
  const value = useWatch({ control }) as PolicyInput;
  const set = <K extends keyof PolicyInput>(key: K, next: PolicyInput[K]) => {
    setValue(key, next as never, { shouldDirty: true });
    preview.reset();
  };
  const setCondition = (index: number, next: PolicyCondition) =>
    set('conditions', value.conditions.map((c, i) => (i === index ? next : c)));
  const call = (dryRun: boolean) => (body: PolicyInput) => ({
    method: id ? ('PATCH' as const) : ('POST' as const),
    path: id ? 'access-policies/' + id : 'access-policies',
    body: { ...body, preview: dryRun },
  });
  const issues = Object.values(errors).map((e) => (e as { message?: string }).message ?? 'Check the highlighted fields.');

  return (
    <Page title={id ? 'Edit access policy' : 'Create access policy'} description="Only the listed condition types exist. Every condition must be true for the policy to apply.">
      <form onSubmit={handleSubmit((v) => save.mutate({ ...call(false)(v), done: 'Policy saved' }, { onSuccess: () => nav(root + 'policies') }))} noValidate>
        <Panel title="Policy">
          <div className="cu-fields">
            <label>Name<input {...register('name')} /></label>
            <label>Description<input {...register('description')} /></label>
            <label>
              Effect
              <select {...register('effect')}>
                <option value="deny">Deny</option>
                <option value="allow">Allow</option>
              </select>
            </label>
            <label>
              Status
              <select {...register('status')}>
                <option value="active">Active</option>
                <option value="disabled">Disabled</option>
                <option value="archived">Archived</option>
              </select>
            </label>
            <label>Valid from<input type="date" {...register('validFrom')} /></label>
            <label>Valid until<input type="date" {...register('validUntil')} /></label>
          </div>
          {options.data && <ScopeFields value={value.scope} set={(scope) => set('scope', scope)} options={options.data} />}
        </Panel>
        <Panel title="Target">
          <p>Leave both empty to apply a deny policy to every admin except Super Admin.</p>
          <CheckList title="Roles" options={(options.data?.roles ?? []).filter((r) => !r.isSuper)} value={value.roleIds} set={(v) => set('roleIds', v)} />
          <CheckList title="Admin users" options={options.data?.users ?? []} value={value.userIds} set={(v) => set('userIds', v)} />
          <CheckList
            title="Permissions"
            options={permissions.map((p) => ({ id: p.key, name: p.name, hint: p.key }))}
            value={value.permissions}
            set={(v) => set('permissions', v as PermissionKey[])}
          />
        </Panel>
        <Panel title="Conditions">
          <label>
            Add condition
            <select value="" onChange={(e) => e.target.value && set('conditions', [...value.conditions, conditions[e.target.value as PolicyCondition['type']][1]])}>
              <option value="">Choose a condition type</option>
              {Object.entries(conditions).map(([type, [name]]) => (
                <option key={type} value={type}>{name}</option>
              ))}
            </select>
          </label>
          {!value.conditions.length && <p>No conditions: the policy always applies.</p>}
          {value.conditions.map((c, i) => (
            <fieldset key={i}>
              <legend>{conditions[c.type][0]}</legend>
              {c.type === 'account_status' && (
                <CheckList title="Statuses" options={['ACTIVE', 'INACTIVE', 'SUSPENDED'].map((s) => ({ id: s, name: s }))} value={c.values} set={(v) => setCondition(i, { ...c, values: v as typeof c.values })} />
              )}
              {c.type === 'assignment_status' && (
                <CheckList title="States" options={['current', 'expired', 'none'].map((s) => ({ id: s, name: s }))} value={c.values} set={(v) => setCondition(i, { ...c, values: v as typeof c.values })} />
              )}
              {c.type === 'date_range' && (
                <div className="cu-fields">
                  <label>From<input type="date" value={c.from} onChange={(e) => setCondition(i, { ...c, from: e.target.value })} /></label>
                  <label>To<input type="date" value={c.to} onChange={(e) => setCondition(i, { ...c, to: e.target.value })} /></label>
                </div>
              )}
              {c.type === 'business_hours' && (
                <>
                  <div className="cu-fields">
                    <label>Start hour<input type="number" min={0} max={23} value={c.startHour} onChange={(e) => setCondition(i, { ...c, startHour: Number(e.target.value) })} /></label>
                    <label>End hour<input type="number" min={1} max={24} value={c.endHour} onChange={(e) => setCondition(i, { ...c, endHour: Number(e.target.value) })} /></label>
                  </div>
                  <CheckList
                    title="Days"
                    options={['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].map((name, d) => ({ id: String(d), name }))}
                    value={c.days.map(String)}
                    set={(v) => setCondition(i, { ...c, days: v.map(Number) })}
                  />
                </>
              )}
              <Button variant="ghost" size="sm" onClick={() => set('conditions', value.conditions.filter((_, x) => x !== i))}>
                Remove condition
              </Button>
            </fieldset>
          ))}
        </Panel>
        <Panel>
          {issues.length > 0 && <p role="alert">{issues.join(' ')}</p>}
          {preview.data && <Changes changes={preview.data.changes} />}
          <div className="cu-line">
            <Button variant="outline" disabled={preview.isPending} onClick={handleSubmit((v) => preview.mutate(call(true)(v)))}>
              Preview impact
            </Button>
            <Button type="submit" disabled={save.isPending}>Save policy</Button>
            <Button variant="ghost" onClick={() => nav(root + 'policies')}>Cancel</Button>
          </div>
        </Panel>
      </form>
    </Page>
  );
}
