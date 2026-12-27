import { z } from 'zod';
import { CartError, removePurchased } from './cart';
import { auth, checkout } from './checkout';
import { onlineMethods } from './payment-config';
import { buildOrder, confirmation } from './storefront-order';
import { commitStorefrontOrder, orderTransaction } from './order-actions';
import { readOrders, orderVersion } from './order-store';
import { orderSettings } from './product-details';
import { paymentMethods } from '@/modules/admin/dashboard/types';
import { key as cartKey } from '@/modules/customer/cart/model';
import type { PaymentContext } from '@/modules/customer/checkout/model';
import type { Attempt, Method, PaymentView } from '@/modules/customer/payment/model';

const key = 'storefront-payments-v1';
const id = z.uuid();
const method = z.enum(paymentMethods);
const outcome = z.enum(['success', 'failed', 'pending', 'cancelled', 'timeout', 'insufficient']);
export const initiation = z
  .object({
    method,
    outcome,
    requestId: id,
    amount: z.int().nonnegative(),
    currency: z.literal('INR'),
  })
  .strict();
const attemptSchema = initiation.extend({
  id,
  created: z.number(),
  updated: z.number(),
  status: z.enum(['processing', 'pending', 'succeeded', 'failed', 'cancelled', 'expired', 'cod']),
  message: z.string().optional(),
  orderId: z.string().optional(),
  reconciliation: z.string().optional(),
  quote: z.string(),
});
const record = z.object({
  id,
  checkoutId: id,
  browser: id,
  owner: z.string().optional(),
  amount: z.int().nonnegative(),
  methods: z.array(method),
  quote: z.string(),
  attempts: z.array(attemptSchema),
});
type Record = z.infer<typeof record>;
type StoredAttempt = z.infer<typeof attemptSchema>;
type Access = { token: string | null; browser: string; mobile: boolean };
const schema = z.record(id, record);
const read = () => schema.parse(JSON.parse(localStorage.getItem(key) ?? '{}'));
const save = (data: ReturnType<typeof read>) =>
  localStorage.setItem(key, JSON.stringify(schema.parse(data)));
const locked = <T>(fn: () => Promise<T>) =>
  globalThis.navigator?.locks ? navigator.locks.request(key, fn) : fn();
const visible = (r: Record, access: Access) =>
  r.owner === auth(access.token)?.id && r.browser === access.browser;
function methodList(c: PaymentContext): Method[] {
  return [...onlineMethods, ...(c.methods.includes('cod') ? ['Cash on Delivery' as const] : [])];
}
function quote(c: PaymentContext) {
  return JSON.stringify([
    c.sessionId,
    c.version,
    c.currency,
    c.summary.payable,
    c.summary.tax,
    c.summary.shipping,
    c.groups.flatMap(([, items]) =>
      items.map((i) => [i.id, i.skuId, i.seller, i.quantity, i.unit]),
    ),
    c.selections,
    c.fulfillment.map((f) => f.methods.find((m) => m.id === c.selections[f.id])),
  ]);
}
async function validate(checkoutId: string, access: Access): Promise<PaymentContext> {
  return (await checkout(checkoutId, access.token, access.browser, access.mobile, {
    type: 'prepare',
  })) as PaymentContext;
}
function attemptView(a: StoredAttempt): Attempt {
  const {
    id,
    method,
    status,
    amount,
    currency,
    created,
    updated,
    message,
    orderId,
    reconciliation,
  } = a;
  return {
    id,
    method,
    status,
    amount,
    currency,
    created,
    updated,
    message,
    orderId,
    reconciliation,
  };
}
function view(r: Record): PaymentView {
  const a = r.attempts.at(-1);
  return {
    id: r.id,
    checkoutId: r.checkoutId,
    amount: r.amount,
    methods: r.methods,
    attempt: a ? attemptView(a) : undefined,
  };
}
const unsettled = (a?: StoredAttempt) =>
  !!a && ['processing', 'pending', 'succeeded', 'cod'].includes(a.status);
