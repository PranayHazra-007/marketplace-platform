import { useEditor } from '../shared/use-editor';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { useConfig, useCustomer } from '../shared/service';
import { Go, Panel, Page, Photo, Wait } from '../shared/UI';
import {
  label,
  checks,
  profileSchema,
  addressSchema,
  emptyAddress,
  type Profile,
} from '../shared/domain';
import type { Config, Detail } from '../shared/contracts';
import { AddressFields } from '../addresses/Addresses';
export default function Editor() {
  const { id } = useParams(),
    config = useConfig(),
    record = useCustomer(id);
  if (!config.data) return <Wait query={config} />;
  if (id && !record.data) return <Wait query={record} />;
  return <Form key={id || 'new'} c={config.data} record={record.data} />;
}
function Form({ c, record }: { c: Config; record?: Detail }) {
  const s = c.settings,
    p = record?.person,
    sources = s.sources.split(',').map((x) => x.trim());
  const {
    register,
    handleSubmit,
    setValue,
    setError,
    watch,
    formState: { isDirty, errors },
  } = useForm<Profile>({
    resolver: zodResolver(profileSchema),
    defaultValues: p
      ? profileSchema.parse(p)
      : {
          firstName: '',
          lastName: '',
          email: '',
          phone: '',
          image: '',
          gender: '',
          birth: '',
          language: s.language,
          source: sources[0],
          type: 'Individual',
          tags: '',
          groups: s.defaultGroup ? [s.defaultGroup] : [],
          status: 'Active',
          emailCheck: s.requireEmail ? 'Pending' : 'Unverified',
          phoneCheck: s.requirePhone ? 'Pending' : 'Unverified',
          payment: 'UPI',
          channel: 'Email',
          sms: s.sms,
          emailAlerts: s.emailAlerts,
          consent: s.consent,
          marketing: false,
        },
  });
  const previous = record?.addresses.find((a) => a.defaultShipping);
  const [address, set] = useState(previous ?? emptyAddress),
    [include, toggle] = useState(false),
    [problem, fail] = useState('');
  const editor = useEditor(isDirty || include),
    image = watch('image');
  function field(k: keyof Profile, options?: readonly string[]) {
    return (
      <label key={k}>
        {label(k)}
        {options ? (
          <select {...register(k)}>
            {options.map((x) => (
              <option key={x} value={x}>
                {x || 'Unspecified'}
              </option>
            ))}
          </select>
        ) : (
          <input
            {...register(k)}
            type={k === 'birth' ? 'date' : k === 'email' ? 'email' : k === 'phone' ? 'tel' : 'text'}
          />
        )}
        {errors[k] && <small role="alert">{errors[k].message}</small>}
      </label>
    );
  }
  return (
    <Page
      title={p ? 'Edit customer' : 'Add customer'}
      description="Use fictional contact information. No messages will be sent."
    >
      {editor.warning}
      <form
        className="cu"
        onSubmit={handleSubmit((data) => {
          if (s.requireBirth && !data.birth) return setError('birth', { message: 'Required' });
          if (s.requireGender && !data.gender) return setError('gender', { message: 'Required' });
          if (include) {
            const v = addressSchema.safeParse(address);
            if (!v.success)
              return fail(v.error.issues.map((i) => i.path.join('.') + ' ' + i.message).join(', '));
          }
          editor.submit(
            { action: 'profile', id: p?.id ?? '', data, address: include ? address : undefined },
            'list/',
          );
        })}
      >
        <Panel title="Personal information">
          <div className="cu-line">
            {image && <Photo large row={{ id: 'image', image, values: { Customer: 'Profile' } }} />}
            <label>
              Profile image · JPEG, PNG or WebP up to 250 KB
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  if (
                    file.size > 256000 ||
                    !['image/png', 'image/jpeg', 'image/webp'].includes(file.type)
                  )
                    return setError('image', { message: 'Invalid file type or size' });
                  const reader = new FileReader();
                  reader.onload = () => {
                    const im = new Image();
                    im.onload = () =>
                      setValue('image', String(reader.result), {
                        shouldDirty: true,
                        shouldValidate: true,
                      });
                    im.onerror = () => setError('image', { message: 'Invalid image' });
                    im.src = String(reader.result);
                  };
                  reader.readAsDataURL(file);
                }}
              />
            </label>
            {image && (
              <Button variant="ghost" onClick={() => setValue('image', '', { shouldDirty: true })}>
                Remove
              </Button>
            )}
            {errors.image && <small role="alert">{errors.image.message}</small>}
          </div>
          <div className="cu-fields">
            {field('firstName')}
            {field('lastName')}
            {field('email')}
            {field('phone')}
            {field('birth')}
            {field('gender', ['', 'Female', 'Male', 'Other', 'Prefer not to say'])}
            {field('language')}
          </div>
        </Panel>
        <Panel title="Account and classification">
          <div className="cu-fields">
            {field('type', ['Individual', 'Wholesale', 'Corporate'])}
            {field('status', p ? [p.status] : ['Active', 'Inactive'])}
            {field('source', Array.from(new Set([...sources, p?.source ?? sources[0]])))}
            {field('tags')}
            {field('emailCheck', checks)}
            {field('phoneCheck', checks)}
          </div>
          <h2>Customer groups</h2>
          <div className="cu-line">
            {c.groups
              .filter((g) => g.active || p?.groups.includes(g.id))
              .map((g) => (
                <label className="cu-check" key={g.id}>
                  <input type="checkbox" value={g.id} {...register('groups')} />
                  {g.name}
                </label>
              ))}
          </div>
        </Panel>
        <Panel title="Address">
          <label className="cu-check">
            <input type="checkbox" checked={include} onChange={(e) => toggle(e.target.checked)} />
            {previous ? 'Edit default shipping address' : 'Include a saved address'}
          </label>
          {include && <AddressFields value={address} set={set} />}{' '}
          {include && problem && <p role="alert">{problem}</p>}
        </Panel>
        <Panel title="Communication and payment">
          <div className="cu-fields">
            {field('channel', ['Email', 'SMS', 'Phone'])}
            {field('payment', ['UPI', 'Card', 'Net banking', 'Cash on delivery', 'Wallet'])}
            {(['emailAlerts', 'sms', 'consent', 'marketing'] as const).map((k, i) => (
              <label className="cu-check" key={k}>
                <input type="checkbox" {...register(k)} />
                {
                  [
                    'Email notifications',
                    'SMS notifications',
                    'Promotional consent',
                    'Marketing subscription',
                  ][i]
                }
              </label>
            ))}
          </div>
          {errors.marketing && <p role="alert">{errors.marketing.message}</p>}
        </Panel>
        <div className="cu-line">
          <Go to={p ? 'list/' + p.id : 'list'}>Cancel</Go>
          <Button type="submit" disabled={editor.pending}>
            {editor.pending ? 'Saving…' : p ? 'Save changes' : 'Save customer'}
          </Button>
        </div>
      </form>
    </Page>
  );
}
