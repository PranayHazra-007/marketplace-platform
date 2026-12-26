import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useBlocker, useNavigate, useParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { missingDependencies, permissionMap, type PermissionKey } from '@/shared/access-control/constants/permissions';
import { useAccessStore } from '@/shared/access-control/hooks/store';
import type { RoleDetail } from '@/mocks/data/access-query';
import { Page, Panel, Wait } from '../../../customers/shared/UI';
import { CheckList, Confirm } from '../../components/common';
import { PermissionMatrix } from '../../components/PermissionMatrix';
import { useAccessData, useOptions, useSend } from '../../hooks/use-access';
import { roleSchema, type RoleInput } from '../../schemas';
import { root } from '../../services/access';

export default function RoleEditor() {
  const { roleId } = useParams();
  const query = useAccessData<RoleDetail>('roles/' + roleId, Boolean(roleId));
  if (roleId && !query.data) return <Wait query={query} />;
  const role = query.data?.role;
  if (role && role.type === 'system')
    return (
      <Page title={role.name} description="System roles cannot be edited. Duplicate this role and edit the copy.">
        <Button onClick={() => history.back()}>Back</Button>
      </Page>
    );
  return (
    <Form
      key={roleId ?? 'new'}
      id={roleId}
      initial={
        role
          ? { name: role.name, key: role.key, description: role.description, color: role.color, status: role.status === 'active' ? 'active' : 'disabled', permissions: role.permissions }
          : { name: '', key: '', description: '', color: '#2563eb', status: 'active', permissions: [] }
      }
    />
  );
}

function Form({ id, initial }: { id?: string; initial: RoleInput }) {
  const nav = useNavigate();
  const options = useOptions();
  const save = useSend();
  const me = useAccessStore((s) => s.me);
  const [users, setUsers] = useState<string[]>([]);
  const [confirm, setConfirm] = useState<RoleInput>();
  const [saved, setSaved] = useState(false);
  const {
    register,
    handleSubmit,
    setValue,
    control,
    formState: { errors, isDirty },
  } = useForm<RoleInput>({ resolver: zodResolver(roleSchema), defaultValues: initial });
  const chosen = useWatch({ control, name: 'permissions' }) as PermissionKey[];
  const blocker = useBlocker(({ currentLocation, nextLocation }) => isDirty && !saved && currentLocation.pathname !== nextLocation.pathname);

  const grantable = (key: PermissionKey) =>
    Boolean(me?.isSuper || me?.effective.some((e) => e.key === key && e.scopes.some((s) => s.type === 'all')));
  const set = (keys: PermissionKey[]) => setValue('permissions', keys, { shouldDirty: true, shouldValidate: true });
  const added = chosen.filter((k) => !initial.permissions.includes(k));
  const critical = chosen.filter((k) => permissionMap.get(k)!.risk === 'critical');
  const risky = chosen.filter((k) => ['high', 'critical'].includes(permissionMap.get(k)!.risk));
  const issues = missingDependencies(chosen);

  function submit(values: RoleInput, confirmed: boolean) {
    if (!confirmed && added.some((k) => critical.includes(k))) return setConfirm(values);
    setSaved(true);
    save.mutate(
      {
        method: id ? 'PATCH' : 'POST',
        path: id ? 'roles/' + id : 'roles',
        body: { ...values, confirm: true, confirmHighPrivilege: confirmed, ...(id ? {} : { assignUserIds: users }) },
        done: id ? 'Role updated' : 'Role created',
      },
      { onSuccess: (result) => nav(root + 'roles/' + result.id), onError: () => setSaved(false) },
    );
  }
  const field = (name: keyof RoleInput, label: string, type = 'text') => (
    <label>
      {label}
      <input type={type} {...register(name)} aria-invalid={Boolean(errors[name])} />
      {errors[name] && <span role="alert">{errors[name]?.message}</span>}
    </label>
  );

  return (
    <Page title={id ? 'Edit role' : 'Create role'} description="You can only grant permissions that you hold yourself.">
      <form onSubmit={handleSubmit((v) => submit(v, false))} noValidate>
        <Panel title="1. General information">
          <div className="cu-fields">
            {field('name', 'Role name')}
            {field('key', 'Unique role key')}
            {field('description', 'Description')}
            {field('color', 'Role colour', 'color')}
            <label>
              Status
              <select {...register('status')}>
                <option value="active">Active</option>
                <option value="disabled">Disabled</option>
              </select>
            </label>
          </div>
          <p>Role type: custom. Resource scope is chosen for each admin when the role is assigned.</p>
        </Panel>
        <Panel title="2. Permissions">
          <label>
            Copy permissions from
            <select
              value=""
              onChange={(e) => {
                const source = options.data?.roles.find((r) => r.id === e.target.value);
                if (source) set(source.permissions.filter(grantable));
              }}
            >
              <option value="">Choose a role to copy</option>
              {options.data?.roles
                .filter((r) => !r.isSuper)
                .map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
            </select>
          </label>
          {errors.permissions && <p role="alert">{errors.permissions.message}</p>}
          <PermissionMatrix value={chosen} set={set} grantable={grantable} />
        </Panel>
        {!id && me?.effective.some((e) => e.key === 'roles.assign') && (
          <Panel title="3. Assign admins (optional)">
            <CheckList
              title="Admin users"
              options={(options.data?.users ?? []).map((u) => ({ id: u.id, name: u.name, hint: u.email, disabled: u.id === me.user.id && !me.isSuper }))}
              value={users}
              set={setUsers}
            />
          </Panel>
        )}
        <Panel title="Review">
          <p>
            {chosen.length} permissions in {new Set(chosen.map((k) => permissionMap.get(k)!.module)).size} modules:{' '}
            {[...new Set(chosen.map((k) => permissionMap.get(k)!.module))].join(', ') || 'none'}.
          </p>
          <p>High-risk permissions: {risky.join(', ') || 'none'}.</p>
          <p>Resource scope: set at assignment. Assigned admins: {id ? 'managed on Role Assignment' : users.length || 'none'}.</p>
          <p role={issues.length ? 'alert' : undefined}>Dependency issues: {issues.join(', ') || 'none'}.</p>
          <div className="cu-line">
            <Button type="submit" disabled={save.isPending}>
              {id ? 'Save changes' : 'Create role'}
            </Button>
            <Button variant="outline" onClick={() => nav(root + 'roles')}>
              Cancel
            </Button>
          </div>
        </Panel>
      </form>
      {confirm && (
        <Confirm
          title="Grant high-privilege permissions?"
          message={'This role can manage access or money: ' + critical.join(', ')}
          action="Confirm and save"
          close={() => setConfirm(undefined)}
          onConfirm={() => {
            setConfirm(undefined);
            submit(confirm, true);
          }}
        />
      )}
      {blocker.state === 'blocked' && (
        <Confirm
          title="Discard unsaved changes?"
          message="The role has not been saved."
          action="Discard"
          destructive
          close={() => blocker.reset()}
          onConfirm={() => blocker.proceed()}
        />
      )}
    </Page>
  );
}