export async function eligible(checkoutId: string, access: Access) {
  const c = await validate(checkoutId, access);
  return { methods: methodList(c), amount: c.summary.payable, currency: c.currency };
}
export function paymentSession(checkoutId: string, access: Access) {
  return locked(async () => {
    const data = read(),
      existing = Object.values(data).find((r) => r.checkoutId === checkoutId && visible(r, access));
    if (existing && unsettled(existing.attempts.at(-1))) return view(existing);
    const c = await validate(checkoutId, access);
    if (!orderSettings().allowCreation)
      throw new CartError('Order creation is currently disabled.');
    const r: Record = existing ?? {
      id: crypto.randomUUID(),
      checkoutId,
      browser: access.browser,
      owner: auth(access.token)?.id,
      amount: 0,
      methods: [],
      quote: '',
      attempts: [],
    };
    r.amount = c.summary.payable;
    r.methods = methodList(c);
    r.quote = quote(c);
    data[r.id] = r;
    save(data);
    return view(r);
  });
}
function get(data: ReturnType<typeof read>, id: string, access: Access) {
  const r = data[id];
  if (!r || !visible(r, access)) throw new CartError('Payment session unavailable.', 404);
  return r;
}
function findAttempt(data: ReturnType<typeof read>, attemptId: string, access: Access) {
  const r = Object.values(data).find(
    (x) => x.attempts.some((a) => a.id === attemptId) && visible(x, access),
  );
  if (!r) throw new CartError('Payment attempt unavailable.', 404);
  return { r, a: r.attempts.find((a) => a.id === attemptId)! };
}
export const readPayment = (id: string, access: Access) => view(get(read(), id, access));
function setStatus(a: StoredAttempt, status: Attempt['status'], message?: string) {
  a.status = status;
  a.updated = Date.now();
  a.message = message;
}
async function place(data: ReturnType<typeof read>, r: Record, a: StoredAttempt, access: Access) {
  if (a.orderId) return;
  const previous = orderVersion()
    ? readOrders().orders.find((o) => o.source === 'Storefront' && o.token === r.checkoutId)
    : undefined;
  if (previous) {
    a.orderId = previous.id;
    a.reconciliation = undefined;
    save(data);
    return;
  }
  try {
    const commit = async () => {
      const c = await validate(r.checkoutId, access);
      if (
        quote(c) !== a.quote ||
        a.amount !== c.summary.payable ||
        !methodList(c).includes(a.method)
      )
        throw new CartError(
          'The paid quote and current checkout differ. Review the checkout before reconciliation.',
        );
      orderTransaction(() => {
        const order = commitStorefrontOrder((id, s) => buildOrder(id, s.settings, c, a));
        if (c.mode === 'cart')
          removePurchased(
            c.customer,
            c.groups.flatMap(([, items]) => items),
          );
        a.orderId = order.id;
        a.reconciliation = undefined;
        save(data);
      }, [cartKey, key]);
    };
    if (globalThis.navigator?.locks) await navigator.locks.request(cartKey, commit);
    else await commit();
  } catch (e) {
    a.orderId = undefined;
    a.reconciliation =
      e instanceof Error ? e.message : 'Order commit failed. Try reconciliation again.';
    save(data);
  }
}
async function initiate(
  data: ReturnType<typeof read>,
  r: Record,
  input: z.infer<typeof initiation>,
  access: Access,
) {
  const duplicate = r.attempts.find((a) => a.requestId === input.requestId);
  if (duplicate) return attemptView(duplicate);
  if (unsettled(r.attempts.at(-1)))
    throw new CartError('Resolve the current payment before initiating another.');
  if (!import.meta.env.DEV)
    throw new CartError('Mock payment simulation is available in development only.', 403);
  if (!orderSettings().allowCreation) throw new CartError('Order creation is currently disabled.');
  const c = await validate(r.checkoutId, access);
  if (input.amount !== c.summary.payable || input.currency !== c.currency || quote(c) !== r.quote)
    throw new CartError('Checkout changed. Return to review and confirm the latest total.');
  if (!methodList(c).includes(input.method)) throw new CartError('Payment method unavailable.');
  if (input.outcome === 'insufficient' && input.method !== 'Wallet')
    throw new CartError('Select the test wallet for this outcome.');
  if (input.method === 'Cash on Delivery' && input.outcome !== 'success')
    throw new CartError('COD only supports placing an eligible order.');
  const now = Date.now();
  const a: StoredAttempt = {
    ...input,
    id: crypto.randomUUID(),
    status: input.method === 'Cash on Delivery' ? 'cod' : 'processing',
    created: now,
    updated: now,
    quote: r.quote,
  };
  r.attempts.push(a);
  save(data);
  if (a.status === 'cod') await place(data, r, a, access);
  return attemptView(a);
}
export function begin(id: string, input: z.infer<typeof initiation>, access: Access) {
  return locked(async () => {
    const data = read();
    return initiate(data, get(data, id, access), input, access);
  });
}
export function retry(id: string, input: z.infer<typeof initiation>, access: Access) {
  return locked(async () => {
    const data = read(),
      { r, a } = findAttempt(data, id, access);
    if (!['failed', 'cancelled', 'expired'].includes(a.status))
      throw new CartError('This attempt cannot be retried.');
    return initiate(data, r, input, access);
  });
}
export function progress(
  id: string,
  access: Access,
  action: 'poll' | 'read' | 'cancel' | 'resolve-success' | 'resolve-failed' = 'poll',
) {
  return locked(async () => {
    const data = read(),
      { r, a } = findAttempt(data, id, access);
    if (action === 'read') return attemptView(a);
    if (['processing', 'pending'].includes(a.status)) {
      const elapsed = Date.now() - a.created;
      if (action === 'cancel') setStatus(a, 'cancelled', 'Simulation cancelled.');
      else if (elapsed >= 120000) setStatus(a, 'expired', 'The mock payment timed out.');
      else if (a.status === 'pending' && action.startsWith('resolve') && import.meta.env.DEV)
        setStatus(
          a,
          action === 'resolve-success' ? 'succeeded' : 'failed',
          action === 'resolve-failed' ? 'Simulated provider declined the payment.' : undefined,
        );
      else if (a.status === 'processing' && elapsed >= 1400) {
        switch (a.outcome) {
          case 'success':
            setStatus(a, 'succeeded');
            break;
          case 'failed':
            setStatus(a, 'failed', 'Simulated provider declined the payment.');
            break;
          case 'insufficient':
            setStatus(a, 'failed', 'Insufficient test wallet funds.');
            break;
          case 'cancelled':
            setStatus(a, 'cancelled', 'Simulation cancelled.');
            break;
          case 'timeout':
            setStatus(a, 'expired', 'The mock payment timed out.');
            break;
          default:
            setStatus(a, 'pending', 'Awaiting a simulated provider outcome.');
        }
      }
      save(data);
    }
    if (a.status === 'succeeded' && !a.reconciliation) await place(data, r, a, access);
    return attemptView(a);
  });
}
export function reconcile(checkoutId: string, access: Access) {
  return locked(async () => {
    const data = read(),
      r = Object.values(data).find((x) => x.checkoutId === checkoutId && visible(x, access));
    const a = r?.attempts.at(-1);
    if (!r || !a || !['cod', 'succeeded'].includes(a.status))
      throw new CartError('No eligible payment attempt to place this order.');
    await place(data, r, a, access);
    return attemptView(a);
  });
}
export function orderConfirmation(orderId: string, access: Access) {
  const owner = auth(access.token)?.id;
  const stored = Object.values(read()).find(
    (r) =>
      r.attempts.some((a) => a.orderId === orderId) &&
      r.owner === owner &&
      (owner || r.browser === access.browser),
  );
  const o =
    stored &&
    readOrders().orders.find(
      (x) => x.id === orderId && x.source === 'Storefront' && x.token === stored.checkoutId,
    );
  if (!o) throw new CartError('Order confirmation unavailable.', 404);
  return confirmation(o);
}
