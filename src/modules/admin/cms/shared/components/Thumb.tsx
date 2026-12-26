import { useCmsConfig } from '../services/cms-service';
import { Img } from '../renderers/parts';
import { AdminRender } from './Preview';

/** A small image from a media id or a catalogue path. Missing files show a label, never a broken icon. */
export function Thumb({
  value,
  size = 56,
  alt = '',
}: {
  value: string;
  size?: number;
  alt?: string;
}) {
  const { data } = useCmsConfig();
  const ref = value.startsWith('med-')
    ? (data?.media.find((m) => m.id === value)?.ref ?? '')
    : value;
  return (
    <AdminRender>
      <Img
        src={ref}
        alt={alt}
        style={{ width: size, height: size, borderRadius: 8, flex: 'none' }}
      />
    </AdminRender>
  );
}
