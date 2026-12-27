import { demoZones } from './payment-config';
import { z } from 'zod';
import { current } from './customer-auth';
import { CartError, cart, cartCatalog } from './cart';
import { customerData } from './customers';
import { commit } from './customer-actions';
import { delivery, orderSettings, type Zone } from './product-details';
import { groups, pricing, type CheckoutContext } from '@/modules/customer/cart/model';
import {
  addressInput,
  checkoutKey,
  sessionDuration,
  type AddressInput,
  type Fulfillment,
  type Intent,
  type Issue,
  type PaymentContext,
  type Session,
  type Selected,
} from '@/modules/customer/checkout/model';
const id = z.uuid();
const str = z.string().min(1).max(240);
const stored = z.object({
  id,
  owner: str.optional(),
  browser: id,
  version: z.int().nonnegative(),
  created: z.number(),
  updated: z.number(),
  expires: z.number(),
  mode: z.enum(['cart', 'buy-now']),
  cartId: id,
  cartVersion: z.int().nonnegative(),
  selected: z
    .array(
      z.object({
        id,
        productId: str,
        seller: str,
        variantId: str.optional(),
        quantity: z.int().positive(),
      }),
    )
    .min(1)
    .max(200),
  address: addressInput.optional(),
  billing: addressInput.optional(),
  email: z.email().or(z.literal('')),
  notes: z.string().max(400),
  selections: z.record(z.string(), z.string()),
  acknowledged: z.string(),
});
type Draft = z.infer<typeof stored>;
type Action =
  | { type: 'address'; address: AddressInput; email: string; billing?: AddressInput; notes: string }
  | { type: 'billing'; billing?: AddressInput }
  | { type: 'method'; group: string; method: string }
  | { type: 'ack'; quote: string }
  | { type: 'validate' | 'delete' | 'prepare' | 'claim' };
const storage = z.record(id, stored);
export function auth(token: string | null) {
  if (token === null) return undefined;
  try {
    return current(token);
  } catch {
    throw new CartError('Sign in again to continue.', 401);
  }
}
const read = () => storage.parse(JSON.parse(localStorage.getItem(checkoutKey) ?? '{}'));
function write(data: ReturnType<typeof read>) {
  localStorage.setItem(checkoutKey, JSON.stringify(storage.parse(data)));
}
function lock<T>(run: () => Promise<T>) {
  return globalThis.navigator?.locks ? navigator.locks.request(checkoutKey, run) : run();
}
export function addresses(
  token: string | null,
  input?: { method: 'save'; id?: string; value: AddressInput } | { method: 'delete'; id: string },
) {
  const customer = auth(token);
  if (!customer) throw new CartError('Sign in to manage saved addresses.', 401);
  const list = () => customerData().state.addresses.filter((a) => a.customerId === customer.id);
  if (input) {
    if (input.id && !list().some((a) => a.id === input.id))
      throw new CartError('Address unavailable.', 404);
    if (
      input.method === 'delete' &&
      list().some((a) => a.id === input.id && (a.defaultShipping || a.defaultBilling))
    )
      throw new CartError('Clear address defaults before deleting.');
    if (
      input.method === 'save' &&
      !input.id &&
      list().filter((a) => a.active).length >= customerData().state.settings.maxAddresses
    )
      throw new CartError('Saved address limit reached.');
    if (input.method === 'delete') commit({ action: 'deleteAddress', id: input.id }, 'Customer');
    else
      commit(
        {
          action: 'address',
          data: {
            ...input.value,
            id: input.id ?? '',
            customerId: customer.id,
            active: true,
            shipping: true,
            billing: true,
          },
        },
        'Customer',
      );
  }
  return list().flatMap((a) => {
    if (!a.active) return [];
    const value = addressInput.safeParse(a);
    return value.success ? [{ ...value.data, id: a.id }] : [];
  });
}
const refs = (ctx: CheckoutContext) =>
  ctx.groups.flatMap(([, lines]) =>
    lines.map(({ id, productId, variantId, seller, quantity }): Selected => ({
      id,
      productId,
      variantId,
      seller,
      quantity,
    })),
  );
function signature(ref: Selected, withId: boolean) {
  return JSON.stringify([
    ref.productId,
    ref.variantId,
    ref.seller,
    ref.quantity,
    withId ? ref.id : null,
  ]);
}
const sameSelection = (a: Selected[], b: Selected[], withId: boolean) =>
  JSON.stringify(a.map((x) => signature(x, withId)).sort()) ===
  JSON.stringify(b.map((x) => signature(x, withId)).sort());
const quote = (ctx: CheckoutContext) =>
  JSON.stringify([
    ctx.summary.payable,
    ctx.groups.flatMap(([, lines]) => lines.map((x) => [x.id, x.unit, x.quantity])).sort(),
  ]);
