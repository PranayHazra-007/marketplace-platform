import { useEffect, useState, type ComponentProps, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ImageOff } from 'lucide-react';
import { DialogPanel } from '@/components/ui/dialog';
import { ProductImage } from '../../products/components/ProductImage';
import { resolveProductImage } from '../../products/utils/product-media';
import { Go as PlainGo } from '../../payments/shared/UI';
import { root, type ReviewMedia, type Summary } from './domain';

export function Go({ to, ...props }: ComponentProps<typeof PlainGo>) {
  return <PlainGo to={to.startsWith('/') ? to : root + to} {...props} />;
}
/** Filters from the address bar, so links can open a filtered list. */
export const useStart = () => {
  const [params] = useSearchParams();
  return { key: params.toString(), initial: Object.fromEntries(params) };
};

/** Accessible star rating. Stars are decoration. The text carries the value. */
export function Stars({ value, label }: { value: number | null; label?: string }) {
  if (value === null) return <span>No ratings yet</span>;
  const full = Math.round(value);
  return (
    <span
      className="inline-flex items-center gap-1"
      role="img"
      aria-label={(label ? label + ': ' : '') + value + ' out of 5 stars'}
    >
      <span
        aria-hidden="true"
        style={{ color: 'var(--tone-amber-ink, #b45309)', letterSpacing: 1 }}
      >
        {'★'.repeat(full) + '☆'.repeat(5 - full)}
      </span>
      <strong>{value}</strong>
    </span>
  );
}
/** Average, count and one bar for each star. */
export function RatingBars({ summary, precision = 1 }: { summary: Summary; precision?: number }) {
  if (!summary.count)
    return <p>No ratings yet. A rating needs at least one approved and published review.</p>;
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-baseline gap-2">
        <strong style={{ fontSize: 28 }}>{summary.rounded?.toFixed(precision)}</strong>
        <Stars value={summary.rounded} />
        <span>
          {summary.count} {summary.count === 1 ? 'review' : 'reviews'}
        </span>
      </div>
      {([5, 4, 3, 2, 1] as const).map((n) => (
        <div
          key={n}
          className="grid items-center gap-2"
          style={{ gridTemplateColumns: '48px 1fr 88px' }}
        >
          <span>{n} star</span>
          <div
            role="progressbar"
            aria-label={n + ' star share'}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={summary.percent[n]}
            style={{ height: 8, borderRadius: 4, background: 'var(--muted)', overflow: 'hidden' }}
          >
            <div
              style={{
                width: summary.percent[n] + '%',
                height: '100%',
                background: 'var(--primary)',
              }}
            />
          </div>
          <span>
            {summary.distribution[n]} · {summary.percent[n]}%
          </span>
        </div>
      ))}
    </div>
  );
}

/** One customer picture or video, with a preview. A missing file shows a placeholder. */
export function MediaThumb({
  media,
  large = false,
}: {
  media: Pick<ReviewMedia, 'ref' | 'name' | 'type' | 'mime' | 'description'>;
  large?: boolean;
}) {
  const [open, set] = useState(false);
  const video = media.type === 'Review Video';
  const [src, source] = useState('');
  const [failed, fail] = useState(false);
  useEffect(() => {
    let active = true;
    let url = '';
    resolveProductImage(media.ref)
      .then((v) => {
        url = v.startsWith('blob:') ? v : '';
        if (active) source(v);
        else if (url) URL.revokeObjectURL(url);
      })
      .catch(() => active && fail(true));
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [media.ref]);
  const missing = failed || !src;
  const body = (big: boolean) =>
    missing ? (
      <span
        className={'cu-pic cu-round'}
        role="img"
        aria-label={media.name + ' is not available'}
        title="File not available"
      >
        <ImageOff size={18} />
      </span>
    ) : video ? (
      <video
        src={src}
        controls={big}
        muted={!big}
        preload="metadata"
        className={big ? 'cu-big' : 'cu-pic'}
        aria-label={media.name}
        onError={() => fail(true)}
      />
    ) : (
      <img
        src={src}
        alt={media.description || media.name}
        className={big ? 'cu-big' : 'cu-pic'}
        onError={() => fail(true)}
      />
    );
  return (
    <>
      <button
        type="button"
        className={large ? 'cu-large' : ''}
        aria-label={'Preview ' + media.name}
        onClick={() => set(true)}
      >
        {body(false)}
      </button>
      <DialogPanel
        open={open}
        onOpenChange={set}
        title={media.name}
        description={media.type + (media.description ? ' · ' + media.description : '')}
      >
        {body(true)}
      </DialogPanel>
    </>
  );
}
export { ProductImage };

/** Like the shared Facts list, but values can be stars, badges or links. */
export function Facts({ data }: { data: Record<string, ReactNode> }) {
  return (
    <dl className="cu-fields">
      {Object.entries(data).map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd style={{ overflowWrap: 'anywhere' }}>
            {v === '' || v === null || v === undefined ? '—' : v}
          </dd>
        </div>
      ))}
    </dl>
  );
}
