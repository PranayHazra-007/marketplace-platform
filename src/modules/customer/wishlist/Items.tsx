import { QuickAdd } from '../cart/EntryActions';
import { updateWishlist } from './service';
import { useCustomer } from '../stores/customer';
import { toast } from 'sonner';
import { Link, useOutletContext } from 'react-router-dom';
import { PackageOpen, Trash2 } from 'lucide-react';
import { ProductCard } from '../components/cards';
import { ProductSkeleton } from '../components/feedback';
import { currency } from '../utils';
import type { Config } from '../types';
import type { Item, PublicItem } from './model';
import { useWishlist } from './useWishlist';

export function Skeleton() {
  return (
    <div role="status" className="sf-grid">
      <span className="sr-only">Loading wishlist</span>
      {[0, 1, 2, 3].map((i) => (
        <ProductSkeleton key={i} />
      ))}
    </div>
  );
}
export function SavedProduct({ entry, shared = false }: { entry: PublicItem; shared?: boolean }) {
  const { config } = useOutletContext<{ config: Config }>();
  const p = entry.product;
  return p ? (
    <div>
      <ProductCard
        p={p}
        config={config}
        variantId={entry.variantId}
        wishlist={shared ? false : undefined}
      />
      {entry.label && <p className="wl-variant">{entry.label}</p>}
    </div>
  ) : (
    <div className="wl-unavailable">
      <PackageOpen size={34} />
      <h3>{entry.status}</h3>
      <p>
        {entry.status === 'Out of stock'
          ? 'Check back later for availability.'
          : 'This saved selection is no longer available.'}
      </p>
    </div>
  );
}
export function SavedItem({
  item,
  checked,
  toggle,
}: {
  item: Item;
  checked: boolean;
  toggle: () => void;
}) {
  const state = useWishlist()!;
  const token = useCustomer((s) => s.session?.token);
  const { config } = useOutletContext<{ config: Config }>();
  const p = item.product;
  const name = p?.name || item.status;
  return (
    <li className="wl-item">
      <SavedProduct entry={item} />
      {p?.available && item.choices && !item.variantId && (
        <Link to={'/product/' + p.slug}>Choose a variant to move to cart</Link>
      )}
      {p?.available && (!item.choices || item.variantId) && (
        <QuickAdd
          product={p}
          variantId={item.variantId}
          config={config}
          after={async () => {
            if (useCustomer.getState().session?.token !== token) return;
            try {
              await updateWishlist({ type: 'remove', ids: [item.id] }, token);
              void state.retry();
              toast.success('Moved to cart');
            } catch {
              toast.error('Added to cart. The saved item is still in your wishlist.');
            }
          }}
        />
      )}
      <div className="wl-info">
        {item.choices?.length ? (
          <label>
            Saved option
            <select
              aria-label={'Saved option for ' + name}
              value={item.variantId || ''}
              disabled={state.busy}
              onChange={(e) =>
                state.run({ type: 'replace', id: item.id, variantId: e.target.value || undefined })
              }
            >
              <option value="">Any variant</option>
              {item.status === 'Variant unavailable' && (
                <option disabled value={item.variantId}>
                  Unavailable option
                </option>
              )}
              {item.choices.map((v) => (
                <option key={v.id} value={v.id} disabled={!v.available}>
                  {v.label}
                  {!v.available ? ' · Out of stock' : ''}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        {item.change === undefined ? (
          <small>Price comparison unavailable</small>
        ) : (
          item.change !== 0 && (
            <p className={item.change > 0 ? 'wl-drop' : ''}>
              {item.change > 0 ? 'Down ' : 'Up '}
              {currency(Math.abs(item.change), config)} since saved at{' '}
              {currency(item.price, config)}
            </p>
          )
        )}
        <small>
          Saved{' '}
          {new Date(item.saved).toLocaleDateString(config.locale, {
            dateStyle: 'medium',
            timeZone: config.timeZone,
          })}
        </small>
        {p && (
          <Link
            className="wl-link"
            to={
              '/product/' +
              p.slug +
              (item.variantId ? '?' + new URLSearchParams({ variant: item.variantId }) : '')
            }
          >
            {item.choices && !item.variantId ? 'Choose options' : 'View product'}
          </Link>
        )}
        <div className="wl-row">
          <label>
            <input
              type="checkbox"
              checked={checked}
              aria-label={'Select ' + name}
              onChange={toggle}
            />{' '}
            Select
          </label>
          <button
            className="wl-danger"
            aria-label={'Remove ' + name}
            disabled={state.busy}
            onClick={() => state.run({ type: 'remove', ids: [item.id] })}
          >
            <Trash2 size={16} /> Remove
          </button>
        </div>
      </div>
    </li>
  );
}
