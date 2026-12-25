import { ImagePlus, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { imageUploadTypes, prepareImageUpload } from '@/lib/image-upload';

export function BrandMediaField({
  kind,
  value,
  onChange,
  onBusy,
}: {
  kind: 'logo' | 'banner';
  value: string | null;
  onChange: (value: string | null) => void;
  onBusy: (busy: boolean) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const locked = useRef(false);
  const dragDepth = useRef(0);
  const [active, setActive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function select(files?: FileList | null) {
    if (!files?.length || locked.current) return;
    if (files.length > 1) {
      setError('Choose one image at a time.');
      return;
    }
    locked.current = true;
    setBusy(true);
    onBusy(true);
    setError('');
    try {
      onChange(await prepareImageUpload(files[0], kind === 'banner' ? 1200 : 640));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Unable to prepare the image.');
    } finally {
      locked.current = false;
      setBusy(false);
      onBusy(false);
    }
  }

  return (
    <div className="brand-media-field">
      <h3>Brand {kind}</h3>
      <div
        className={'brand-dropzone brand-dropzone-' + kind}
        data-dragging={active}
        onDragEnter={(event) => {
          if (!event.dataTransfer.types.includes('Files')) return;
          event.preventDefault();
          dragDepth.current++;
          setActive(true);
        }}
        onDragOver={(event) => {
          if (event.dataTransfer.types.includes('Files')) event.preventDefault();
        }}
        onDragLeave={() => {
          dragDepth.current = Math.max(0, dragDepth.current - 1);
          if (!dragDepth.current) setActive(false);
        }}
        onDrop={(event) => {
          event.preventDefault();
          dragDepth.current = 0;
          setActive(false);
          void select(event.dataTransfer.files);
        }}
      >
        <div className="brand-upload-preview">
          {value ? (
            <img src={value} alt={'Brand ' + kind + ' preview'} />
          ) : (
            <ImagePlus aria-hidden="true" />
          )}
        </div>
        <div className="brand-inline">
          <input
            ref={input}
            type="file"
            hidden
            aria-label={'Brand ' + kind + ' file'}
            accept={imageUploadTypes.join(',')}
            onChange={(event) => {
              void select(event.currentTarget.files);
              event.currentTarget.value = '';
            }}
          />
          <Button variant="outline" disabled={busy} onClick={() => input.current?.click()}>
            {busy ? 'Preparing…' : (value ? 'Replace ' : 'Upload ') + kind}
          </Button>
          {value && (
            <Button
              variant="ghost"
              disabled={busy}
              onClick={() => {
                onChange(null);
                setError('');
              }}
            >
              <Trash2 /> Remove {kind}
            </Button>
          )}
        </div>
        <p className="muted">Drop a JPG, PNG, or WebP file up to 5 MB.</p>
      </div>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
