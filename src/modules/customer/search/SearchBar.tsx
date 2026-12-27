import { useState, useId, useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import * as Dialog from '@radix-ui/react-dialog';
import {
  ArrowLeft,
  ArrowUpRight,
  Clock3,
  Search,
  X,
  LoaderCircle,
  Tag,
  LayoutGrid,
} from 'lucide-react';
import type { Config } from '../types';
import { ProductImage } from '../components/cards';
import { priceRange } from '../utils';
import { useDebounced } from '../catalog/service';
import { useCustomer } from '../stores/customer';
import { historyFor, saveHistory } from './history';
import { clean, normalize, settings, type Suggestion } from './model';
import { useSuggestions, useSubmitSearch } from './service';
import HighlightedText from './HighlightedText';
import './search.css';
function Row({ item, config, query }: { item: Suggestion; config: Config; query: string }) {
  const p = item.product;
  return (
    <>
      {p ? (
        <ProductImage {...p} />
      ) : item.image ? (
        <img src={item.image} alt="" />
      ) : item.group === 'Recent' ? (
        <Clock3 />
      ) : item.group === 'Brands' ? (
        <Tag />
      ) : item.group === 'Categories' ? (
        <LayoutGrid />
      ) : (
        <Search />
      )}
      <span>
        <HighlightedText text={item.label} query={query} />
        {p ? (
          <small>
            {p.brand} · {priceRange(p.min, p.max, config)}
            {p.rating !== null ? ' · ' + p.rating + ' ★' : ''} ·{' '}
            {p.available ? 'In stock' : 'Unavailable'}
          </small>
        ) : (
          item.context && <small>{item.context}</small>
        )}
      </span>
      <ArrowUpRight />
    </>
  );
}
function Box({
  initial,
  config,
  mobile = false,
  close,
}: {
  initial: string;
  config: Config;
  mobile?: boolean;
  close?: () => void;
}) {
  const [value, change] = useState(initial),
    [open, toggle] = useState(mobile),
    [active, select] = useState(-1);
  const id = useId(),
    root = useRef<HTMLDivElement>(null),
    input = useRef<HTMLInputElement>(null);
  const customer = useCustomer((s) => s.session?.id);
  const initialized = useCustomer((s) => s.initialized);
  const [history, setHistory] = useState(() => historyFor(customer));
  const text = clean(value),
    needle = normalize(text),
    delayed = useDebounced(text, settings.debounce);
  const ready = needle.length >= settings.min || !text;
  const pending = text !== delayed;
  const result = useSuggestions(delayed, open && ready && !pending, mobile);
  const submit = useSubmitSearch();
  const rows: Suggestion[] =
    text || !initialized ? [] : history.map((h) => ({ label: h.term, group: 'Recent' }));
  const loading = pending || result.isFetching;
  if (ready && !loading && !result.isError) rows.push(...(result.data ?? []));
  const empty = !loading && ready && text && !result.isError && !rows.length;
  if (text && needle && !loading)
    rows.push({ group: 'Search', label: 'View all results for “' + text + '”' });
  function dismiss() {
    toggle(false);
    select(-1);
    close?.();
  }
  function pick(item?: Suggestion) {
    if (!needle && !item) return;
    submit(
      !item || item.group === 'Search' ? text : item.label,
      item?.group === 'Search' ? undefined : item,
    );
    dismiss();
  }
  useEffect(() => {
    if (!open || mobile) return;
    const outside = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) {
        toggle(false);
        select(-1);
      }
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open, mobile]);
  useEffect(() => {
    if (open && active >= 0)
      document.getElementById(id + active)?.scrollIntoView({ block: 'nearest' });
  }, [id, open, active]);
  const current = rows[active];
  return (
    <div
      className="qs-box"
      ref={root}
      onBlur={(e) => {
        if (!mobile && !e.currentTarget.contains(e.relatedTarget)) {
          toggle(false);
          select(-1);
        }
      }}
    >
      <form
        className="sf-search"
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          pick(open ? current : undefined);
        }}
      >
        <input
          ref={input}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={open ? id : undefined}
          aria-activedescendant={open && current ? id + active : undefined}
          aria-label="Search products"
          placeholder="Search products, categories and brands"
          autoComplete="off"
          enterKeyHint="search"
          maxLength={settings.max}
          value={value}
          onFocus={() => {
            setHistory(historyFor(customer));
            toggle(true);
          }}
          onClick={() => toggle(true)}
          onChange={(e) => {
            change(e.target.value);
            select(-1);
            toggle(true);
          }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return;
            if (e.key === 'Enter') {
              e.preventDefault();
              pick(open ? current : undefined);
              return;
            }
            if (e.key === 'Escape') {
              e.preventDefault();
              dismiss();
            }
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault();
              toggle(true);
              const n = rows.length;
              select(
                !n
                  ? -1
                  : e.key === 'ArrowDown'
                    ? (active + 1) % n
                    : active <= 0
                      ? n - 1
                      : active - 1,
              );
            }
          }}
        />
        {open && loading && ready && <LoaderCircle className="sf-spin" size={16} />}
        {value && (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => {
              change('');
              select(-1);
              toggle(true);
              input.current?.focus();
            }}
          >
            <X size={16} />
          </button>
        )}
        <button
          aria-label="Submit search"
          type="submit"
          disabled={!needle}
          onClick={(e) => {
            e.preventDefault();
            pick();
          }}
        >
          <Search size={19} />
        </button>
      </form>
      {open && (
        <div
          className="qs-panel"
          onMouseDown={(e) => {
            if (!(e.target as Element).closest('button')) e.preventDefault();
          }}
        >
          <p className="sr-only" role="status">
            {loading ? 'Loading suggestions' : rows.length + ' suggestions'}
          </p>
          {!ready && (
            <p>
              {needle
                ? 'Enter another character for suggestions.'
                : 'Enter a product name or keyword.'}
            </p>
          )}
          {ready && loading && <div className="qs-skeleton" aria-hidden />}
          {!loading && ready && result.isError && (
            <p role="alert">
              Suggestions unavailable. <button onClick={() => result.refetch()}>Retry</button>
            </p>
          )}
          {empty && <p>No matching suggestions. Try another spelling.</p>}
          {initialized && !!history.length && !text && (
            <button
              className="qs-clear"
              onClick={() => {
                setHistory(saveHistory(customer));
                select(-1);
                input.current?.focus();
              }}
            >
              Clear history
            </button>
          )}
          <div id={id} role="listbox" aria-label="Search suggestions">
            {rows.map((item, i) => (
              <div key={item.group + i} role="presentation">
                {rows[i - 1]?.group !== item.group && <h3 role="presentation">{item.group}</h3>}
                <div className="qs-line" role="presentation">
                  <div
                    id={id + i}
                    role="option"
                    aria-selected={active === i}
                    onClick={() => pick(item)}
                  >
                    <Row item={item} config={config} query={text} />
                  </div>
                  {item.group === 'Recent' && (
                    <button
                      aria-label={'Remove ' + item.label}
                      onClick={() => {
                        setHistory(saveHistory(customer, undefined, normalize(item.label)));
                        select(-1);
                        input.current?.focus();
                      }}
                    >
                      <X size={15} />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
export default function SearchBar({ config }: { config: Config }) {
  const location = useLocation(),
    session = useCustomer((s) => s.session);
  const initial =
    location.pathname === '/search'
      ? clean(new URLSearchParams(location.search).get('q') || '')
      : '';
  const [open, set] = useState(false);
  useEffect(() => {
    const m = matchMedia('(max-width:760px)');
    const reset = () => set(false);
    m.addEventListener('change', reset);
    return () => m.removeEventListener('change', reset);
  }, []);
  return (
    <div className="qs-wrap" key={session?.id || 'guest'}>
      <Box config={config} initial={initial} />
      <Dialog.Root open={open} onOpenChange={set}>
        <Dialog.Trigger asChild>
          <button className="qs-trigger">
            <Search size={18} />
            <span>{initial || 'Search products and brands'}</span>
          </button>
        </Dialog.Trigger>
        <Dialog.Portal>
          <Dialog.Overlay className="sf-overlay" />
          <Dialog.Content
            onOpenAutoFocus={(e) => {
              e.preventDefault();
              (e.currentTarget as HTMLElement)?.querySelector('input')?.focus();
            }}
            aria-describedby={undefined}
            className="sf qs-mobile"
          >
            <Dialog.Title className="sr-only">Product search</Dialog.Title>
            <Dialog.Close aria-label="Back to shopping">
              <ArrowLeft size={20} />
            </Dialog.Close>
            <Box mobile close={() => set(false)} initial={initial} config={config} />
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
