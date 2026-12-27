import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ShoppingBag } from 'lucide-react';
import { ResponsiveDrawer, QuantitySelector } from '../components/common';
import { ProductImage, PriceDisplay } from '../components/cards';
import { useCart, useCartCount } from './useCart';
import type { Config, Product } from '../types';
import { pricing } from './model';
import { currency } from '../utils';
import './cart.css';

export function QuickAdd({
  product: p,
  variantId,
  after,
  config,
}: {
  product: Product;
  config: Config;
  variantId?: string;
  after?: () => Promise<void>;
}) {
  const cart = useCart();
  const [open, set] = useState(false),
    [quantity, change] = useState(1);
  if (!p.publicId || !p.available || !cart) return null;
  const url = '/product/' + p.slug;
  if (p.variants && !variantId)
    return (
      <Link className="cart-action" to={url}>
        Choose options
      </Link>
    );
  return (
    <ResponsiveDrawer
      open={open}
      set={set}
      title={after ? 'Move to cart' : 'Add to cart'}
      center
      trigger={
        <button className="cart-action" type="button" disabled={!cart.data || cart.busy}>
          {after ? 'Move to cart' : 'Quick add'}
        </button>
      }
    >
      <div className="cart-dialog">
        <ProductImage {...p} />
        <strong>{p.name}</strong>
        <PriceDisplay p={p} config={config} />
        <p>In stock ? Quantity checked when added</p>
        <QuantitySelector value={quantity} max={100000} onChange={change} />
        {cart.failure && <p role="alert">{cart.failure}</p>}
        <button
          className="sf-button"
          disabled={cart.busy || !Number.isSafeInteger(quantity) || quantity < 1}
          onClick={async () => {
            if (await cart.run({ type: 'add', productId: p.publicId!, variantId, quantity })) {
              await after?.();
              set(false);
            }
          }}
        >
          Add {quantity || ''} to cart
        </button>
      </div>
    </ResponsiveDrawer>
  );
}
export function MiniCart({ config }: { config: Config }) {
  const cart = useCart(),
    count = useCartCount();
  const [open, set] = useState(false);
  return (
    <ResponsiveDrawer
      open={open}
      set={set}
      title="Your cart"
      trigger={
        <button className="sf-counter" aria-label={'Cart, ' + count + ' items'}>
          <ShoppingBag />
          {count > 0 && <small aria-live="polite">{count}</small>}
        </button>
      }
    >
      <div className="cart-dialog">
        {!cart?.data ? (
          <p role="status">{cart?.error ? 'Cart unavailable' : 'Loading cart?'}</p>
        ) : cart.data.items.length ? (
          <>
            <ul className="cart-mini">
              {cart.data.items.map((i) => (
                <li key={i.id}>
                  {i.product && <ProductImage {...i.product} />}
                  <div>
                    <strong>{i.product?.name ?? 'Unavailable product'}</strong>
                    <p>{i.label}</p>
                    <p>
                      {i.quantity} ?{' '}
                      {i.unit === undefined ? 'Unavailable' : currency(i.unit, config)}
                    </p>
                    {i.issue && <small>{i.issue}</small>}
                  </div>
                  <button
                    disabled={cart.busy}
                    onClick={() => cart.run({ type: 'remove', ids: [i.id] })}
                    aria-label={'Remove ' + (i.product?.name ?? 'item')}
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
            <p>
              Eligible selected subtotal{' '}
              <strong>{currency(pricing(cart.data).subtotal, config)}</strong>
            </p>
          </>
        ) : (
          <p>Your cart is empty.</p>
        )}
        <Link className="sf-button" onClick={() => set(false)} to="/cart">
          View cart
        </Link>
      </div>
    </ResponsiveDrawer>
  );
}
