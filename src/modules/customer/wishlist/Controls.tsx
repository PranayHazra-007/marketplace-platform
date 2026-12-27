import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Grid2X2, List, Share2, Copy } from 'lucide-react';
import { ResponsiveDrawer, ConfirmationDialog } from '../components/common';
import { copy } from '../products/share';
import { initial, sorts, type Filter, type Item, type Share } from './model';
import { useWishlist } from './useWishlist';

export function Sharing({ share }: { share?: Share }) {
  const [open, set] = useState(false);
  const state = useWishlist()!;
  const path = '/wishlist/shared/' + share?.id;
  const url = typeof window !== 'undefined' ? window.location.origin + path : path;
  return (
    <ResponsiveDrawer
      title="Share wishlist"
      open={open}
      set={set}
      center
      trigger={
        <button className="wl-outline">
          <Share2 size={17} />
          {share ? 'Manage link' : 'Share'}
        </button>
      }
    >
      <div className="wl-dialog">
        <p>
          Anyone with this link can see eligible products, selected options, current prices and
          availability, including future changes. Your account and saved prices stay private.
        </p>
        <p>
          This demo link works only in the same browser profile and site. It expires after seven
          days. Clearing the list or merging a guest list disables its link.
        </p>
        {share ? (
          <>
            <label>
              Read-only link
              <input readOnly value={url} onFocus={(e) => e.target.select()} />
            </label>
            <p>Expires {new Date(share.expires).toLocaleString()}</p>
            <div className="wl-row">
              <button className="sf-button" onClick={() => copy(url)}>
                <Copy size={16} />
                Copy link
              </button>
              <Link to={path}>Preview</Link>
              <button
                disabled={state.busy}
                className="wl-danger"
                onClick={() => state.run({ type: 'revoke', id: share.id })}
              >
                Revoke link
              </button>
            </div>
          </>
        ) : (
          <button
            className="sf-button"
            disabled={state.busy}
            onClick={() => state.run({ type: 'share' })}
          >
            Create link
          </button>
        )}
      </div>
    </ResponsiveDrawer>
  );
}
export function Remove({ ids }: { ids?: string[] }) {
  const [open, set] = useState(false);
  const state = useWishlist()!;
  const title = ids ? 'Remove selected (' + ids.length + ')' : 'Clear wishlist';
  return (
    <ConfirmationDialog
      title={title}
      open={open}
      set={set}
      trigger={
        <button className="wl-danger" disabled={state.busy}>
          {title}
        </button>
      }
      onConfirm={() => state.run(ids ? { type: 'remove', ids } : { type: 'clear' })}
    >
      <p>
        Remove{' '}
        {ids ? ids.length + ' selected items' : 'all saved items, including any hidden by filters'}?
        Emptying your list disables its shared link.
      </p>
    </ConfirmationDialog>
  );
}
export function Filters({
  items,
  filter,
  set,
  list,
  toggle,
}: {
  items: Item[];
  filter: Filter;
  set: (value: Filter) => void;
  list: boolean;
  toggle: (value: boolean) => void;
}) {
  const values = (key: 'category' | 'brand') =>
    Array.from(new Set(items.map((i) => i.product?.[key] || '').filter(Boolean))).sort();
  return (
    <div className="wl-filters">
      <input
        type="search"
        value={filter.search}
        placeholder="Search saved items"
        aria-label="Search wishlist"
        onChange={(e) => set({ ...filter, search: e.target.value })}
      />
      {(['category', 'brand', 'status', 'sort'] as const).map((key) => (
        <select
          key={key}
          aria-label={key === 'status' ? 'Availability or price change' : key}
          value={filter[key]}
          onChange={(e) => set({ ...filter, [key]: e.target.value })}
        >
          {key !== 'sort' && (
            <option value="">
              {key === 'category'
                ? 'All categories'
                : key === 'brand'
                  ? 'All brands'
                  : 'All statuses'}
            </option>
          )}
          {(key === 'sort'
            ? sorts
            : key === 'status'
              ? [
                  'In stock',
                  'Out of stock',
                  'Product unavailable',
                  'Variant unavailable',
                  'Price dropped',
                ]
              : values(key)
          ).map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      ))}
      <div className="wl-row">
        <button className="wl-link" onClick={() => set({ ...initial, sort: filter.sort })}>
          Reset filters
        </button>
        <button aria-label="Grid view" aria-pressed={!list} onClick={() => toggle(false)}>
          <Grid2X2 size={19} />
        </button>
        <button aria-label="List view" aria-pressed={list} onClick={() => toggle(true)}>
          <List size={19} />
        </button>
      </div>
    </div>
  );
}
