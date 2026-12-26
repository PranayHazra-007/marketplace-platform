import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { Modal, Panel, Wait } from '../../../customers/shared/UI';
import { Records } from '../../../payments/shared/UI';
import { placeholders } from '../../constants';
import { useOptions, useSend, useSupport } from '../../hooks/use-support';
import { templateSchema } from '../../schemas';
import type { CannedResponse } from '../../types';
import type { z } from 'zod';

type Input = z.infer<typeof templateSchema>;
const blank: Input = {
  name: '',
  category: '',
  subject: '',
  body: '',
  visibility: 'Shared',
  active: true,
};
const sample: Record<string, string> = {
  customerName: 'Sample Customer',
  ticketId: 'TKT-000001',
  orderId: 'ORD-0001',
  agentName: 'Sample Agent',
};
const filled = (text: string) => text.replace(/\{\{(\w+)\}\}/g, (m, k: string) => sample[k] ?? m);

export function Templates() {
  const q = useSupport<CannedResponse[]>('templates');
  const [search, setSearch] = useState('');
  const [editing, edit] = useState<CannedResponse | 'new'>();
  if (!q.data) return <Wait query={q} />;
  const rows = q.data.filter((t) =>
    (t.name + t.subject + t.body).toLowerCase().includes(search.toLowerCase()),
  );
  return (
    <Panel title="Response templates">
      <div className="cu-line">
        <label className="cu-search">
          Search
          <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} />
        </label>
        <Button onClick={() => edit('new')}>New template</Button>
      </div>
      <Records
        columns={['Name', 'Category', 'Subject', 'Visibility', 'Status', 'Action']}
        rows={rows.map((t) => ({
          id: t.id,
          cells: [
            t.name,
            t.category || 'All',
            t.subject,
            t.visibility,
            t.active ? 'Active' : 'Inactive',
            <Button key="e" variant="outline" size="sm" onClick={() => edit(t)}>
              Edit and preview
            </Button>,
          ],
        }))}
        empty="No templates match."
      />
      {editing && (
        <Editor template={editing === 'new' ? undefined : editing} close={() => edit(undefined)} />
      )}
    </Panel>
  );
}

function Editor({ template, close }: { template?: CannedResponse; close: () => void }) {
  const send = useSend();
  const categories = useOptions().data?.settings.categories ?? [];
  const {
    register,
    handleSubmit,
    watch,
    reset,
    formState: { errors },
  } = useForm<Input>({ resolver: zodResolver(templateSchema), defaultValues: template ?? blank });
  const error = (key: keyof Input) =>
    errors[key] && <span role="alert">{errors[key]?.message}</span>;
  return (
    <Modal title={template ? 'Edit template' : 'New template'} close={close}>
      <form
        className="cu"
        noValidate
        onSubmit={handleSubmit((data) =>
          send.mutate({ action: 'template', id: template?.id ?? '', data }, { onSuccess: close }),
        )}
      >
        <div className="cu-fields">
          <label>
            Template name
            <input {...register('name')} />
            {error('name')}
          </label>
          <label>
            Category
            <select {...register('category')}>
              <option value="">All categories</option>
              {categories.map((c) => (
                <option key={c.name}>{c.name}</option>
              ))}
            </select>
          </label>
          <label>
            Visibility
            <select {...register('visibility')}>
              <option>Shared</option>
              <option>Private</option>
            </select>
          </label>
          <label>
            Subject
            <input {...register('subject')} />
            {error('subject')}
          </label>
        </div>
        <label>
          Message content
          <textarea rows={7} {...register('body')} />
          {error('body')}
        </label>
        <small>Placeholders: {placeholders.map((p) => `{{${p}}}`).join(' ')}</small>
        <label className="cu-check">
          <input type="checkbox" {...register('active')} />
          Active
        </label>
        <div className="rounded-md border p-3" aria-label="Template preview">
          <strong>{filled(watch('subject'))}</strong>
          <p className="whitespace-pre-wrap break-words">{filled(watch('body'))}</p>
        </div>
        {send.error && <p role="alert">{send.error.message}</p>}
        <div className="cu-line">
          <Button type="submit" disabled={send.isPending}>
            Save
          </Button>
          <Button type="button" variant="outline" onClick={() => reset()}>
            Reset
          </Button>
          <Button type="button" variant="ghost" onClick={close}>
            Cancel
          </Button>
        </div>
      </form>
    </Modal>
  );
}
