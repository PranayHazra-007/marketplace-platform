import { useState } from 'react';
import { X } from 'lucide-react';
import { replaceFilter, type Filters, type Facet } from './model';
import { useDebounced } from './service';
import { currency } from '../utils';
import type { Config } from '../types';
type Props = { mobile?: boolean; filters: Filters; change: (f: Filters) => void };
function Options({ group, filters, change }: Props & { group: Facet }) {
  const [search, set] = useState(''),
    [expanded, more] = useState(false),
    term = useDebounced(search.trim().toLowerCase());
  const { key, options, label } = group,
    selected = filters[key] ?? [],
    single = key === 'discount' || key === 'rating';
  const found = options.filter((o) => o.label.toLowerCase().includes(term));
  const searchable = key === 'brand' || key === 'seller';
  function branches(parent?: string): React.ReactNode {
    const list = found.filter((o) => o.parent === parent);
    return list.slice(0, searchable && !expanded ? 5 : undefined).map((o) => {
      const checked = selected.includes(o.value);
      const option = (
        <label>
          <input
            type="checkbox"
            checked={checked}
            disabled={!checked && !o.count}
            onChange={() =>
              change(
                replaceFilter(
                  filters,
                  key,
                  checked
                    ? selected.filter((x) => x !== o.value)
                    : single
                      ? [o.value]
                      : [...selected, o.value],
                ),
              )
            }
          />
          {o.hex && <i style={{ backgroundColor: o.hex }} />}
          <span>{o.label}</span>
          <small>{o.count}</small>
        </label>
      );
      return (
        <div key={o.value}>
          {key === 'category' && found.some((x) => x.parent === o.value) ? (
            <div className="cat-branch">
              {option}
              <details open>
                <summary>Subcategories of {o.label}</summary>
                {branches(o.value)}
              </details>
            </div>
          ) : (
            option
          )}
        </div>
      );
    });
  }
  return (
    <>
      {searchable && (
        <input
          type="search"
          aria-label={'Find ' + label}
          placeholder={'Find ' + label.toLowerCase()}
          value={search}
          onChange={(e) => set(e.target.value)}
        />
      )}
      {branches()}
      {!found.length && <p>No matches</p>}
      {searchable && found.length > 5 && (
        <button type="button" onClick={() => more(!expanded)}>
          Show {expanded ? 'less' : 'more'}
        </button>
      )}
      {selected.length > 0 && (
        <button type="button" onClick={() => change(replaceFilter(filters, key, []))}>
          Clear {label.toLowerCase()}
        </button>
      )}
    </>
  );
}
function keys(f: Facet) {
  const suffix = f.key === 'price' ? 'Price' : f.key.slice(4);
  return ['min' + suffix, 'max' + suffix];
}
function Range({
  group,
  filters,
  change,
  config,
  mobile,
}: Props & { group: Facet; config: Config }) {
  const [a, b] = keys(group),
    [min, max] = group.range!,
    price = group.key === 'price';
  const [lower, low] = useState(filters[a]?.[0] ?? ''),
    [upper, high] = useState(filters[b]?.[0] ?? '');
  const lo = mobile ? (filters[a]?.[0] ?? '') : lower,
    hi = mobile ? (filters[b]?.[0] ?? '') : upper;
  function set(i: number, value: string) {
    if (mobile) change(replaceFilter(filters, i ? b : a, value ? [value] : []));
    else (i ? high : low)(value);
  }
  const error = [lo, hi].some(
    (x) => x !== '' && !(price ? /^\d{1,11}(\.\d{1,2})?$/ : /^-?\d{1,12}(\.\d+)?$/).test(x),
  )
    ? 'Enter valid amounts.'
    : lo && hi && Number(lo) > Number(hi)
      ? 'Minimum exceeds maximum.'
      : '';
  const fmt = (v: number) =>
    price ? currency(Math.round(v * 100), config) : v + ' ' + (group.unit || '');
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!error)
          change(replaceFilter(replaceFilter(filters, a, lo ? [lo] : []), b, hi ? [hi] : []));
      }}
    >
      <small>
        {fmt(min)} – {fmt(max)}
      </small>
      <div className="cat-bounds">
        {['Minimum', 'Maximum'].map((label, i) => (
          <label key={label}>
            {label}
            <input
              inputMode="decimal"
              aria-label={label + ' ' + group.label}
              placeholder={String(i ? max : min)}
              value={i ? hi : lo}
              onChange={(e) => set(i, e.target.value)}
            />
          </label>
        ))}
      </div>
      {min < max && (
        <input
          aria-label={'Maximum ' + group.label + ' slider'}
          type="range"
          min={min}
          max={max}
          step="any"
          value={hi || max}
          onChange={(e) => set(1, String(Number(Number(e.target.value).toFixed(price ? 2 : 5))))}
        />
      )}
      {error && <p role="alert">{error}</p>}
      {!mobile && (
        <button type="submit" disabled={!!error}>
          Apply range
        </button>
      )}
    </form>
  );
}
export function Panel({ facets, config, ...props }: Props & { facets: Facet[]; config: Config }) {
  return (
    <div className="cat-panel">
      {facets.map((f) => (
        <details key={f.key} open>
          <summary>{f.label}</summary>
          {f.range ? (
            <Range
              {...props}
              key={
                props.mobile
                  ? f.key
                  : keys(f)
                      .map((k) => props.filters[k])
                      .join('|')
              }
              group={f}
              config={config}
            />
          ) : (
            <Options {...props} group={f} />
          )}
        </details>
      ))}
    </div>
  );
}
export function Chips({ filters, facets, change }: Props & { facets: Facet[] }) {
  if (!Object.keys(filters).length) return null;
  return (
    <div className="cat-chips">
      {Object.entries(filters).flatMap(([key, values]) =>
        values.map((value) => {
          const group = facets.find((f) => f.key === key || (f.range && keys(f).includes(key)));
          const name = key.endsWith('Price')
            ? '₹' + Number(value).toLocaleString('en-IN')
            : (group?.options.find((o) => o.value === value)?.label ?? value);
          const title =
            (group?.range ? (key.startsWith('min') ? 'Min ' : 'Max ') : '') +
            (group?.label ?? key) +
            ' · ' +
            name;
          return (
            <button
              key={key + '=' + value}
              aria-label={'Remove ' + title}
              onClick={() =>
                change(
                  replaceFilter(
                    filters,
                    key,
                    values.filter((v) => v !== value),
                  ),
                )
              }
            >
              {title}
              <X size={14} />
            </button>
          );
        }),
      )}
      <button onClick={() => change({})}>Clear all</button>
    </div>
  );
}
