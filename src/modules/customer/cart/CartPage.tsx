import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useOutletContext } from 'react-router-dom';
import { ShoppingBag } from 'lucide-react';
import { toast } from 'sonner';
import { Breadcrumbs, ConfirmationDialog, QuantitySelector } from '../components/common';
import { ProductImage, PriceDisplay } from '../components/cards';
import { ErrorState, PageSkeleton } from '../components/feedback';
import { useCustomer } from '../stores/customer';
import { useWishlist } from '../wishlist/useWishlist';
import { updateWishlist } from '../wishlist/service';
import { currency } from '../utils';
import type { Config } from '../types';
import { groups, pricing, type Cart, type Item } from './model';
import { prepare } from './service';
import { useCart } from './useCart';
import './cart.css';

function Selection({
  checked,
  mixed,
  disabled,
  label,
  onChange,
}: {
  checked: boolean;
  mixed: boolean;
  disabled: boolean;
  label: string;
  onChange: () => void;
}) {
  return (
    <input
      type="checkbox"
      aria-label={label}
      checked={checked}
      disabled={disabled}
      ref={(el) => {
        if (el) el.indeterminate = mixed;
      }}
      onChange={onChange}
    />
  );
}
function CartItem({ item: i, saved, config }: { item: Item; saved: boolean; config: Config }) {
  const cart = useCart()!,
    wishlist = useWishlist(),
    session = useCustomer((s) => s.session);
  const [quantity, set] = useState(i.quantity),
    [moving, move] = useState(false);
  useEffect(() => set(i.quantity), [i.quantity]);
  const p = i.product;
  const link = p
    ? '/product/' +
      p.slug +
      (i.variantId ? '?' + new URLSearchParams({ variant: i.variantId }) : '')
    : '';
  const blocked = cart.busy || moving;
  const valid = Number.isSafeInteger(quantity) && quantity >= 1 && quantity <= i.limit;
  return (
    <article className="cart-item">
      {!saved && (
        <input
          type="checkbox"
          aria-label={'Select ' + (p?.name ?? 'unavailable item')}
          checked={i.selected && !i.issue}
          disabled={blocked || !!i.issue}
          onChange={(e) => cart.run({ type: 'select', ids: [i.id], selected: e.target.checked })}
        />
      )}
      {p && (
        <Link to={link}>
          <ProductImage {...p} />
        </Link>
      )}
      <div className="cart-info">
        <h3>{p ? <Link to={link}>{p.name}</Link> : 'Unavailable product'}</h3>
        {p && (
          <>
            <small>{[p.brand, i.label].filter(Boolean).join(' ? ')}</small>
            <PriceDisplay p={p} config={config} />
          </>
        )}
        <p role="status">{i.issue ?? 'In stock'}</p>
        {i.unit !== undefined && i.price !== i.unit && (
          <p className="cart-note">Price changed from {currency(i.price, config)} since added.</p>
        )}
        {!saved && i.options.length > 0 && (
          <label>
            Variant{' '}
            <select
              disabled={blocked}
              value={i.options.some((o) => o.id === i.variantId) ? i.variantId : ''}
              onChange={(e) => cart.run({ type: 'edit', id: i.id, variantId: e.target.value })}
            >
              <option value="" disabled>
                Unavailable option
              </option>
              {i.options.map((v) => (
                <option disabled={v.limit < i.quantity} key={v.id} value={v.id}>
                  {v.label} ? {currency(v.price, config)}
                  {!v.limit ? ' ? Out of stock' : ''}
                </option>
              ))}
            </select>
          </label>
        )}
        {saved ? (
          <small>Desired quantity {i.quantity}</small>
        ) : i.limit > 0 ? (
          <div className="cart-row">
            <QuantitySelector value={quantity} max={i.limit} onChange={set} />
            <button
              disabled={blocked || !valid || quantity === i.quantity}
              onClick={async () => {
                if (!(await cart.run({ type: 'edit', id: i.id, quantity }))) set(i.quantity);
              }}
            >
              Update
            </button>
            {i.quantity > i.limit && (
              <button
                disabled={blocked}
                onClick={() => cart.run({ type: 'edit', id: i.id, quantity: i.limit })}
              >
                Use available quantity ({i.limit})
              </button>
            )}
          </div>
        ) : (
          <small>Quantity {i.quantity}</small>
        )}
        <div className="cart-row">
          <button
            disabled={blocked}
            onClick={() =>
              cart.run(saved ? { type: 'discard', id: i.id } : { type: 'remove', ids: [i.id] })
            }
          >
            Remove
          </button>
          {saved ? (
            <button
              disabled={blocked || !!i.issue}
              onClick={() => cart.run({ type: 'restore', id: i.id })}
            >
              Restore to cart
            </button>
          ) : (
            <button disabled={blocked} onClick={() => cart.run({ type: 'save', id: i.id })}>
              Save for later
            </button>
          )}
          {p && p.available && (
            <button
              disabled={blocked || !wishlist?.data || wishlist.busy}
              onClick={async () => {
                move(true);
                try {
                  if (!wishlist?.index.has(JSON.stringify([i.productId, i.variantId ?? null]))) {
                    await updateWishlist(
                      { type: 'add', productId: i.productId, variantId: i.variantId },
                      session?.token,
                    );
                    void wishlist?.retry();
                  }
                  if (
                    useCustomer.getState().session?.token === session?.token &&
                    (await cart.run(
                      saved ? { type: 'discard', id: i.id } : { type: 'remove', ids: [i.id] },
                    ))
                  )
                    toast.success('Moved to wishlist');
                } catch (e) {
                  toast.error(e instanceof Error ? e.message : 'Could not move item.');
                } finally {
                  move(false);
                }
              }}
            >
              Move to wishlist
            </button>
          )}
        </div>
      </div>
      {i.unit !== undefined && (
        <strong className="cart-line-total">{currency(i.unit * i.quantity, config)}</strong>
      )}
    </article>
  );
}
function Summary({ data, config }: { data: Cart; config: Config }) {
  const cart = useCart()!,
    token = useCustomer((s) => s.session?.token);
  const [pin, setPin] = useState(data.pin),
    [code, setCode] = useState(''),
    [prepared, setPrepared] = useState<number>(),
    [checking, setChecking] = useState(false);
  const s = useMemo(() => pricing(data), [data]);
  return (
    <aside className="cart-panel cart-summary">
      <h2>Order summary</h2>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void cart.run({ type: 'coupon', code });
        }}
      >
        <label htmlFor="cart-coupon">Coupon code</label>
        <div className="cart-row">
          <input
            id="cart-coupon"
            value={code}
            maxLength={64}
            required
            onChange={(e) => setCode(e.target.value)}
          />
          <button disabled={cart.busy || !code.trim()}>Apply</button>
        </div>
      </form>
      {s.shipping === null && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void cart.run({ type: 'estimate', pin });
          }}
        >
          <label htmlFor="cart-pin">Delivery PIN</label>
          <div className="cart-row">
            <input
              id="cart-pin"
              inputMode="numeric"
              pattern="[1-9][0-9]{5}"
              required
              value={pin}
              onChange={(e) => setPin(e.target.value)}
            />
            <button disabled={cart.busy}>Check</button>
          </div>
          {data.pin && (
            <p className="cart-note">Shipping coverage and charges for {data.pin} are pending.</p>
          )}
        </form>
      )}
      <dl aria-live="polite">
        {[
          ['Original prices', s.original],
          ['Product savings', s.original - s.subtotal],
          ['Selected subtotal', s.subtotal],
          ['Coupon savings', s.coupon],
          ['Additional estimated tax', s.tax],
          ['Fees', s.fees],
          ['Shipping', s.shipping],
          ['Estimated payable', s.payable],
        ].map(([label, amount]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{typeof amount === 'number' ? currency(amount, config) : 'Pending'}</dd>
          </div>
        ))}
      </dl>
      {cart.failure && <p role="alert">{cart.failure}</p>}
      <button
        className="sf-button"
        disabled={
          cart.busy || checking || !s.selected || data.items.some((i) => i.selected && i.issue)
        }
        onClick={async () => {
          setChecking(true);
          try {
            const result = await prepare(token);
            setPrepared(result.version);
            toast.success('Selected items validated');
          } catch (e) {
            toast.error(e instanceof Error ? e.message : 'Could not validate checkout.');
          } finally {
            setChecking(false);
          }
        }}
      >
        Review checkout selection
      </button>
      <small>
        {prepared === data.version
          ? 'Selection reviewed. Final checkout opens in a future phase.'
          : 'Checkout is coming soon. Estimates are provisional.'}
      </small>
    </aside>
  );
}
export default function CartPage() {
  const cart = useCart()!,
    { config } = useOutletContext<{ config: Config }>(),
    { pathname } = useLocation();
  const saved = pathname.endsWith('/saved-for-later');
  const [confirm, setConfirm] = useState<'clear' | 'selected' | null>(null);
  if (!cart.data) return cart.error ? <ErrorState retry={() => cart.retry()} /> : <PageSkeleton />;
  const data = cart.data,
    list = saved ? data.saved : data.items;
  const selected = data.items.filter((x) => x.selected && !x.issue);
  const toggle = (items: Item[]) => {
    const eligible = items.filter((i) => !i.issue);
    if (eligible.length)
      void cart.run({
        type: 'select',
        ids: eligible.map((i) => i.id),
        selected: !eligible.every((i) => i.selected),
      });
  };
  return (
    <div className="cart-page">
      <Breadcrumbs title={saved ? 'Saved for later' : 'Shopping cart'} />
      <header className="cart-row cart-spread">
        <div>
          <h1>{saved ? 'Saved for later' : 'Shopping cart'}</h1>
          <p>
            {saved
              ? list.length + ' saved'
              : pricing(data).quantity + ' units ? ' + selected.length + ' selected'}
          </p>
        </div>
        <Link to="/products">Continue shopping</Link>
      </header>
      <nav className="cart-row" aria-label="Cart views">
        <Link aria-current={!saved ? 'page' : undefined} to="/cart">
          Active cart ({data.items.length})
        </Link>
        <Link aria-current={saved ? 'page' : undefined} to="/cart/saved-for-later">
          Saved for later ({data.saved.length})
        </Link>
      </nav>
      {cart.error && <ErrorState retry={() => cart.retry()} />}
      {cart.failure && (
        <p className="cart-note" role="alert">
          {cart.failure}
        </p>
      )}
      {data.mergePending && (
        <p>
          Guest cart has unmerged items. If quantities conflict, sign out to edit the guest cart,
          then sign in again.{' '}
          <button disabled={cart.busy} onClick={() => cart.run({ type: 'merge' })}>
            Retry merge
          </button>
        </p>
      )}
      {!list.length ? (
        <section className="cart-empty">
          <ShoppingBag size={38} />
          <h2>{saved ? 'No items saved for later' : 'Your cart is empty'}</h2>
          <Link className="sf-button" to="/products">
            Browse products
          </Link>
        </section>
      ) : (
        <div className={saved ? 'cart-stack' : 'cart-layout'}>
          <div className="cart-stack">
            {!saved && (
              <div className="cart-panel cart-row">
                <label>
                  <Selection
                    label="Select all available"
                    mixed={
                      selected.length > 0 && selected.length !== list.filter((i) => !i.issue).length
                    }
                    checked={
                      !!selected.length && selected.length === list.filter((i) => !i.issue).length
                    }
                    disabled={cart.busy || !list.some((i) => !i.issue)}
                    onChange={() => toggle(list)}
                  />{' '}
                  Select all available
                </label>
                <button
                  disabled={cart.busy || !list.some((i) => i.selected)}
                  onClick={() =>
                    cart.run({
                      type: 'select',
                      ids: list.filter((i) => i.selected).map((i) => i.id),
                      selected: false,
                    })
                  }
                >
                  Deselect all
                </button>
                <button
                  disabled={cart.busy || !selected.length}
                  onClick={() => setConfirm('selected')}
                >
                  Remove selected
                </button>
                <button disabled={cart.busy} onClick={() => setConfirm('clear')}>
                  Clear cart
                </button>
              </div>
            )}
            {groups(list).map(([id, items]) => (
              <section className="cart-panel" key={id}>
                <header className="cart-row cart-spread">
                  <div className="cart-row">
                    {!saved && (
                      <Selection
                        label={
                          'Select items from ' +
                          (items.find((i) => i.product)?.product?.store ?? 'this seller')
                        }
                        mixed={
                          items.some((i) => !i.issue && i.selected) &&
                          items.some((i) => !i.issue && !i.selected)
                        }
                        disabled={cart.busy || !items.some((i) => !i.issue)}
                        checked={
                          items.some((i) => !i.issue) &&
                          items.filter((i) => !i.issue).every((i) => i.selected)
                        }
                        onChange={() => toggle(items)}
                      />
                    )}
                    {items[0].logo && <ProductImage image={items[0].logo} alt="" />}
                    <h2>{items.find((i) => i.product)?.product?.store ?? 'Unavailable seller'}</h2>
                    <small>{items.length} items</small>
                  </div>
                  {!saved && (
                    <small>
                      Selected subtotal{' '}
                      {currency(
                        items
                          .filter((i) => i.selected && !i.issue)
                          .reduce((n, i) => n + (i.unit ?? 0) * i.quantity, 0),
                        config,
                      )}
                    </small>
                  )}
                </header>
                {items.map((i) => (
                  <CartItem item={i} saved={saved} key={i.id} config={config} />
                ))}
              </section>
            ))}
          </div>
          {!saved && <Summary data={data} config={config} />}
        </div>
      )}
      <ConfirmationDialog
        title={confirm === 'clear' ? 'Clear active cart' : 'Remove selected items'}
        open={!!confirm}
        set={(v) => {
          if (!v) setConfirm(null);
        }}
        onConfirm={() =>
          cart.run(
            confirm === 'clear'
              ? { type: 'clear' }
              : { type: 'remove', ids: selected.map((x) => x.id) },
          )
        }
      >
        <p>Remove {confirm === 'clear' ? 'all active cart items' : 'the selected items'}?</p>
      </ConfirmationDialog>
    </div>
  );
}