export async function fulfillment(
  ctx: CheckoutContext,
  address: AddressInput | undefined,
  zones: Zone[] = [],
): Promise<Fulfillment[]> {
  return Promise.all(
    ctx.groups.flatMap(([seller, lines]) =>
      lines.map(async (item) => {
        const base = { id: item.id, seller, lineIds: [item.id] };
        if (!item.physical)
          return {
            ...base,
            status: 'available',
            methods: [
              { id: 'digital', label: 'Digital delivery', charge: 0, days: [0, 0], cod: false },
            ],
          } as Fulfillment;
        if (!address || !zones.length)
          return { ...base, status: 'unknown', methods: [] } as Fulfillment;
        const result = await delivery(
          {
            slug: item.product!.slug,
            skuId: item.skuId ?? '',
            pin: address.pin,
            quantity: item.quantity,
          },
          zones,
        );
        return {
          ...base,
          status: result.status,
          methods:
            result.status === 'available' && result.days && result.charge !== undefined
              ? [
                  {
                    id: 'standard',
                    label: 'Standard delivery',
                    charge: result.charge,
                    days: result.days,
                    cod: !!result.cod,
                  },
                ]
              : [],
        };
      }),
    ),
  );
}
async function resolve(d: Draft, token: string | null, mobile: boolean, zones?: Zone[]) {
  const issues: Issue[] = [];
  const customer = auth(token);
  if (!customer && orderSettings().requireCustomer)
    issues.push({ code: 'AUTH', message: 'Sign in or register to continue checkout.' });
  const live = await cartCatalog(token, mobile);
  let context: CheckoutContext | undefined;
  try {
    const items = d.selected.map((line) =>
      live.expand({ ...line, selected: true, price: 0, added: d.created }),
    );
    if (items.some((i) => i.issue))
      throw new CartError(
        items
          .filter((i) => i.issue)
          .map((i) => [i.product?.name, i.issue].filter(Boolean).join(' ? '))
          .join('. '),
      );
    const summary = pricing({
      id: d.cartId,
      version: d.cartVersion,
      items,
      saved: [],
      pin: d.address?.pin ?? '',
      mergePending: false,
      rate: live.settings.taxBasisPoints,
    });
    if (summary.payable < live.settings.minimumMinor)
      throw new CartError('The subtotal is below the configured order minimum.');
    context = {
      cartId: d.cartId,
      version: d.cartVersion,
      customer: customer?.id,
      groups: groups(items),
      summary,
      pin: d.address?.pin ?? '',
      provisional: true,
    };
  } catch (e) {
    if (!(e instanceof CartError)) throw e;
    issues.push({ code: 'STOCK', message: e.message });
  }
  if (d.mode === 'cart') {
    try {
      const source = (await cart(
        token,
        mobile,
        undefined,
        undefined,
        'checkout',
        live,
      )) as CheckoutContext;
      if (source.cartId !== d.cartId || !sameSelection(d.selected, refs(source), true))
        throw new CartError(
          'Selected items or quantities changed. Return to cart and start checkout again.',
        );
    } catch (e) {
      if (!(e instanceof CartError)) throw e;
      issues.push({ code: 'CART', message: e.message });
    }
  }
  if (!d.address || !d.email)
    issues.push({ code: 'ADDRESS', message: 'Enter valid contact and delivery details.' });
  const parcels = context
    ? await fulfillment(
        context,
        d.address,
        zones ?? demoZones.filter((zone) => !!d.address && zone.pins.includes(d.address.pin)),
      )
    : [];
  const selectedMethods = parcels.map((p) => p.methods.find((m) => m.id === d.selections[p.id]));
  const shipping =
    parcels.length && selectedMethods.every(Boolean)
      ? selectedMethods.reduce((total, m) => total + (m?.charge ?? 0), 0)
      : null;
  if (shipping === null)
    issues.push({
      code: 'SHIPPING',
      message: parcels.some((p) => p.status === 'unknown')
        ? 'Delivery coverage and fees are unconfirmed for this destination.'
        : parcels.some((p) => p.status === 'unavailable')
          ? 'Delivery is unavailable for one or more items.'
          : 'Choose a delivery option for every fulfillment group.',
    });
  const changed = !!context && quote(context) !== d.acknowledged;
  if (changed)
    issues.push({
      code: 'PRICE',
      message: 'Prices changed. Review and acknowledge the updated estimate.',
    });
  const prior = JSON.parse(d.acknowledged)[0] as number;
  const stage = issues.some((i) => ['AUTH', 'ADDRESS', 'STOCK', 'CART'].includes(i.code))
    ? 'address'
    : shipping === null && parcels.every((p) => p.status === 'available')
      ? 'shipping'
      : 'review';
  const view: Session = {
    id: d.id,
    mode: d.mode,
    version: d.version,
    created: d.created,
    updated: d.updated,
    expires: d.expires,
    address: d.address,
    billing: d.billing ?? d.address,
    contactEmail: d.email,
    notes: d.notes,
    selections: d.selections,
    fulfillment: parcels,
    pricing: context,
    shipping,
    issues,
    refreshAt: live.refresh(),
    priceDelta: context ? context.summary.payable - prior : 0,
    stage,
  };
  return view;
}
export async function startCheckout(
  intent: Intent,
  token: string | null,
  browser: string,
  mobile: boolean,
) {
  const who = auth(token);
  const context = (await cart(
    token,
    mobile,
    undefined,
    intent.mode === 'buy-now' ? intent : undefined,
    'checkout',
  )) as CheckoutContext;
  const now = Date.now();
  const draft: Draft = {
    id: crypto.randomUUID(),
    owner: who?.id,
    browser,
    version: 1,
    created: now,
    updated: now,
    expires: now + sessionDuration,
    mode: intent.mode,
    cartId: context.cartId,
    cartVersion: context.version,
    selected: refs(context),
    email: who?.email ?? '',
    notes: '',
    selections: {},
    acknowledged: quote(context),
  };
  return lock(async () => {
    const data = read();
    for (const [key, x] of Object.entries(data))
      if (
        x.expires <= now ||
        (x.browser === browser && x.owner === draft.owner && x.mode === draft.mode)
      )
        delete data[key];
    const view = await resolve(draft, token, mobile);
    data[draft.id] = draft;
    write(data);
    return view;
  });
}
export async function checkout(
  checkoutId: string,
  token: string | null,
  browser: string,
  mobile: boolean,
  action?: Action,
  zones?: Zone[],
) {
  const run = async () => {
    const who = auth(token),
      data = read(),
      d = data[checkoutId];
    const claim = action?.type === 'claim' && !!d && !d.owner && !!who && d.browser === browser;
    if (!d || d.browser !== browser || (!claim && d.owner !== who?.id))
      throw new CartError('Checkout session unavailable.', 404);
    if (d.expires <= Date.now())
      throw new CartError(
        'Checkout session expired. Start again for current prices and stock.',
        410,
      );
    if (action?.type === 'delete') {
      delete data[checkoutId];
      write(data);
      return { deleted: true };
    }
    if (claim) {
      if (d.mode === 'cart') {
        const context = (await cart(
          token,
          mobile,
          undefined,
          undefined,
          'checkout',
        )) as CheckoutContext;
        if (!sameSelection(d.selected, refs(context), false))
          throw new CartError('Cart selection changed after signing in. Start checkout again.');
        d.selected = refs(context);
        d.cartId = context.cartId;
        d.cartVersion = context.version;
      }
      d.owner = who.id;
      d.email = who.email;
      d.address = undefined;
      d.billing = undefined;
      d.notes = '';
      d.selections = {};
    }
    if (action?.type === 'address' || action?.type === 'billing') {
      if (!who && orderSettings().requireCustomer) throw new CartError('Sign in to continue.', 403);
      if (action.type === 'address') {
        if (JSON.stringify(d.address) !== JSON.stringify(action.address)) d.selections = {};
        d.address = action.address;
        d.email = action.email;
        d.notes = action.notes;
      }
      d.billing = action.billing;
    }
    let view = await resolve(d, token, mobile, zones);
    if (action?.type === 'method') {
      const group = view.fulfillment.find((x) => x.id === action.group);
      if (
        !d.address ||
        !group?.methods.some((m) => m.id === action.method) ||
        view.stage === 'address'
      )
        throw new CartError('This delivery method is unavailable.');
      d.selections[group.id] = action.method;
      view = await resolve(d, token, mobile, zones);
    }
    if (action?.type === 'ack') {
      if (!view.pricing || action.quote !== quote(view.pricing))
        throw new CartError('The quote changed again. Refresh and review the latest totals.');
      d.acknowledged = action.quote;
      view = await resolve(d, token, mobile, zones);
    }
    if (action?.type === 'prepare') {
      if (view.issues.length || !view.pricing || !d.address || view.shipping === null)
        throw new CartError(view.issues[0]?.message ?? 'Checkout is incomplete.');
      const cod =
        orderSettings().allowCOD &&
        view.fulfillment.every((p) => p.methods.some((m) => m.id === d.selections[p.id] && m.cod));
      const result: PaymentContext = {
        sessionId: d.id,
        version: d.version,
        mode: d.mode,
        customer: d.owner,
        contactEmail: d.email,
        address: d.address,
        billing: d.billing ?? d.address,
        notes: d.notes,
        groups: view.pricing.groups,
        fulfillment: view.fulfillment,
        selections: d.selections,
        summary: {
          ...view.pricing.summary,
          shipping: view.shipping,
          payable: view.pricing.summary.payable + view.shipping,
        },
        methods: cod ? ['cod'] : [],
        currency: 'INR',
        validatedAt: Date.now(),
        provisional: true,
      };
      return result;
    }
    if (action && action.type !== 'validate') {
      d.version++;
      d.updated = Date.now();
      write(data);
      view.version = d.version;
      view.updated = d.updated;
    }
    return { ...view, quote: view.pricing ? quote(view.pricing) : undefined };
  };
  return action ? lock(run) : run();
}
