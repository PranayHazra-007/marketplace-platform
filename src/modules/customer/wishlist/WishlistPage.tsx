import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Heart } from 'lucide-react';
import { Breadcrumbs } from '../components/common';
import { ErrorState } from '../components/feedback';
import { useCustomer } from '../stores/customer';
import { initial, visibleItems, sorts, type Filter, type Wishlist } from './model';
import { useWishlist } from './useWishlist';
import { Filters, Sharing, Remove } from './Controls';
import { SavedItem, Skeleton } from './Items';
import './wishlist.css';

export default function WishlistPage() {
  const state = useWishlist()!;
  const user = useCustomer((s) => s.session?.id);
  if (!state.data) return state.error ? <ErrorState retry={() => state.retry()} /> : <Skeleton />;
  return <Personal key={user || 'guest'} data={state.data} user={user} />;
}
function Personal({ data, user }: { data: Wishlist; user?: string }) {
  const state = useWishlist()!;
  const preference = 'wishlist-sort-' + (user || 'guest');
  const [filter, setFilter] = useState<Filter>(() => ({
    ...initial,
    sort: sorts.find((s) => s === localStorage.getItem(preference)) || initial.sort,
  }));
  const [list, toggle] = useState(false),
    [selection, select] = useState<string[]>([]);
  const rows = useMemo(() => visibleItems(data.items, filter), [data.items, filter]);
  const selected = rows.filter((i) => selection.includes(i.id)).map((i) => i.id);
  const all = selected.length === rows.length;
  const total = data.items.length;
  return (
    <div className="wl">
      <Breadcrumbs title="My wishlist" />
      <div className="wl-row">
        <h1>
          My wishlist <small>({total})</small>
        </h1>
        {total > 0 && (
          <div className="wl-row">
            <Sharing share={data.share} />
            <Remove />
          </div>
        )}
      </div>
      {state.error && (
        <p role="alert">
          Could not refresh saved items. <button onClick={() => state.retry()}>Retry</button>
        </p>
      )}
      {data.mergePending && (
        <p role="status">
          {state.busy ? (
            'Updating wishlist…'
          ) : (
            <>
              Guest items have not been merged.{' '}
              <button className="wl-link" onClick={() => state.run({ type: 'merge' })}>
                Retry merge
              </button>
            </>
          )}
        </p>
      )}
      {!user && (
        <p className="wl-note">
          Saved in this browser. <Link to="/login?next=/account/wishlist">Sign in</Link> to merge
          these items into your account.
        </p>
      )}
      {!total ? (
        <div className="wl-empty">
          <Heart size={46} />
          <h2>Your wishlist is empty</h2>
          <p>Tap the heart on a product to save it here.</p>
          <Link className="sf-button" to="/products">
            Continue shopping
          </Link>
          <Link to="/categories">Browse categories</Link>
        </div>
      ) : (
        <>
          <Filters
            items={data.items}
            filter={filter}
            set={(f) => {
              setFilter(f);
              select([]);
              if (f.sort !== filter.sort) localStorage.setItem(preference, f.sort);
            }}
            list={list}
            toggle={toggle}
          />
          {!rows.length ? (
            <div className="wl-empty">
              <h2>No matching saved items</h2>
              <button className="sf-button" onClick={() => setFilter(initial)}>
                Clear filters
              </button>
            </div>
          ) : (
            <>
              <div className="wl-row">
                <label>
                  <input
                    type="checkbox"
                    checked={all}
                    onChange={() => select(all ? [] : rows.map((i) => i.id))}
                  />{' '}
                  Select all shown
                </label>
                <span role="status">
                  {selected.length} selected · {rows.length} shown
                </span>
                {!!selected.length && (
                  <>
                    <button className="wl-link" onClick={() => select([])}>
                      Clear selection
                    </button>
                    <Remove ids={selected} />
                  </>
                )}
              </div>
              <ul className={list ? 'wl-list' : 'sf-grid'}>
                {rows.map((i) =>
                  i.id === 'pending' ? (
                    <li key={i.id}>
                      <Skeleton />
                    </li>
                  ) : (
                    <SavedItem
                      key={i.id}
                      item={i}
                      checked={selected.includes(i.id)}
                      toggle={() =>
                        select(
                          selected.includes(i.id)
                            ? selected.filter((id) => i.id !== id)
                            : [...selected, i.id],
                        )
                      }
                    />
                  ),
                )}
              </ul>
            </>
          )}
          <Link className="wl-link" to="/products">
            Continue shopping
          </Link>
        </>
      )}
      {user && (
        <details>
          <summary>Alert preferences</summary>
          <p>Save preferences for future alerts. No notifications are sent or evaluated yet.</p>
          {(['priceDrop', 'restock'] as const).map((k) => (
            <label key={k}>
              <input
                type="checkbox"
                disabled={state.busy}
                checked={data.alerts[k]}
                onChange={(e) =>
                  state.run({ type: 'alerts', alerts: { ...data.alerts, [k]: e.target.checked } })
                }
              />
              {k === 'priceDrop' ? 'Price drops' : 'Back in stock'}
            </label>
          ))}
        </details>
      )}
    </div>
  );
}
