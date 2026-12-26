import { sellerStats } from '../data/order-query';
import { sellerRatings } from '../data/reviews-query';
import { readOrders } from '../data/order-store';
import type { SellerPerformanceRecord } from '@/modules/admin/sellers/shared/types';
function performance(row: SellerPerformanceRecord) {
  const stats = sellerStats().get(row.sellerId),
    n = stats?.totalOrders ?? 0,
    rated = sellerRatings().get(row.sellerId)?.rounded ?? null;
  const rate = (v = 0) => (n ? Math.round((v * 10000) / n) / 100 : null);
  return {
    ...row,
    rating: rated,
    period: 'All recorded orders · rates use total seller orders',
    totalOrders: n,
    productCount: metrics(row.sellerId).productCount,
    deliveredOrders: stats?.deliveredOrders ?? 0,
    cancellationRate: rate(stats?.cancelled),
    returnRate: rate(stats?.returned),
    fulfillmentRate: rate(stats?.deliveredOrders),
    commissionMinor: stats?.commissionMinor ?? 0,
    salesMinor: stats?.salesMinor ?? 0,
  };
}
function activity(sellerId: string) {
  return [
    ...readOrders()
      .orders.filter((o) => o.items.some((i) => i.sellerId === sellerId))
      .flatMap((o) =>
        o.events
          .filter((e) => !e.type.includes('note'))
          .map((e) => ({
            id: e.id,
            sellerId,
            event: e.type,
            description: o.id,
            actor: e.by,
            at: e.date,
            entityRef: o.id,
            previousState: e.previous,
            newState: e.next,
          })),
      ),
    ...repo.sellerActivity(sellerId),
  ].sort((a, b) => b.at.localeCompare(a.at));
}
import { delay, http, HttpResponse } from 'msw';
import { env } from '@/config/env';
import { allProducts } from '@/mocks/data/products';
import {
  getInventorySnapshot,
  listStock,
} from '@/modules/admin/inventory/shared/services/repository';
import { SellerRuleError, type SellerFilters } from '@/modules/admin/sellers/shared/types';
import * as repo from '@/modules/admin/sellers/shared/services/repository';
import { listWarehouses } from '@/modules/admin/warehouses/shared/services/repository';

const base = env.apiBaseUrl + '/admin';
const readBody = (request: Request) =>
  request.json().catch(() => null) as Promise<Record<string, unknown> | null>;
