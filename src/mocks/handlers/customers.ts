import { delay, http, HttpResponse } from 'msw';
import { ZodError } from 'zod';
import { env } from '@/config/env';
import type {
  Command,
  Address,
  Adjustment,
  Restriction,
} from '@/modules/admin/customers/shared/domain';
import { paths, type Dataset, type Query } from '@/modules/admin/customers/shared/contracts';
import { customerData } from '../data/customers';
import { commit as commitCustomer } from '../data/customer-actions';
import { linkedWalletPayment } from '../data/payment-store';
import { detail, queryCustomers } from '../data/customer-query';
const base = env.apiBaseUrl + '/admin/';
/** Reversing an order's wallet debit here would leave its payment unmatched. */
function commit(cmd: Command) {
  if (cmd.action === 'adjust' && cmd.data.reverse && linkedWalletPayment(cmd.data.reverse))
    throw Error('This debit pays for an order. Reverse it from Payments › Wallet Payments.');
  return commitCustomer(cmd);
}
async function serve(fn: () => unknown) {
  await delay(140);
  try {
    const result = await fn();
    if (!result) throw Error('Record not found');
    return HttpResponse.json(result);
  } catch (e) {
    return HttpResponse.json(
      {
        message:
          e instanceof ZodError
            ? e.issues.map((i) => i.path.join('.') + ' ' + i.message).join(', ')
            : e instanceof Error
              ? e.message
              : 'Invalid operation',
      },
      { status: 422 },
    );
  }
}
const sets: Dataset[] = [
  'customers/summary',
  'customers/analytics',
  'customers/purchase-history',
  'customers',
  'customer-activity',
  'customer-reports',
  'customer-wallets',
  'transactions',
  'rewards',
  'customer-addresses',
  'customer-groups',
  'customer-segments',
];
const scoped = [
  http.get(base + 'customers/:id/addresses', ({ params }) =>
    serve(() => detail(String(params.id)).addresses),
  ),
  http.get(base + 'customers/:id/wallet', ({ params }) =>
    serve(() => {
      const d = detail(String(params.id));
      return { ...d.wallet, balanceMinor: Math.round(d.person.balance * 100) };
    }),
  ),
  http.get(base + 'customers/:id/notes', ({ params }) =>
    serve(() => detail(String(params.id)).notes),
  ),
  ...Object.entries({
    'purchase-history': 'customers/purchase-history',
    'wallet/transactions': 'transactions',
    rewards: 'rewards',
    activity: 'customer-activity',
  } as const).map(([suffix, resource]) =>
    http.get(base + 'customers/:id/' + suffix, ({ params, request }) =>
      serve(() => {
        const customerId = String(params.id);
        detail(customerId);
        return queryCustomers({
          resource,
          filters: { ...Object.fromEntries(new URL(request.url).searchParams), customerId },
        });
      }),
    ),
  ),
  ...Object.entries({
    suspend: 'Suspended',
    block: 'Blocked',
    reinstate: 'Active',
    close: 'Closed',
  } as const).map(([suffix, status]) =>
    http.post(base + 'customers/:id/' + suffix, ({ params, request }) =>
      serve(async () => {
        const id = String(params.id);
        if (suffix === 'reinstate' && !['Suspended', 'Blocked'].includes(detail(id).person.status))
          throw Error('Account is not restricted');
        return commit({
          action: 'status',
          id,
          data: { ...((await request.json()) as Restriction), status },
        });
      }),
    ),
  ),
  http.post(base + 'customers/:id/addresses', ({ params, request }) =>
    serve(async () =>
      commit({
        action: 'address',
        data: { ...((await request.json()) as Address), id: '', customerId: String(params.id) },
      }),
    ),
  ),
  http.post(base + 'customer-groups/:id/members', ({ params, request }) =>
    serve(async () =>
      commit({
        action: 'bulk',
        operation: 'Assign',
        ids: ((await request.json()) as { ids: string[] }).ids,
        value: String(params.id),
      }),
    ),
  ),
  http.delete(base + 'customer-groups/:id/members/:customerId', ({ params }) =>
    serve(() =>
      commit({
        action: 'bulk',
        operation: 'Remove',
        ids: [String(params.customerId)],
        value: String(params.id),
      }),
    ),
  ),
  ...Object.entries({
    'wallet/adjustments': 'Wallet',
    'reward-adjustments': 'Rewards',
  } as const).map(([suffix, ledger]) =>
    http.post(base + 'customers/:id/' + suffix, ({ params, request }) =>
      serve(async () =>
        commit({
          action: 'adjust',
          id: String(params.id),
          data: { ...((await request.json()) as Adjustment), ledger },
        }),
      ),
    ),
  ),
  http.post(base + 'wallet-transactions/:id/reverse', ({ params, request }) =>
    serve(async () => {
      const original = customerData().state.entries.find(
        (e) => e.id === params.id && e.ledger === 'Wallet',
      );
      if (!original) throw Error('Transaction not found');
      const { reason } = (await request.json()) as { reason: string };
      return commit({
        action: 'adjust',
        id: original.customerId,
        data: {
          ledger: 'Wallet',
          amount: 0,
          reason,
          notes: '',
          expires: '',
          reference: 'REV-' + original.id,
          type: 'Corrective reversal',
          reverse: original.id,
        },
      });
    }),
  ),
  http.post(base + 'customers/:id/notes', ({ params, request }) =>
    serve(async () => {
      const { category, content } = (await request.json()) as { category: string; content: string };
      return commit({ action: 'note', id: String(params.id), category, content, noteId: '' });
    }),
  ),
];
export const customerHandlers = [
  ...scoped,
  ...sets.map((resource) =>
    http.get(base + resource, ({ request }) =>
      serve(() =>
        queryCustomers({
          resource,
          filters: Object.fromEntries(new URL(request.url).searchParams),
        }),
      ),
    ),
  ),
  http.get(base + 'customer-settings', () =>
    serve(() => {
      const { settings, groups, segments, tiers } = customerData().state;
      return { settings, groups, segments, tiers };
    }),
  ),
  http.get(base + 'loyalty-tiers', () => serve(() => customerData().state.tiers)),
  http.get(base + 'customers/:id', ({ params }) => serve(() => detail(String(params.id)))),
  ...(['addresses', 'groups', 'segments'] as const).map((k) =>
    http.get(base + 'customer-' + k + '/:id', ({ params }) =>
      serve(() => customerData().state[k].find((x) => x.id === params.id)),
    ),
  ),
  http.post(base + 'customer-segments/preview', ({ request }) =>
    serve(async () => queryCustomers((await request.json()) as Query)),
  ),
  ...Array.from(new Set(Object.values(paths))).flatMap((path) => [
    http.post(base + path, ({ request }) => write(request, path)),
    http.patch(base + path + (path === 'customer-settings' ? '' : '/:id'), ({ request, params }) =>
      write(request, path, String(params.id ?? '')),
    ),
    http.delete(base + path + '/:id', ({ request, params }) =>
      write(request, path, String(params.id)),
    ),
  ]),
];
function write(request: Request, path: string, id = '') {
  return serve(async () => {
    const cmd =
      request.method === 'DELETE'
        ? {
            action:
              path === 'customer-groups'
                ? ('deleteGroup' as const)
                : path === 'customer-segments'
                  ? ('deleteSegment' as const)
                  : ('deleteAddress' as const),
            id,
          }
        : ((await request.json()) as Command);
    if (
      paths[cmd.action] !== path ||
      (id && id !== ('id' in cmd ? cmd.id : 'data' in cmd && 'id' in cmd.data ? cmd.data.id : ''))
    )
      throw Error('Invalid operation or record ID');
    return commit(cmd);
  });
}
