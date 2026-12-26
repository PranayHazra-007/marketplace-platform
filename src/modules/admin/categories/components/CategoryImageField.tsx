import { ImagePlus, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { categoryImageTypes } from '../constants';
import type { CategoryIcon } from '../types';
import { prepareCategoryImage } from '../utils/media';
import { CategoryMedia } from './CategoryMedia';

export function CategoryImageField({
  value,
  icon,
  preparing,
  onPreparing,
  onChange,
}: {
  value: string | null;
  icon: CategoryIcon;
  preparing: boolean;
  onPreparing: (value: boolean) => void;
  onChange: (value: string | null) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState('');
  const [error, setError] = useState('');

  async function select(file?: File) {
    if (!file) return;
    onPreparing(true);
    setError('');
    try {
      onChange(await prepareCategoryImage(file));
      setFileName(file.name);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Unable to prepare this image.');
    } finally {
      onPreparing(false);
    }
  }

  return (
    <div className="category-image-field">
      <CategoryMedia icon={icon} image={value} className="category-image-preview" />
      <div>
        <input
          type="file"
          ref={input}
          hidden
          accept={categoryImageTypes.join(',')}
          aria-label="Category image file"
          onChange={(event) => {
            void select(event.currentTarget.files?.[0]);
            event.currentTarget.value = '';
          }}
        />
        <div className="category-inline-actions">
          <Button variant="outline" disabled={preparing} onClick={() => input.current?.click()}>
            <ImagePlus /> {preparing ? 'Preparing…' : value ? 'Replace image' : 'Upload image'}
          </Button>
          {value && (
            <Button
              variant="ghost"
              disabled={preparing}
              onClick={() => {
                onChange(null);
                setError('');
                setFileName('');
              }}
            >
              <Trash2 /> Remove image
            </Button>
          )}
        </div>
        <p className="category-field-hint">{fileName || 'JPG, PNG or WebP, up to 5 MB.'}</p>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
