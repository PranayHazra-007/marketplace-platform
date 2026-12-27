import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useOutletContext } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CreditCard, LoaderCircle, ShieldCheck } from 'lucide-react';
import { useCustomer } from '../stores/customer';
import { getPointer } from '../checkout/service';
import { Logo } from '../components/common';
import { PageSkeleton } from '../components/feedback';
import { currency } from '../utils';
import type { Config } from '../types';
import {
  begin,
  getPayment,
  paymentId,
  paymentPointer,
  place,
  resolveAttempt,
  startPayment,
  status,
} from './service';
import { outcomeLabels, type Attempt, type Method, type Outcome, type PaymentView } from './model';
import './payment.css';

const examples: Record<Method, string> = {
  UPI: 'Synthetic UPI ID customer@demo',
  'Credit Card': 'Test credit card ending in 4242',
  'Debit Card': 'Test debit card ending in 0012',
  'Net Banking': 'Demo Bank simulator',
  Wallet: 'Demo Wallet simulator',
  'Cash on Delivery': 'Payment collection remains pending after order placement',
};
export default function PaymentPage() {
  const session = useCustomer((s) => s.session),
    initialized = useCustomer((s) => s.initialized),
    token = session?.token;
  const { config } = useOutletContext<{ config: Config }>(),
    nav = useNavigate(),
    location = useLocation();
  const checkout = getPointer(),
    id = paymentId(),
    client = useQueryClient();
  const key = [session ? 'customer-private' : 'storefront', 'payment', session?.id, id];
  const q = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => getPayment(id, token, signal),
    enabled: initialized && !!id,
    gcTime: 0,
    retry: false,
  });
  const data = q.data;
  const [method, setMethod] = useState<Method>(),
    [outcome, setOutcome] = useState<Outcome>('success'),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const lock = useRef(false),
    requestId = useRef<string | undefined>(undefined);
  const a = data?.attempt;
  const customerId = session?.id;
  const activeAttempt = a?.id;
  const running = a?.status === 'pending' || a?.status === 'processing';
  const terminal = a && ['failed', 'cancelled', 'expired'].includes(a.status);
  const chosen = method && data?.methods.includes(method) ? method : data?.methods[0];
  const setAttempt = (attempt: Attempt) =>
    client.setQueryData<PaymentView>(key, (previous) =>
      previous ? { ...previous, attempt } : previous,
    );
  async function update(job: () => Promise<Attempt>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      const attempt = await job();
      if (useCustomer.getState().session?.token === token) setAttempt(attempt);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Payment action unavailable.');
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  useEffect(() => {
    if (!a?.orderId) return;
    void client.invalidateQueries({
      predicate: (q) => q.queryKey[1] === 'cart' || q.queryKey[0] === 'admin',
    });
    nav('/order-success/' + encodeURIComponent(a.orderId), { replace: true });
  }, [a?.orderId, client, nav]);
  const dest = running
    ? '/checkout/payment/pending'
    : terminal
      ? '/checkout/payment/failed'
      : '/checkout/payment';
  useEffect(() => {
    if (data && !a?.orderId && location.pathname !== dest) nav(dest, { replace: true });
  }, [data, a?.orderId, location.pathname, dest, nav]);
  useEffect(() => {
    if (!running || !activeAttempt || busy) return;
    const state = { calls: 0 },
      controller = new AbortController(),
      attemptId = activeAttempt;
    function tick() {
      if (lock.current || state.calls++ >= 45) return;
      void status(attemptId, token, controller.signal)
        .then((result) => {
          if (controller.signal.aborted || useCustomer.getState().session?.token !== token) return;
          client.setQueryData<PaymentView>(
            [customerId ? 'customer-private' : 'storefront', 'payment', customerId, id],
            (prev) => (prev?.attempt?.id === attemptId ? { ...prev, attempt: result } : prev),
          );
        })
        .catch(() => undefined);
    }
    const timer = window.setInterval(tick, 2900);
    return () => {
      clearInterval(timer);
      controller.abort();
    };
  }, [running, activeAttempt, busy, token, client, customerId, id]);
  async function open() {
    if (!checkout || lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      const next = await startPayment(checkout.id, token);
      if (useCustomer.getState().session?.token !== token) return;
      sessionStorage.setItem(paymentPointer, next.id);
      client.setQueryData(
        [session ? 'customer-private' : 'storefront', 'payment', session?.id, next.id],
        next,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not open payment.');
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  if (!initialized || (q.isPending && id)) return <PageSkeleton />;
  const issue = error || (q.isError ? q.error.message : '');
  return (
    <article className="pm-page">
      <header className="pm-row">
        <Logo config={config} />
        <Link to="/checkout/review">Return to review</Link>
      </header>
      <h1>{running ? 'Payment pending' : terminal ? 'Payment attempt ended' : 'Payment'}</h1>
      <div className="pm-note">
        <ShieldCheck size={19} /> Demo payment. No funds are transferred.
      </div>
      {issue && (
        <p className="pm-note" role="alert">
          {issue}
        </p>
      )}
      {!data ? (
        <section className="pm-panel">
          <p>Open payment for a validated checkout.</p>
          {checkout && (
            <button className="sf-button" disabled={busy} onClick={open}>
              Open payment
            </button>
          )}
          <Link to="/cart">Return to cart</Link>
        </section>
      ) : (
        <div className="pm-grid">
          <section className="pm-panel">
            {a && (
              <div className="pm-attempt" aria-live="polite">
                <h2>
                  {running ? (
                    <>
                      <LoaderCircle size={19} className="sf-spin" />{' '}
                      {a.status === 'processing' ? 'Processing' : 'Awaiting outcome'}
                    </>
                  ) : a.reconciliation ? (
                    'Order reconciliation'
                  ) : a.status === 'cod' ? (
                    'COD order pending'
                  ) : a.status === 'succeeded' ? (
                    'Mock payment successful'
                  ) : (
                    a.status
                  )}
                </h2>
                <dl>
                  <div>
                    <dt>Payment session</dt>
                    <dd>{data.id}</dd>
                  </div>
                  <div>
                    <dt>Attempt reference</dt>
                    <dd>{a.id}</dd>
                  </div>
                  <div>
                    <dt>Method</dt>
                    <dd>{a.method}</dd>
                  </div>
                  <div>
                    <dt>Attempted amount</dt>
                    <dd>{currency(a.amount, config)}</dd>
                  </div>
                </dl>
                {a.message && <p role="status">{a.message}</p>}
                {a.reconciliation && (
                  <p role="alert">{a.reconciliation} The existing payment attempt is preserved.</p>
                )}
                {running && (
                  <div className="pm-row">
                    <button
                      className="sf-button"
                      disabled={busy}
                      onClick={() => update(() => status(a.id, token))}
                    >
                      Check status
                    </button>
                    <button
                      disabled={busy}
                      onClick={() => update(() => resolveAttempt(a.id, token))}
                    >
                      Cancel simulation
                    </button>
                    {a.status === 'pending' && import.meta.env.DEV && (
                      <>
                        <button
                          disabled={busy}
                          onClick={() => update(() => resolveAttempt(a.id, token, 'success'))}
                        >
                          Simulate success
                        </button>
                        <button
                          disabled={busy}
                          onClick={() => update(() => resolveAttempt(a.id, token, 'failed'))}
                        >
                          Simulate decline
                        </button>
                      </>
                    )}
                  </div>
                )}
                {(a.status === 'succeeded' || a.status === 'cod') && !a.orderId && (
                  <button
                    className="sf-button"
                    disabled={busy}
                    onClick={() => update(() => place(data.checkoutId, token))}
                  >
                    Retry order placement
                  </button>
                )}
              </div>
            )}
            {(!a || terminal) && (
              <form
                className="pm-options"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!chosen) return;
                  requestId.current ??= crypto.randomUUID();
                  const request = requestId.current;
                  void update(async () => {
                    const result = await begin(
                      data.id,
                      chosen,
                      chosen === 'Cash on Delivery' ? 'success' : outcome,
                      data.amount,
                      request,
                      token,
                      terminal ? a?.id : undefined,
                    );
                    requestId.current = undefined;
                    return result;
                  });
                }}
              >
                <fieldset>
                  <legend>
                    {terminal ? 'Retry or change payment method' : 'Choose a payment method'}
                  </legend>
                  {data.methods.map((m) => (
                    <label className="pm-option" key={m}>
                      <input
                        type="radio"
                        name="payment-method"
                        disabled={busy}
                        checked={chosen === m}
                        onChange={() => {
                          setMethod(m);
                          setOutcome('success');
                          requestId.current = undefined;
                        }}
                      />
                      <span>
                        <strong>{m}</strong>
                        <small>{examples[m]}</small>
                      </span>
                    </label>
                  ))}
                </fieldset>
                {chosen !== 'Cash on Delivery' && import.meta.env.DEV && (
                  <label>
                    Test outcome
                    <select
                      value={outcome}
                      disabled={busy}
                      onChange={(e) => {
                        setOutcome(e.target.value as Outcome);
                        requestId.current = undefined;
                      }}
                    >
                      {Object.entries(outcomeLabels)
                        .filter(([id]) => id !== 'insufficient' || chosen === 'Wallet')
                        .map(([value, label]) => (
                          <option key={value} value={value}>
                            {label}
                          </option>
                        ))}
                    </select>
                  </label>
                )}
                <button className="sf-button" disabled={!chosen || busy}>
                  {busy
                    ? 'Submitting?'
                    : chosen === 'Cash on Delivery'
                      ? 'Place COD order'
                      : terminal
                        ? 'Retry mock payment'
                        : 'Start mock payment'}
                </button>
              </form>
            )}
          </section>
          <aside className="pm-panel pm-summary">
            <CreditCard size={24} />
            <h2>Validated total</h2>
            <strong>{currency(data.amount, config)}</strong>
            <p>Prices, stock and shipping are checked again before the order is committed.</p>
          </aside>
        </div>
      )}
    </article>
  );
}