const params = (request: Request) => new URL(request.url).searchParams;
const respond = async (work: () => unknown | Promise<unknown>) => {
  await delay(130);
  try {
    return HttpResponse.json((await work()) as never);
  } catch (error) {
    return HttpResponse.json(
      {
        message: error instanceof Error ? error.message : 'Seller mock service failed.',
        field: error instanceof SellerRuleError ? error.field : undefined,
      },
      { status: error instanceof SellerRuleError ? error.status : 500 },
    );
  }
};
function metrics(sellerId: string) {
  const products = allProducts().filter((item) => item.sellerId === sellerId);
  const records = getInventorySnapshot().records.filter((row) => row.sellerId === sellerId);
  return {
    productCount: products.length,
    publishedProducts: products.filter((item) => item.publication === 'published').length,
    pendingProducts: products.filter(
      (item) => item.approval === 'pending-review' || item.approval === 'under-review',
    ).length,
    salesMinor: sellerStats().get(sellerId)?.salesMinor ?? 0,
    rating: sellerRatings().get(sellerId)?.rounded ?? null,
    onHand: records.reduce((sum, row) => sum + row.onHand, 0),
    available: records.reduce(
      (sum, row) => sum + Math.max(0, row.onHand - row.reserved - row.unavailable),
      0,
    ),
    returnRate: null,
  };
}
function sellerFilters(request: Request): SellerFilters {
  const q = params(request);
  return {
    search: q.get('search') ?? '',
    status: q.get('status') ?? 'all',
    verification: q.get('verification') ?? 'all',
    type: q.get('type') ?? 'all',
    category: q.get('category') ?? '',
    state: q.get('state') ?? '',
    city: q.get('city') ?? '',
    tier: q.get('tier') ?? 'all',
    commissionPlan: q.get('commissionPlan') ?? '',
    registeredFrom: q.get('registeredFrom') ?? '',
    registeredTo: q.get('registeredTo') ?? '',
    sort: ([
      'name',
      'code',
      'storeName',
      'registrationDate',
      'accountStatus',
      'verificationStatus',
      'productCount',
    ].includes(q.get('sort') ?? '')
      ? q.get('sort')
      : 'name') as SellerFilters['sort'],
    direction: q.get('direction') === 'desc' ? 'desc' : 'asc',
    page: Math.max(1, Number(q.get('page') ?? 1)),
    pageSize: Math.min(100, Math.max(1, Number(q.get('pageSize') ?? 10))),
  };
}
const filters = (request: Request) => {
  const q = params(request);
  return {
    sellerId: q.get('sellerId') ?? undefined,
    status: q.get('status') ?? undefined,
    search: q.get('search') ?? undefined,
  };
};
export const sellerHandlers = [
  http.get(base + '/sellers/summary', () =>
    respond(() => {
      const products = allProducts();
      const earnings = repo.listEarnings();
      return repo.sellerSummary({
        productCount: products.filter((item) => Boolean(item.sellerId)).length,
        sellerGmvMinor: [...sellerStats().values()].reduce((n, x) => n + x.salesMinor, 0),
        commissionMinor: earnings.reduce((sum, item) => sum + item.commissionMinor, 0),
      });
    }),
  ),
  http.get(base + '/sellers/analytics', () => respond(repo.analytics)),
  http.get(base + '/sellers', ({ request }) =>
    respond(() => repo.listSellers(sellerFilters(request), metrics)),
  ),
  http.get(base + '/sellers/:id/activity', ({ params }) =>
    respond(() => activity(String(params.id))),
  ),
  http.post(base + '/sellers/:id/suspend', async ({ params, request }) =>
    respond(() =>
      readBody(request).then((body) =>
        repo.suspendSeller(String(params.id), {
          reason: String(body?.reason ?? ''),
          effectiveAt: String(body?.effectiveAt ?? ''),
          reviewAt: body?.reviewAt ? String(body.reviewAt) : null,
          notes: String(body?.notes ?? ''),
          restrictions: Array.isArray(body?.restrictions) ? body.restrictions.map(String) : [],
        }),
      ),
    ),
  ),
  http.post(base + '/sellers/:id/reinstate', async ({ params, request }) =>
    respond(() =>
      readBody(request).then((body) =>
        repo.reinstateSeller(String(params.id), String(body?.notes ?? '')),
      ),
    ),
  ),
  http.patch(base + '/sellers/:id/status', async ({ params, request }) =>
    respond(() =>
      readBody(request).then((body) =>
        repo.setSellerStatus(
          String(params.id),
          String(body?.status ?? 'inactive') as Parameters<typeof repo.setSellerStatus>[1],
          String(body?.reason ?? ''),
        ),
      ),
    ),
  ),
  http.get(base + '/sellers/:id', ({ params }) =>
    respond(() => ({
      ...repo.getSeller(String(params.id), metrics),
      activity: activity(String(params.id)),
    })),
  ),
  http.post(base + '/sellers', async ({ request }) =>
    respond(() =>
      readBody(request).then((body) =>
        repo.saveSeller(body as Parameters<typeof repo.saveSeller>[0]),
      ),
    ),
  ),
  http.patch(base + '/sellers/:id', async ({ params, request }) =>
    respond(() =>
      readBody(request).then((body) =>
        repo.saveSeller(body as Parameters<typeof repo.saveSeller>[0], String(params.id)),
      ),
    ),
  ),
  http.get(base + '/seller-applications', ({ request }) =>
    respond(() => repo.listApplications(params(request).get('search') ?? '')),
  ),
  http.get(base + '/seller-applications/:id', ({ params }) =>
    respond(() => repo.applicationDetail(String(params.id))),
  ),
  http.post(base + '/seller-applications/:id/:action', async ({ params, request }) =>
    respond(() =>
      readBody(request).then((body) =>
        repo.reviewApplication(
          String(params.id),
          String(params.action) === 'review'
            ? 'start-review'
            : (String(params.action) as 'approve' | 'reject' | 'request-changes'),
          String(body?.reason ?? ''),
        ),
      ),
    ),
  ),
  http.get(base + '/seller-verification', ({ request }) =>
    respond(() => repo.listDocuments(params(request).get('sellerId') ?? undefined)),
  ),
  http.get(base + '/sellers/:id/documents', ({ params }) =>
    respond(() => repo.listDocuments(String(params.id))),
  ),
  http.patch(base + '/seller-documents/:id/verification', async ({ params, request }) =>
    respond(() =>
      readBody(request).then((body) =>
        repo.reviewDocument(
          String(params.id),
          String(body?.status ?? 'under-review') as 'verified' | 'rejected' | 'under-review',
          String(body?.reason ?? ''),
        ),
      ),
    ),
  ),
  http.get(base + '/seller-stores', ({ request }) =>
    respond(() => repo.listStores(filters(request))),
  ),
  http.get(base + '/seller-stores/:id', ({ params }) =>
    respond(() => {
      const store = repo.listStores({}).find((item) => item.id === String(params.id));
      if (!store) throw new SellerRuleError('Store not found.', 404);
      return store;
    }),
  ),
  http.patch(base + '/seller-stores/:id', async ({ params, request }) =>
    respond(() =>
      readBody(request).then((body) =>
        repo.saveStore(String(params.id), body as Parameters<typeof repo.saveStore>[1]),
      ),
    ),
  ),
  http.get(base + '/sellers/:id/products', ({ params }) =>
    respond(() => allProducts().filter((item) => item.sellerId === String(params.id))),
  ),
  http.get(base + '/sellers/:id/inventory', ({ params }) =>
    respond(
      () =>
        listStock({
          search: '',
          category: '',
          brand: '',
          seller: String(params.id),
          location: '',
          status: 'all',
          type: 'all',
          tracking: 'all',
          backorder: 'all',
          min: '',
          max: '',
          sort: 'product',
          direction: 'asc',
          page: 1,
          pageSize: 100,
        }).items,
    ),
  ),
  http.get(base + '/sellers/:id/warehouses', ({ params }) =>
    respond(() => {
      const seller = repo.getSeller(String(params.id)).seller;
      const rows = listWarehouses({
        search: '',
        type: 'all',
        ownership: 'all',
        seller: '',
        state: '',
        city: '',
        status: 'all',
        utilization: 'all',
        sort: 'name',
        direction: 'asc',
        page: 1,
        pageSize: 100,
      }).items;
      return rows.filter(
        (item) =>
          seller?.warehouseIds.includes(item.id) ||
          (item.ownership === 'seller' && item.sellerId === String(params.id)),
      );
    }),
  ),
  http.get(base + '/commission-rules', () => respond(repo.listRules)),
  http.get(base + '/commission-rules/:id', ({ params }) =>
    respond(() => repo.listRules().find((item) => item.id === String(params.id)) ?? null),
  ),
  http.post(base + '/commission-rules', async ({ request }) =>
    respond(() =>
      readBody(request).then((body) => repo.saveRule(body as Parameters<typeof repo.saveRule>[0])),
    ),
  ),
  http.patch(base + '/commission-rules/:id', async ({ params, request }) =>
    respond(() =>
      readBody(request).then((body) =>
        repo.saveRule(body as Parameters<typeof repo.saveRule>[0], String(params.id)),
      ),
    ),
  ),
  http.post(base + '/commissions/calculate', async ({ request }) =>
    respond(() =>
      readBody(request).then((body) =>
        repo.resolveCommission(body as Parameters<typeof repo.resolveCommission>[0]),
      ),
    ),
  ),
  http.get(base + '/seller-earnings', ({ request }) =>
    respond(() => repo.listEarnings(params(request).get('sellerId') ?? undefined)),
  ),
  http.get(base + '/seller-settlements', ({ request }) =>
    respond(() => repo.listSettlements(params(request).get('sellerId') ?? undefined)),
  ),
  http.get(base + '/seller-settlements/:id', ({ params }) =>
    respond(() => repo.listSettlements().find((item) => item.id === String(params.id)) ?? null),
  ),
  http.post(base + '/seller-settlements/:id/hold', async ({ params, request }) =>
    respond(() =>
      readBody(request).then((body) =>
        repo.settlementAction(String(params.id), 'hold', String(body?.reason ?? '')),
      ),
    ),
  ),
  http.post(base + '/seller-settlements/:id/release-hold', async ({ params }) =>
    respond(() => repo.settlementAction(String(params.id), 'release')),
  ),
  http.get(base + '/seller-performance', () => respond(() => repo.performance().map(performance))),
  http.get(base + '/seller-performance/:id', ({ params }) =>
    respond(() => performance(repo.performance(String(params.id)))),
  ),
  http.get(base + '/seller-disputes', ({ request }) =>
    respond(() => repo.listDisputes(params(request).get('sellerId') ?? undefined)),
  ),
  http.get(base + '/seller-disputes/:id', ({ params }) =>
    respond(() => repo.getDispute(String(params.id))),
  ),
  http.post(base + '/seller-disputes', async ({ request }) =>
    respond(() =>
      readBody(request).then((body) =>
        repo.saveDispute(body as Parameters<typeof repo.saveDispute>[0]),
      ),
    ),
  ),
  http.patch(base + '/seller-disputes/:id', async ({ params, request }) =>
    respond(() =>
      readBody(request).then((body) =>
        repo.saveDispute(body as Parameters<typeof repo.saveDispute>[0], String(params.id)),
      ),
    ),
  ),
  http.get(base + '/seller-reports', ({ request }) =>
    respond(() => {
      const q = params(request);
      return repo.report(q.get('type') ?? 'sellers', {
        sellerId: q.get('sellerId') ?? undefined,
        status: q.get('status') ?? undefined,
        search: q.get('search') ?? undefined,
      });
    }),
  ),
  http.get(base + '/seller-settings', () => respond(repo.settings)),
  http.patch(base + '/seller-settings', async ({ request }) =>
    respond(() =>
      readBody(request).then((body) =>
        repo.saveSettings(body as Parameters<typeof repo.saveSettings>[0]),
      ),
    ),
  ),
];
