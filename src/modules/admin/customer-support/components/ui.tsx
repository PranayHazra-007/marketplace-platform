import { useId, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { persistProductImage } from '@/modules/admin/products/utils/product-media';
import { prepareImageUpload } from '@/lib/image-upload';
import { Photo } from '../../customers/shared/UI';
import { root } from '../constants';
import type { SupportSettings, TicketAttachment } from '../types';

export function Go({
  to,
  children,
  primary,
}: {
  to: string;
  children: ReactNode;
  primary?: boolean;
}) {
  return (
    <Button variant={primary ? 'default' : 'outline'} asChild>
      <Link to={to.startsWith('/') ? to : root + to}>{children}</Link>
    </Button>
  );
}

/** A native searchable selector. Only the best 50 matches are rendered. */
export function Picker({
  title,
  value,
  set,
  options,
  error,
}: {
  title: string;
  value: string;
  set: (id: string) => void;
  options: { id: string; name: string }[];
  error?: string;
}) {
  const id = useId();
  const chosen = options.find((o) => o.id === value);
  const term = value.toLowerCase();
  const shown = options
    .filter((o) => (o.id + ' ' + o.name).toLowerCase().includes(term))
    .slice(0, 50);
  return (
    <label>
      {title}
      <input
        list={id}
        value={value}
        placeholder="Type a name or reference"
        aria-invalid={Boolean(error)}
        onChange={(e) => set(e.target.value)}
      />
      <datalist id={id}>
        {shown.map((o) => (
          <option key={o.id} value={o.id}>
            {o.name}
          </option>
        ))}
      </datalist>
      {chosen && <small>{chosen.name}</small>}
      {error && <span role="alert">{error}</span>}
    </label>
  );
}

export function AttachmentList({
  files,
  remove,
}: {
  files: TicketAttachment[];
  remove?: (id: string) => void;
}) {
  if (!files.length) return null;
  return (
    <ul className="cu-line">
      {files.map((f) => (
        <li key={f.id} className="cu-cell">
          {f.ref ? (
            <Photo row={{ id: f.id, image: f.ref, index: 0, values: { Product: f.name } }} />
          ) : null}
          <span>
            {f.name}
            <br />
            <small>
              {Math.ceil(f.size / 1024)} KB{f.ref ? '' : ' · mock file, no preview'}
            </small>
          </span>
          {remove && (
            <Button type="button" variant="ghost" size="sm" onClick={() => remove(f.id)}>
              Remove
            </Button>
          )}
        </li>
      ))}
    </ul>
  );
}

/** Images are kept in browser media storage. Other files keep only their name and size. */
export function AttachmentInput({
  value,
  set,
  rules,
}: {
  value: TicketAttachment[];
  set: (files: TicketAttachment[]) => void;
  rules: SupportSettings;
}) {
  async function add(files: File[]) {
    const added: TicketAttachment[] = [];
    for (const file of files) {
      try {
        if (value.length + added.length >= rules.maxAttachments)
          throw new Error(`Attach at most ${rules.maxAttachments} files.`);
        const type = rules.allowedTypes.find((t) => t === file.type);
        if (!type) throw new Error('This file type is not allowed.');
        if (file.size > rules.maxAttachmentMb * 1024 * 1024)
          throw new Error(`The limit is ${rules.maxAttachmentMb} MB.`);
        const ref = type.startsWith('image/')
          ? await persistProductImage(await prepareImageUpload(file))
          : '';
        added.push({ id: crypto.randomUUID(), name: file.name, type, size: file.size, ref });
      } catch (e) {
        toast.error(file.name + ': ' + (e instanceof Error ? e.message : 'could not be read'));
      }
    }
    set([...value, ...added]);
  }
  return (
    <div className="cu">
      <label>
        Attachments (up to {rules.maxAttachments}, {rules.maxAttachmentMb} MB each)
        <input
          type="file"
          multiple
          accept={rules.allowedTypes.join(',')}
          onChange={(e) => {
            void add([...(e.target.files ?? [])]);
            e.target.value = '';
          }}
        />
      </label>
      <AttachmentList files={value} remove={(id) => set(value.filter((f) => f.id !== id))} />
    </div>
  );
}
