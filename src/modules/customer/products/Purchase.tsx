import { useStartCheckout } from '../checkout/useStartCheckout';
import { useCart } from '../cart/useCart';
import { WishlistButton } from '../wishlist/WishlistButton';
import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { Heart, Truck } from 'lucide-react';
import { apiRequest } from '@/services/api/client';
import { QuantitySelector } from '../components/common';
import { PriceDisplay, ProductImage } from '../components/cards';
import { useCustomer } from '../stores/customer';
import { currency } from '../utils';
import type { Config } from '../types';
import type { Actions, Details, Selection, Variant, Delivery, DeliveryRequest } from './model';
import { compatible, purchase, variantParams } from './domain';
import { copy } from './share';

type Props = { data: Details; config: Config; variant?: Variant };
function Checker({ request, config }: { request: Omit<DeliveryRequest, 'pin'>; config: Config }) {
  const location = useCustomer((s) => s.location);
  const [pin, set] = useState(/^[1-9]\d{5}$/.test(location) ? location : '');
  const [error, warn] = useState(false);
  const check = useMutation({
    mutationFn: (body: DeliveryRequest) =>
      apiRequest<Delivery>('/storefront/delivery/check', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
  });
  const result = check.data;
  return (
    <form
      className="pd-block"
      onSubmit={(e) => {
        e.preventDefault();
        if (!/^[1-9]\d{5}$/.test(pin)) {
          warn(true);
          return;
        }
        check.mutate({ ...request, pin });
      }}
    >
      <label htmlFor="pd-pin" className="sf-flex">
        <Truck size={18} /> Check delivery
      </label>
      <div className="pd-line">
        <input
          id="pd-pin"
          inputMode="numeric"
          autoComplete="postal-code"
          placeholder="6-digit PIN code"
          value={pin}
          aria-invalid={error}
          onChange={(e) => {
            set(e.target.value.trim());
            warn(false);
            check.reset();
          }}
        />
        <button className="sf-button" disabled={check.isPending}>
          {check.isPending ? 'Checking…' : 'Check'}
        </button>
      </div>
      <div role="status">
        {error
          ? 'Enter a valid six-digit Indian PIN code.'
          : check.isError
            ? 'Delivery check failed. Please try again.'
            : result?.status === 'unknown'
              ? 'Stock available. Delivery coverage for this PIN is not confirmed.'
              : result?.status === 'unavailable'
                ? 'Delivery unavailable for this selection.'
                : result && (
                    <>
                      Estimated delivery {result.days?.join('–')} days ·{' '}
                      {result.charge ? currency(result.charge, config) : 'Free shipping'} · COD{' '}
                      {result.cod ? 'available' : 'unavailable'}. Final terms at checkout.
                    </>
                  )}
      </div>
    </form>
  );
}
export function Options({ data, choice }: { data: Details; choice: Selection }) {
  const [, set] = useSearchParams();
  const pick = (values: Selection) =>
    set(variantParams(data, values), { preventScrollReset: true });
  if (!data.axes.length) return null;
  return (
    <div className="pd-block">
      {data.axes.map((a) => (
        <fieldset key={a.id}>
          <legend>
            {a.name} · {a.options.find((o) => o.id === choice[a.id])?.label || 'Choose an option'}
          </legend>
          {a.options.length > 10 && !a.options.some((o) => o.hex || o.image) ? (
            <div className="pd-line">
              <select
                aria-label={a.name}
                value={choice[a.id] || ''}
                onChange={(e) => {
                  const next = { ...choice };
                  if (e.target.value) next[a.id] = e.target.value;
                  else delete next[a.id];
                  pick(next);
                }}
              >
                <option value="">Choose {a.name}</option>
                {a.options.map((o) => (
                  <option
                    key={o.id}
                    value={o.id}
                    disabled={
                      !data.variants.some(
                        (v) => v.limit && compatible(v, { ...choice, [a.id]: o.id }),
                      )
                    }
                  >
                    {o.label}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="pd-line">
              {a.options.map((o) => {
                const next = { ...choice, [a.id]: o.id };
                const available = data.variants.some((v) => v.limit && compatible(v, next));
                if (a.options.length <= 3 && !o.hex && !o.image)
                  return (
                    <label key={o.id} className="sf-flex">
                      <input
                        type="radio"
                        name={a.id}
                        checked={choice[a.id] === o.id}
                        disabled={!available}
                        onChange={() => pick(next)}
                      />
                      {o.label}
                      {!available && ' (unavailable)'}
                    </label>
                  );
                return (
                  <button
                    key={o.id}
                    aria-pressed={choice[a.id] === o.id}
                    disabled={!available}
                    title={!available ? 'Unavailable with current selection' : o.label}
                    onClick={() => {
                      if (choice[a.id] === o.id) delete next[a.id];
                      pick(next);
                    }}
                  >
                    {o.image ? (
                      <ProductImage image={o.image} alt="" />
                    ) : (
                      o.hex && <span className="pd-color" style={{ backgroundColor: o.hex }} />
                    )}
                    {o.label}
                    {!available && <span className="sr-only"> unavailable</span>}
                  </button>
                );
              })}
            </div>
          )}
        </fieldset>
      ))}
      {Object.keys(choice).length > 0 && (
        <button className="pd-link" onClick={() => pick({})}>
          Clear selection
        </button>
      )}
    </div>
  );
}
export function Price({ data, variant: v, config }: Props) {
  return (
    <div aria-live="polite" className="pd-price">
      <PriceDisplay
        p={v ? { ...data.product, min: v.price, max: v.price, mrp: v.mrp } : data.product}
        config={config}
      />
      {v?.mrp && v.mrp > v.price ? <p>You save {currency(v.mrp - v.price, config)}</p> : null}
      <small>
        {data.taxInclusive ? 'Inclusive of taxes' : 'Excludes taxes'}
        {v && ' · SKU ' + v.sku}
      </small>
    </div>
  );
}
export function Purchase({
  data,
  variant: v,
  config,
  actions = {},
}: Props & { actions?: Actions }) {
  const cart = useCart();
  const { start, starting } = useStartCheckout();
  const pin = useCustomer((s) => s.location);
  const [qty, set] = useState(1),
    input = purchase(data, v, qty),
    wish = actions.wishlist;
  return (
    <>
      <p role="status" className="pd-stock">
        {!v
          ? 'Select all options to check availability'
          : !v.limit
            ? 'Out of stock'
            : v.low
              ? 'Low stock'
              : 'In stock'}
      </p>
      {v && v.limit > 0 && (
        <>
          <div className="pd-line pd-qty">
            <QuantitySelector value={qty} max={v.limit} onChange={set} />
            <strong aria-live="polite">
              {input
                ? 'Subtotal ' + currency(input.price * qty, config)
                : 'Enter a whole quantity from 1 to ' + v.limit}
            </strong>
          </div>
          <small>Maximum {v.limit} per order</small>
          {data.offers
            .filter(
              (o) =>
                Date.parse(o.expires) > Date.now() &&
                (!o.variantIds || o.variantIds.includes(v.id)) &&
                (!o.minimum || (input && qty * v.price >= o.minimum)),
            )
            .map((o) => (
              <aside key={o.title} className="pd-note">
                <strong>{o.title}</strong>
                <p>{o.terms}</p>
                {o.minimum ? <>Minimum {currency(o.minimum, config)} · </> : null}Ends{' '}
                {new Date(o.expires).toLocaleString(config.locale, { timeZone: config.timeZone })}
                {o.code ? (
                  <button onClick={() => copy(o.code!)}>
                    Copy {o.code} · Subject to checkout validation
                  </button>
                ) : (
                  <p>Included in price</p>
                )}
              </aside>
            ))}
        </>
      )}
      <div className="pd-line pd-actions">
        <button
          className="sf-button"
          disabled={!input || (!actions.cart && (!cart?.data || cart.busy))}
          onClick={() => {
            if (!input) return;
            if (actions.cart) actions.cart(input);
            else
              void cart?.run({
                type: 'add',
                productId: input.productId,
                variantId: input.variantId,
                quantity: input.quantity,
              });
          }}
        >
          Add to cart
        </button>
        <button
          disabled={!input || starting}
          onClick={() => {
            if (!input) return;
            if (actions.buy) actions.buy(input);
            else
              void start({
                mode: 'buy-now',
                productId: input.productId,
                variantId: input.variantId,
                quantity: input.quantity,
              });
          }}
        >
          Buy now
        </button>
        {wish ? (
          <button
            aria-label="Wishlist"
            aria-pressed={wish?.selected ?? false}
            disabled={!wish || wish.busy}
            onClick={() => wish?.toggle(data.id)}
          >
            {wish?.busy ? 'Saving…' : <Heart fill={wish?.selected ? 'currentColor' : 'none'} />}
          </button>
        ) : (
          <WishlistButton
            productId={data.id}
            name={data.product.name}
            variantId={data.axes.length ? v?.id : undefined}
            disabled={!!v && !v.limit}
          />
        )}
      </div>
      {data.physical && input && (
        <Checker
          key={qty + '-' + pin}
          request={{ slug: data.product.slug, skuId: input.skuId, quantity: qty }}
          config={config}
        />
      )}
    </>
  );
}
