import { Copy, Search, X } from 'lucide-react';
import { useEffect, useState, type ComponentProps, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Panel, Photo } from '../../customers/shared/UI';
import { money } from '../../orders/shared/domain';
import { Go as PlainGo } from '../../payments/shared/UI';
import { root, type Applied, type FundingSource, type Rejection } from './domain';
import { copy } from './copy';

export { Checks, Tabs } from '../../shipping/shared/UI';
export function Go({ to, ...props }: ComponentProps<typeof PlainGo>) {
  return <PlainGo to={to.startsWith('/') ? to : root + to} {...props} />;
}
export function CopyCode({ code }: { code: string }) {
  if (!code) return <span>Automatic</span>;
  return (
    <span className="cu-cell">
      <strong>{code}</strong>
      <Button
        variant="ghost"
        size="icon"
        aria-label={'Copy code ' + code}
        onClick={() => void copy(code)}
      >
        <Copy />
      </Button>
    </span>
  );
}
/** Share of a limit that is used. A native progress bar keeps the label for screen readers. */
export function Meter({ value, label }: { value: number | null; label: string }) {
  if (value === null) return <span>No limit</span>;
  return (
    <span className="cu-cell">
      <progress className="cu-bar" max={100} value={Math.min(100, value)} aria-label={label} />
      <span>{value}%</span>
    </span>
  );
}
/** Counts down to a real timestamp, so a paused browser tab shows the right time on return. */
export function Countdown({
  to,
  from,
  prefix = 'Ends in',
}: {
  to: string;
  from?: string;
  prefix?: string;
}) {
  const [at, set] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => set(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const start = from ? Date.parse(from) : 0;
  const target = start > at ? start : Date.parse(to);
  const left = Math.max(0, Math.floor((target - at) / 1000));
  const [d, h, m, s] = [86400, 3600, 60, 1].map(
    (u, i) => Math.floor(left / u) % (i ? [0, 24, 60, 60][i] : Infinity),
  );
  return (
    <time dateTime={new Date(target).toISOString()}>
      {left
        ? (start > at ? 'Starts in ' : prefix + ' ') +
          [d && d + 'd', (d || h) && h + 'h', m + 'm', !d && s + 's'].filter(Boolean).join(' ')
        : 'Ended'}
    </time>
  );
}
export const Funding = ({ source }: { source: FundingSource }) => <StatusBadge status={source} />;

export type Choice = { id: string; name: string; detail?: string; image?: string; index?: number };
/** Searchable multiple choice. It shows the chosen items first, so a long list stays usable. */
export function Picker({
  title,
  options,
  value,
  set,
  note,
  limit = 1,
  error,
}: {
  title: string;
  options: Choice[];
  value: string[];
  set: (ids: string[]) => void;
  note?: string;
  limit?: number;
  error?: string;
}) {
  const [term, find] = useState('');
  const [open, show] = useState(false);
  const chosen = options.filter((o) => value.includes(o.id));
  const missing = value.filter((id) => !options.some((o) => o.id === id));
  const found = options
    .filter(
      (o) =>
        !value.includes(o.id) &&
        (o.name + ' ' + (o.detail ?? '')).toLowerCase().includes(term.toLowerCase()),
    )
    .slice(0, 8);
  const toggle = (id: string) =>
    set(value.includes(id) ? value.filter((x) => x !== id) : [...value, id]);
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-1 text-sm font-semibold">{title}</legend>
      <div className="cu-line">
        {chosen.map((o) => (
          <span className="cu-check" key={o.id}>
            {o.index !== undefined && (
              <Photo
                row={{ id: o.id, image: o.image, index: o.index, values: { Product: o.name } }}
              />
            )}
            {o.name}
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={'Remove ' + o.name}
              onClick={() => toggle(o.id)}
            >
              <X />
            </Button>
          </span>
        ))}
        {missing.map((id) => (
          <span className="cu-check" key={id}>
            {id} (no longer exists)
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={'Remove ' + id}
              onClick={() => toggle(id)}
            >
              <X />
            </Button>
          </span>
        ))}
        {!value.length && <span>{note ?? 'Nothing selected. Everything qualifies.'}</span>}
      </div>
      {(limit === 0 || value.length < limit || limit === 1) && (
        <>
          <label className="cu-search">
            <span className="cu-cell">
              <Search size={14} aria-hidden="true" /> Find {title.toLowerCase()}
            </span>
            <input
              type="search"
              value={term}
              onFocus={() => show(true)}
              onChange={(e) => {
                find(e.target.value);
                show(true);
              }}
            />
          </label>
          {open && (
            <ul className="cu-scroll" role="listbox" aria-label={title + ' results'}>
              {found.map((o) => (
                <li key={o.id}>
                  <button
                    type="button"
                    className="cu-link w-full p-2 text-left"
                    onClick={() => {
                      set(limit === 1 ? [o.id] : [...value, o.id]);
                      find('');
                      show(false);
                    }}
                  >
                    {o.name}
                    {o.detail && <small> · {o.detail}</small>}
                  </button>
                </li>
              ))}
              {!found.length && <li className="p-2">No match.</li>}
            </ul>
          )}
        </>
      )}
      {error && <small role="alert">{error}</small>}
    </fieldset>
  );
}

export function AppliedList({ applied, rejected }: { applied: Applied[]; rejected: Rejection[] }) {
  return (
    <>
      {applied.map((a) => (
        <div className="cu-line justify-between" key={a.promotionId}>
          <span>
            <strong>{a.code || a.name}</strong> · {a.type} · {a.level}
            {a.code && <small> · {a.name}</small>}
          </span>
          <span>
            −{money(a.discount + a.shipping)} · platform {money(a.platform)} · seller{' '}
            {money(a.seller)}
          </span>
        </div>
      ))}
      {!applied.length && <p>No promotion applies.</p>}
      {rejected.map((r) => (
        <p key={r.promotionId + r.code + r.reason} role="status">
          <strong>{r.code || r.name}</strong> was not applied. {r.reason}
        </p>
      ))}
    </>
  );
}
export function Block({ title, children }: { title: string; children: ReactNode }) {
  return <Panel title={title}>{children}</Panel>;
}
