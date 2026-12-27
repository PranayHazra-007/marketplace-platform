import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { startPayment, paymentPointer } from '../payment/service';
import { demoDeliveryPin } from '../payment/model';
import { Logo, ConfirmationDialog } from '../components/common';
import { ProductImage } from '../components/cards';
import { currency } from '../utils';
import { useCustomer } from '../stores/customer';
import type { Config } from '../types';
import { AddressPicker, AddressText } from './AddressForm';
import { addressBook, type View } from './service';
import type { AddressInput } from './model';
type Update = (path: string, body?: unknown, method?: string) => Promise<boolean>;
const steps = [
  ['address', 'Delivery address'],
  ['shipping', 'Shipping'],
  ['review', 'Review'],
  ['payment', 'Payment'],
] as const;
function Summary({ data, config }: { data: View; config: Config }) {
  const amount = data.pricing?.summary;
  return (
    <aside className="co-panel co-summary">
      <details open>
        <summary>Order summary</summary>
        {data.pricing?.groups.map(([seller, items]) => (
          <section className="co-stack" key={seller}>
            <h3>{items[0]?.product?.store ?? 'Marketplace'}</h3>
            {items.map((i) => (
              <article className="co-line" key={i.id}>
                {i.product && <ProductImage {...i.product} />}
                <div>
                  <strong>{i.product?.name}</strong>
                  <p>
                    {[i.label, i.quantity + ' ? ' + currency(i.unit ?? 0, config)]
                      .filter(Boolean)
                      .join(' ? ')}
                  </p>
                </div>
                <strong>{currency((i.unit ?? 0) * i.quantity, config)}</strong>
              </article>
            ))}
            <small>
              Seller subtotal{' '}
              {currency(
                items.reduce((n, i) => n + i.quantity * (i.unit ?? 0), 0),
                config,
              )}
            </small>
          </section>
        ))}
        {amount ? (
          <dl aria-live="polite">
            {[
              ['Original prices', amount.original],
              ['Product subtotal', amount.subtotal],
              ['Promotion savings', amount.savings],
              ['Coupon savings', amount.coupon],
              ['Additional estimated tax', amount.tax],
              ['Fees', amount.fees],
              ['Shipping', data.shipping],
              ['Estimated total', amount.payable + (data.shipping ?? 0)],
            ].map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{typeof v === 'number' ? currency(v, config) : 'Pending'}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p>Pricing unavailable. Check the item warnings.</p>
        )}
        {amount && data.shipping === null && <small>Estimate excludes unconfirmed shipping.</small>}
      </details>
    </aside>
  );
}
function AddressStep({ data, busy, update }: { data: View; busy: boolean; update: Update }) {
  const token = useCustomer((s) => s.session?.token),
    customer = useCustomer((s) => s.session?.id),
    nav = useNavigate();
  const book = useQuery({
    queryKey: ['customer-private', 'addresses', customer],
    queryFn: () => addressBook(token!),
    enabled: !!token,
    gcTime: 0,
  });
  const [delivery, setDelivery] = useState(data.address),
    [billing, setBilling] = useState(data.billing);
  const [same, setSame] = useState(
    !data.billing || JSON.stringify(data.address) === JSON.stringify(data.billing),
  );
  const [email, setEmail] = useState(data.contactEmail),
    [notes, setNotes] = useState(data.notes);
  const [saving, setSaving] = useState(false),
    [remove, setRemove] = useState<string>();
  const [error, setError] = useState('');
  async function save(a: AddressInput, id?: string) {
    if (!token || saving) return false;
    setSaving(true);
    setError('');
    try {
      await addressBook(token, id ? 'PATCH' : 'POST', id, a);
      await book.refetch();
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save address.');
      return false;
    } finally {
      setSaving(false);
    }
  }
  return (
    <div className="co-stack">
      <section className="co-panel co-stack">
        <h2>Delivery details</h2>
        {import.meta.env.DEV && (
          <small>Use PIN {demoDeliveryPin} to try the demo shipping route.</small>
        )}
        {!token && <Link to="/login?next=/checkout/address">Sign in to use saved addresses</Link>}
        {token && book.isPending && <p role="status">Loading saved addresses?</p>}
        {book.isError && (
          <p role="alert">
            Saved addresses unavailable. <button onClick={() => book.refetch()}>Retry</button>
          </p>
        )}
        <AddressPicker
          addresses={book.data ?? []}
          value={delivery}
          select={setDelivery}
          save={token ? save : undefined}
          remove={token ? setRemove : undefined}
          busy={busy || saving}
        />
      </section>
      <section className="co-panel co-stack">
        <h2>Billing address</h2>
        <label>
          <input type="checkbox" checked={same} onChange={(e) => setSame(e.target.checked)} />
          Same as delivery address
        </label>
        {!same && (
          <AddressPicker
            addresses={book.data ?? []}
            value={billing}
            select={setBilling}
            save={token ? save : undefined}
            remove={token ? setRemove : undefined}
            busy={busy || saving}
          />
        )}
      </section>
      <form
        className="co-panel co-stack"
        onSubmit={async (e) => {
          e.preventDefault();
          if (
            delivery &&
            (await update('/address', {
              address: delivery,
              billing: same ? undefined : billing,
              email,
              notes,
            }))
          )
            nav('/checkout/shipping');
        }}
      >
        <h2>Contact and instructions</h2>
        <label>
          Email{' '}
          <input
            type="email"
            required
            maxLength={160}
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label>
          Delivery instructions (optional)
          <textarea maxLength={400} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </label>
        {error && <p role="alert">{error}</p>}
        <button className="sf-button" disabled={!delivery || (!same && !billing) || busy || saving}>
          Continue to shipping
        </button>
      </form>
      <ConfirmationDialog
        title="Delete saved address"
        open={!!remove}
        set={(v) => {
          if (!v) setRemove(undefined);
        }}
        onConfirm={async () => {
          if (!token || !remove) return;
          try {
            await addressBook(token, 'DELETE', remove);
            await book.refetch();
          } catch (e) {
            setError(e instanceof Error ? e.message : 'Could not delete address.');
          }
        }}
      >
        <p>Checkout address snapshots remain available for the current session.</p>
      </ConfirmationDialog>
    </div>
  );
}
function Shipping({
  data,
  config,
  busy,
  update,
}: {
  data: View;
  config: Config;
  busy: boolean;
  update: Update;
}) {
  const lines = data.pricing?.groups.flatMap(([, items]) => items) ?? [];
  return (
    <div className="co-stack">
      <section className="co-panel co-stack">
        <h2>Delivery options</h2>
        {data.address && (
          <p>
            Delivery PIN {data.address.pin} ? <Link to="/checkout/address">Change address</Link>
          </p>
        )}
        {data.fulfillment.map((p) => (
          <fieldset key={p.id}>
            <legend>
              {lines.find((x) => p.lineIds.includes(x.id))?.product?.store ?? 'Marketplace'}
            </legend>
            <p>
              {lines
                .filter((x) => p.lineIds.includes(x.id))
                .map((x) => x.product?.name)
                .join(', ')}
            </p>
            {!p.methods.length && (
              <p>
                {p.status === 'unavailable'
                  ? 'Delivery unavailable at this address.'
                  : 'Delivery coverage and charges are unconfirmed for this address.'}
              </p>
            )}
            {p.methods.map((m) => (
              <label key={m.id} className="co-option">
                <input
                  type="radio"
                  name={p.id}
                  checked={data.selections[p.id] === m.id}
                  disabled={busy}
                  onChange={() => update('/shipping-method', { group: p.id, method: m.id })}
                />
                {m.label} ? {currency(m.charge, config)}{' '}
                {m.days[1] > 0 && '? estimated ' + m.days.join('?') + ' days'}
              </label>
            ))}
          </fieldset>
        ))}
        <button disabled={busy} className="co-link" onClick={() => update('/serviceability')}>
          Check availability again
        </button>
        {data.stage === 'review' && (
          <Link className="sf-button" to="/checkout/review">
            {data.shipping === null ? 'Review provisional estimate' : 'Continue to review'}
          </Link>
        )}
      </section>
    </div>
  );
}
function Review({
  data,
  config,
  busy,
  update,
}: {
  data: View;
  config: Config;
  busy: boolean;
  update: Update;
}) {
  const token = useCustomer((s) => s.session?.token);
  const nav = useNavigate();
  const [code, set] = useState(''),
    [preparing, prepare] = useState(false),
    [error, setError] = useState('');
  return (
    <div className="co-stack">
      <section className="co-panel co-stack">
        <div className="co-row co-spread">
          <h2>Contact and addresses</h2>
          <Link to="/checkout/address">Edit addresses</Link>
        </div>
        <p>{data.contactEmail}</p>
        <div className="co-fields">
          <div>
            <h3>Delivery</h3>
            {data.address && <AddressText value={data.address} />}
          </div>
          <div>
            <h3>Billing</h3>
            {data.billing && <AddressText value={data.billing} />}
          </div>
        </div>
        {data.notes && <p>Delivery instructions ? {data.notes}</p>}
      </section>
      <section className="co-panel co-stack">
        <div className="co-row co-spread">
          <h2>Fulfillment</h2>
          <Link to="/checkout/shipping">Edit shipping</Link>
        </div>
        {data.fulfillment.map((p) => {
          const lines = data.pricing?.groups.flatMap(([, items]) => items) ?? [];
          const method = p.methods.find((x) => x.id === data.selections[p.id]);
          return (
            <div key={p.id}>
              <strong>{lines.find((x) => p.lineIds.includes(x.id))?.product?.name}</strong>
              <p>
                {method
                  ? method.label +
                    ' ? ' +
                    currency(method.charge, config) +
                    (method.days[1] ? ' ? estimated ' + method.days.join('?') + ' days' : '')
                  : 'Shipping confirmation pending'}
              </p>
            </div>
          );
        })}
        {data.mode === 'cart' && <Link to="/cart">Edit selected cart items</Link>}
      </section>
      <form
        className="co-panel co-stack"
        onSubmit={(e) => {
          e.preventDefault();
          void update('/coupons/apply', { code });
        }}
      >
        <h2>Offers</h2>
        <label>
          Coupon code{' '}
          <input required maxLength={64} value={code} onChange={(e) => set(e.target.value)} />
        </label>
        <button disabled={!code.trim() || busy}>Apply</button>
      </form>
      <section className="co-panel co-stack">
        {data.issues.some((i) => i.code === 'PRICE') && (
          <button
            disabled={busy || !data.quote}
            onClick={() => update('', { type: 'ack', quote: data.quote }, 'PATCH')}
          >
            Accept updated estimate{' '}
            {data.priceDelta !== 0 && '(' + currency(data.priceDelta, config) + ')'}
          </button>
        )}
        <button disabled={busy} className="co-link" onClick={() => update('/recalculate')}>
          Refresh prices and stock
        </button>
        <button
          className="sf-button"
          disabled={busy || preparing || data.issues.length > 0}
          onClick={async () => {
            prepare(true);
            setError('');
            try {
              const payment = await startPayment(data.id, token);
              if (useCustomer.getState().session?.token !== token) return;
              sessionStorage.setItem(paymentPointer, payment.id);
              nav('/checkout/payment');
            } catch (e) {
              setError(e instanceof Error ? e.message : 'Could not prepare payment.');
              void update('/validate');
            } finally {
              prepare(false);
            }
          }}
        >
          Prepare payment
        </button>
        {error && <p role="alert">{error}</p>}
        <small>Payment runs in simulation mode.</small>
      </section>
    </div>
  );
}
export function CheckoutSteps({
  data,
  config,
  step,
  busy,
  error,
  update,
  retry,
  cancel,
}: {
  data: View;
  config: Config;
  step: string;
  busy: boolean;
  error: string;
  update: Update;
  retry: () => void;
  cancel: () => void;
}) {
  const [confirm, setConfirm] = useState(false);
  const index = steps.findIndex(([id]) => id === step);
  return (
    <article className="co-stack">
      <header className="co-row co-spread">
        <Logo config={config} />
        <Link to={data.mode === 'cart' ? '/cart' : '/products'}>
          {data.mode === 'cart' ? 'Return to cart' : 'Continue shopping'}
        </Link>
      </header>
      <h1>Checkout</h1>
      <nav aria-label="Checkout progress">
        <ol className="co-stepper">
          <li>
            <Link to="/cart">Cart</Link>
          </li>
          {steps.map(([id, label], i) => (
            <li key={id} aria-current={i === index ? 'step' : undefined}>
              {i < index ? <Link to={'/checkout/' + id}>{label}</Link> : label}
            </li>
          ))}
        </ol>
      </nav>
      {error && (
        <div className="co-warning" role="alert">
          {error} <button onClick={retry}>Refresh checkout</button>
        </div>
      )}
      {data.issues
        .filter(
          (i) =>
            !['ADDRESS', 'SHIPPING'].includes(i.code) ||
            (i.code === 'SHIPPING' && step === 'review'),
        )
        .map((i) => (
          <div className="co-warning" role="status" key={i.code}>
            {i.message} {i.code === 'CART' && <Link to="/cart">Return to cart</Link>}
          </div>
        ))}
      <div className="co-layout">
        <div className="co-stack">
          {step === 'shipping' ? (
            <Shipping data={data} config={config} busy={busy} update={update} />
          ) : step === 'review' ? (
            <Review data={data} config={config} busy={busy} update={update} />
          ) : (
            <AddressStep key={data.id} data={data} busy={busy} update={update} />
          )}
        </div>
        <Summary data={data} config={config} />
      </div>
      <footer className="co-row co-spread">
        <small>Mock checkout ? Use demo contact and address details.</small>
        <button onClick={() => setConfirm(true)}>Cancel checkout</button>
      </footer>
      <ConfirmationDialog
        title="Cancel checkout"
        open={confirm}
        set={setConfirm}
        onConfirm={cancel}
      >
        <p>Discard this checkout session? Cart items remain saved.</p>
      </ConfirmationDialog>
    </article>
  );
}
