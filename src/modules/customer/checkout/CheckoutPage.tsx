import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Link,
  Navigate,
  useLocation,
  useNavigate,
  useOutletContext,
  useSearchParams,
} from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError } from '@/services/api/client';
import { useCustomer } from '../stores/customer';
import { useCart } from '../cart/useCart';
import { PageSkeleton } from '../components/feedback';
import { Logo } from '../components/common';
import type { Config } from '../types';
import {
  keepPointer,
  getPointer,
  pointer,
  startSession,
  sessionRequest,
  type View,
} from './service';
import { CheckoutSteps } from './Steps';
import './checkout.css';

export default function CheckoutPage() {
  const { config } = useOutletContext<{ config: Config }>(),
    nav = useNavigate(),
    location = useLocation();
  const [params] = useSearchParams(),
    mode = params.get('mode') === 'buy-now' ? 'buy-now' : 'cart';
  const { session, initialized } = useCustomer(),
    token = session?.token,
    customer = session?.id;
  const cart = useCart(),
    client = useQueryClient();
  const active = getPointer();
  const candidate = active && (!active.owner || active.owner === customer) ? active : undefined;
  const claim = !!customer && !!candidate && !candidate.owner;
  const sessionId = candidate?.id;
  const queryKey = useMemo(
    () => [
      customer ? 'customer-private' : 'storefront',
      'checkout',
      customer ?? 'guest',
      sessionId,
    ],
    [customer, sessionId],
  );
  const q = useQuery({
    queryKey,
    queryFn: ({ signal }) => sessionRequest(candidate!.id, token, '', 'GET', undefined, signal),
    enabled: initialized && !!candidate && !claim,
    gcTime: 0,
    retry: false,
  });
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const pending = useRef(false),
    attempt = useRef('');
  const { refetch } = q;
  const expires = q.data?.expires;
  const refreshAt = q.data?.refreshAt;
  const cartVersion = cart?.data?.version;
  useEffect(() => {
    if (!initialized || !sessionId || claim) return;
    function refresh(e: StorageEvent) {
      if (!e.key || e.key.startsWith('commerce-admin-') || e.key === 'storefront-carts-v1')
        void refetch();
    }
    window.addEventListener('storage', refresh);
    return () => window.removeEventListener('storage', refresh);
  }, [initialized, sessionId, claim, refetch]);
  useEffect(() => {
    if (sessionId && !claim && cartVersion !== undefined) void refetch();
  }, [sessionId, claim, cartVersion, refetch]);
  const now = Date.now();
  const data = q.data;
  useEffect(() => {
    if (!expires) return;
    const timeout = window.setTimeout(
      () => void refetch(),
      Math.max(0, Math.min(expires, refreshAt ?? Infinity) - Date.now() + 50),
    );
    return () => clearTimeout(timeout);
  }, [expires, refreshAt, refetch]);
  useEffect(() => {
    if (
      !claim ||
      !candidate ||
      pending.current ||
      cart?.busy ||
      (candidate.mode === 'cart' && (!cart?.data || cart.data.mergePending)) ||
      attempt.current === candidate.id
    )
      return;
    attempt.current = candidate.id;
    pending.current = true;
    void sessionRequest(candidate.id, token, '', 'PATCH', { type: 'claim' })
      .then((result) => {
        if (useCustomer.getState().session?.token !== token) return;
        keepPointer({ id: result.id, mode: result.mode, owner: customer });
        client.setQueryData(queryKey, result);
        nav('/checkout/address', { replace: true });
      })
      .catch((e) => setError(e.message))
      .finally(() => {
        pending.current = false;
      });
  }, [claim, candidate, cart?.busy, cart?.data, token, customer, client, queryKey, nav]);
  async function start() {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      const next = await startSession({ mode: 'cart' }, token);
      if (useCustomer.getState().session?.token !== token) return;
      keepPointer({ id: next.id, mode: next.mode, owner: customer });
      nav('/checkout/address', { replace: true });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not start checkout.');
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  async function update(path: string, body?: unknown, method = 'POST') {
    if (!data || pending.current) return false;
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      await client.cancelQueries({ queryKey });
      const result = await sessionRequest(data.id, token, path, method, body);
      if (useCustomer.getState().session?.token !== token) return false;
      client.setQueryData(queryKey, result);
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update checkout.');
      return false;
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  if (!initialized) return <PageSkeleton />;
  const currentStep = location.pathname.split('/').at(-1);
  const next = '/checkout?mode=' + (candidate?.mode ?? mode);
  const locked = data?.issues.some((i) => i.code === 'AUTH');
  const gone = q.error instanceof ApiError && [404, 410].includes(q.error.status);
  if (currentStep === 'payment')
    return (
      <section className="co-panel">
        <h1>Payment preparation</h1>
        <p>Payment opens in the next phase.</p>
        <Link to="/checkout/review">Return to checkout review</Link>
      </section>
    );
  if (candidate && q.isPending && !claim) return <PageSkeleton />;
  if (!data || gone || data.expires <= now || claim)
    return (
      <section className="co-panel co-stack">
        <Logo config={config} />
        <h1>Checkout</h1>
        {(error || q.isError) && (
          <p role="alert">
            {error || (q.error instanceof Error ? q.error.message : 'Checkout is unavailable.')}
          </p>
        )}
        {claim && !error && (
          <p role="status">
            {cart?.data?.mergePending
              ? 'Guest cart must finish merging before checkout can resume.'
              : 'Restoring checkout?'}
          </p>
        )}
        {q.isError && !gone && <button onClick={() => q.refetch()}>Retry</button>}
        {mode === 'buy-now' && !candidate ? (
          <Link to="/products">Choose a product for Buy Now</Link>
        ) : (
          <button className="sf-button" disabled={busy || cart?.busy} onClick={start}>
            Start checkout with selected cart items
          </button>
        )}
        <Link to="/cart">Return to cart</Link>
      </section>
    );
  if (locked)
    return (
      <section className="co-panel co-stack">
        <h1>Sign in to continue</h1>
        <p>Sign in to complete delivery and billing details.</p>
        <Link className="sf-button" to={'/login?next=' + encodeURIComponent(next)}>
          Sign in
        </Link>
        <Link to={'/register?next=' + encodeURIComponent(next)}>Create account</Link>
        <Link to="/cart">Return to cart</Link>
      </section>
    );
  const canShip =
    !!data.address &&
    !data.issues.some((i) => ['AUTH', 'ADDRESS', 'CART', 'STOCK'].includes(i.code));
  const canReview = canShip && data.stage === 'review';
  if (currentStep === 'checkout') return <Navigate replace to={'/checkout/' + data.stage} />;
  if ((currentStep === 'shipping' || currentStep === 'review') && !canShip)
    return <Navigate replace to="/checkout/address" />;
  if (currentStep === 'review' && !canReview) return <Navigate replace to="/checkout/shipping" />;
  return (
    <CheckoutSteps
      data={data as View}
      config={config}
      step={currentStep ?? 'address'}
      busy={busy}
      error={error}
      update={update}
      retry={() => q.refetch()}
      cancel={async () => {
        if (!data) return;
        try {
          await sessionRequest(data.id, token, '', 'DELETE');
          sessionStorage.removeItem(pointer);
          nav('/cart');
        } catch (e) {
          setError(e instanceof Error ? e.message : 'Could not cancel checkout.');
        }
      }}
    />
  );
}
