import { Upload, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { Controller, useFormContext } from 'react-hook-form';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { persistProductImage } from '@/modules/admin/products/utils/product-media';
import { Modal } from '../../../customers/shared/UI';
import { useCmsConfig, useCmsList, useSend } from '../services/cms-service';
import type { Config, MediaAsset, Settings } from '../types/domain';
import { Thumb } from './Thumb';

const readUrl = (file: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new Error('The file could not be read.'));
    r.readAsDataURL(file);
  });
/** Width, height and duration are read in the browser, so the record never guesses them. */
function measure(file: File, url: string) {
  return new Promise<{ width: number; height: number; duration: number }>((resolve) => {
    if (file.type.startsWith('image/')) {
      const img = new Image();
      img.onload = () =>
        resolve({ width: img.naturalWidth, height: img.naturalHeight, duration: 0 });
      img.onerror = () => resolve({ width: 0, height: 0, duration: 0 });
      img.src = url;
    } else if (file.type.startsWith('video/')) {
      const v = document.createElement('video');
      v.preload = 'metadata';
      v.onloadedmetadata = () =>
        resolve({ width: v.videoWidth, height: v.videoHeight, duration: Math.round(v.duration) });
      v.onerror = () => resolve({ width: 0, height: 0, duration: 0 });
      v.src = url;
    } else resolve({ width: 0, height: 0, duration: 0 });
  });
}
export function useUpload() {
  const send = useSend(true);
  const [busy, setBusy] = useState(false);
  async function upload(files: File[], settings: Settings, folderId = '', alt = '') {
    const made: string[] = [];
    if (files.length > settings.maxAttachments) {
      toast.error('Upload at most ' + settings.maxAttachments + ' files at a time.');
      return made;
    }
    setBusy(true);
    try {
      for (const file of files) {
        if (!settings.allowedTypes.includes(file.type)) {
          toast.error(file.name + ': this file type is not allowed.');
          continue;
        }
        const limit =
          (file.type.startsWith('video/') ? settings.maxVideoMb : settings.maxImageMb) * 1_048_576;
        if (file.size > limit) {
          toast.error(file.name + ' is larger than ' + Math.round(limit / 1_048_576) + ' MB.');
          continue;
        }
        try {
          const url = await readUrl(file);
          const size = await measure(file, url);
          const ref = await persistProductImage(url);
          const r = await send.mutateAsync({
            action: 'mediaCreate',
            data: {
              name: file.name,
              mime: file.type,
              size: file.size,
              ...size,
              ref,
              alt,
              folderId,
              tags: [],
            },
          });
          made.push(r.id);
        } catch (e) {
          // The browser store can run out of room. Say so plainly.
          const quota = e instanceof DOMException && e.name === 'QuotaExceededError';
          toast.error(
            file.name +
              ': ' +
              (quota
                ? 'the browser storage is full. Delete unused media and try again.'
                : e instanceof Error
                  ? e.message
                  : 'upload failed.'),
          );
        }
      }
    } finally {
      setBusy(false);
    }
    if (made.length) toast.success(made.length + ' file(s) uploaded');
    return made;
  }
  return { upload, busy };
}
export function Dropzone({
  settings,
  folderId,
  onDone,
}: {
  settings: Settings;
  folderId?: string;
  onDone?: (ids: string[]) => void;
}) {
  const { upload, busy } = useUpload();
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const take = async (files: FileList | null) => {
    if (files?.length) onDone?.(await upload([...files], settings, folderId));
  };
  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        void take(e.dataTransfer.files);
      }}
      style={{
        border: '2px dashed ' + (over ? 'var(--primary)' : 'var(--border-strong)'),
        borderRadius: 12,
        padding: 18,
        textAlign: 'center',
      }}
    >
      <Upload aria-hidden="true" style={{ margin: '0 auto' }} />
      <p>Drag files here, or</p>
      <Button
        type="button"
        variant="outline"
        disabled={busy}
        onClick={() => input.current?.click()}
      >
        {busy ? 'Uploading…' : 'Choose files'}
      </Button>
      <input
        ref={input}
        hidden
        type="file"
        multiple
        accept={settings.allowedTypes.join(',')}
        onChange={(e) => {
          void take(e.target.files);
          e.target.value = '';
        }}
      />
      <p style={{ fontSize: 12 }}>
        Allowed: {settings.allowedTypes.map((t) => t.split('/')[1]).join(', ')}. Images up to{' '}
        {settings.maxImageMb} MB, videos up to {settings.maxVideoMb} MB.
      </p>
    </div>
  );
}
/** Pick from uploads or from existing catalogue images. The selection is a media id or a catalogue path. */
export function MediaPicker({
  close,
  done,
  multiple = false,
  types = ['Image'],
  selected = [],
}: {
  close: () => void;
  done: (values: string[]) => void;
  multiple?: boolean;
  types?: MediaAsset['type'][];
  selected?: string[];
}) {
  const config = useCmsConfig();
  const [source, setSource] = useState<'Upload' | 'Catalog'>('Upload');
  const [search, find] = useState('');
  const [type, setType] = useState(types.length === 1 ? types[0] : '');
  const [page, setPage] = useState(1);
  const [picked, pick] = useState<string[]>(selected);
  const q = useCmsList('media', { source, search, type, page: String(page), view: 'Grid' });
  const refs = new Map(
    (q.data?.rows ?? []).map((r) => [r.id, source === 'Upload' ? r.id : String(r.context?.ref)]),
  );
  const toggle = (value: string) =>
    pick(
      multiple
        ? picked.includes(value)
          ? picked.filter((x) => x !== value)
          : [...picked, value]
        : [value],
    );
  return (
    <Modal title="Choose media" close={close}>
      <div className="cu-line" role="tablist" aria-label="Media source">
        {(['Upload', 'Catalog'] as const).map((s) => (
          <Button
            key={s}
            type="button"
            role="tab"
            aria-selected={source === s}
            size="sm"
            variant={source === s ? 'default' : 'outline'}
            onClick={() => {
              setSource(s);
              setPage(1);
            }}
          >
            {s === 'Upload' ? 'Media library' : 'Catalogue images'}
          </Button>
        ))}
        <label className="cu-search">
          Search
          <input
            type="search"
            value={search}
            onChange={(e) => {
              find(e.target.value);
              setPage(1);
            }}
          />
        </label>
        {types.length > 1 && (
          <label>
            Type
            <select value={type} onChange={(e) => setType(e.target.value as MediaAsset['type'])}>
              <option value="">All</option>
              {types.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
        )}
      </div>
      {source === 'Upload' && config.data && (
        <Dropzone
          settings={config.data.settings}
          onDone={(ids) => {
            if (ids.length) pick(multiple ? [...picked, ...ids] : [ids[0]]);
          }}
        />
      )}
      {q.isLoading && <p>Loading media…</p>}
      {q.error && <p role="alert">{q.error.message}</p>}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(110px, 1fr))',
          gap: 10,
          maxHeight: 320,
          overflow: 'auto',
        }}
      >
        {(q.data?.rows ?? []).map((r) => {
          const value = refs.get(r.id)!;
          return (
            <button
              key={r.id}
              type="button"
              aria-pressed={picked.includes(value)}
              onClick={() => toggle(value)}
              style={{
                border:
                  '2px solid ' + (picked.includes(value) ? 'var(--primary)' : 'var(--border)'),
                borderRadius: 10,
                padding: 4,
                textAlign: 'left',
              }}
            >
              {r.context?.type === 'Image' ? (
                <Thumb value={String(r.context.ref)} size={96} alt={String(r.context.alt)} />
              ) : (
                <div style={{ width: 96, height: 96, display: 'grid', placeItems: 'center' }}>
                  {String(r.context?.type)}
                </div>
              )}
              <div
                style={{
                  fontSize: 11,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {String(r.values.Media)}
              </div>
            </button>
          );
        })}
        {q.data && !q.data.rows.length && (
          <p>No media matches. Upload a file or change the search.</p>
        )}
      </div>
      <div className="cu-line">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={page <= 1}
          onClick={() => setPage(page - 1)}
        >
          Previous
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={!q.data || page * 24 >= q.data.total}
          onClick={() => setPage(page + 1)}
        >
          Next
        </Button>
        <span>{picked.length} selected</span>
        <Button
          type="button"
          disabled={!picked.length}
          onClick={() => {
            done(picked);
            close();
          }}
        >
          Confirm selection
        </Button>
        <Button type="button" variant="outline" onClick={close}>
          Cancel
        </Button>
      </div>
    </Modal>
  );
}
/** One image field with a thumbnail. Used by banners, sliders, pages, articles, the footer and SEO. */
export function MediaField({
  name,
  label,
  note,
  types = ['Image'],
}: {
  name: string;
  label: string;
  note?: string;
  types?: MediaAsset['type'][];
}) {
  const { control } = useFormContext();
  const [open, show] = useState(false);
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => {
        const value = (field.value as string) ?? '';
        return (
          <div className="grid gap-2">
            <strong style={{ fontSize: 13 }}>{label}</strong>
            <div className="cu-line">
              {value ? <Thumb value={value} size={72} /> : <span>No image selected</span>}
              <Button type="button" variant="outline" onClick={() => show(true)}>
                {value ? 'Replace' : 'Choose'}
              </Button>
              {value && (
                <Button type="button" variant="ghost" onClick={() => field.onChange('')}>
                  <X /> Remove
                </Button>
              )}
            </div>
            {note && <small>{note}</small>}
            {fieldState.error && <small role="alert">{fieldState.error.message}</small>}
            {open && (
              <MediaPicker
                types={types}
                close={() => show(false)}
                done={([v]) => field.onChange(v)}
                selected={value ? [value] : []}
              />
            )}
          </div>
        );
      }}
    />
  );
}
export function mediaName(config: Config | undefined, ref: string) {
  return config?.media.find((m) => m.id === ref)?.displayName ?? ref;
}
