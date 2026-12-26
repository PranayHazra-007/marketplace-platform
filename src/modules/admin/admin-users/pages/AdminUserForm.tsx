import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { useNavigate, useParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import type { UserDetail } from '@/mocks/data/access-query';
import { Page, Panel, Wait } from '../../customers/shared/UI';
import { useAccessData, useSend } from '../../roles-permissions/hooks/use-access';
import { userSchema, type UserInput } from '../../roles-permissions/schemas';

export default function AdminUserForm() {
  const { userId } = useParams();
  const query = useAccessData<UserDetail>('users/' + userId, Boolean(userId));
  if (userId && !query.data) return <Wait query={query} />;
  const user = query.data?.user;
  return (
    <Form
      key={userId ?? 'new'}
      id={userId}
      initial={user ? userSchema.parse(user) : { name: '', email: '', phone: '', avatar: '', department: '', designation: '' }}
    />
  );
}

const labels: Record<keyof UserInput, string> = {
  name: 'Full name', email: 'Email', phone: 'Phone', avatar: 'Avatar image address (optional)', department: 'Department', designation: 'Designation',
};

function Form({ id, initial }: { id?: string; initial: UserInput }) {
  const nav = useNavigate();
  const save = useSend();
  const { register, handleSubmit, formState: { errors } } = useForm<UserInput>({ resolver: zodResolver(userSchema), defaultValues: initial });
  return (
    <Page title={id ? 'Edit admin user' : 'Create admin user'} description="Mock account: no email is sent and no password is created.">
      <Panel>
        <form
          noValidate
          onSubmit={handleSubmit((body) =>
            save.mutate(
              { method: id ? 'PATCH' : 'POST', path: id ? 'users/' + id : 'users', body, done: 'Admin user saved' },
              { onSuccess: (result) => nav('/admin/admin-users/' + result.id) },
            ),
          )}
        >
          <div className="cu-fields">
            {(Object.keys(labels) as (keyof UserInput)[]).map((key) => (
              <label key={key}>
                {labels[key]}
                <input type={key === 'email' ? 'email' : 'text'} {...register(key)} aria-invalid={Boolean(errors[key])} />
                {errors[key] && <span role="alert">{errors[key]?.message}</span>}
              </label>
            ))}
          </div>
          <div className="cu-line">
            <Button type="submit" disabled={save.isPending}>Save</Button>
            <Button variant="outline" onClick={() => nav(-1)}>Cancel</Button>
          </div>
        </form>
      </Panel>
    </Page>
  );
}
