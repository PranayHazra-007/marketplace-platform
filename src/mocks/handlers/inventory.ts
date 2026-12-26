import { delay, http, HttpResponse, type JsonBodyType } from 'msw';
import { z } from 'zod';
import { env } from '@/config/env';
import {
  analytics,
  createDocument,
  createReservation,
  createStockCount,
  getInventorySnapshot,
  inventoryForSku,
  inventorySettings,
  listAlerts,
  listDocuments,
  listLocations,
  listStock,
  listReservations,
  movementDetail,
  movements,
  postDocument,
  reconcileStockCount,
  reportRows,
  reservationAction,
  updateDocument,
  reverseMovement,
  saveSettings,
  setAlertStatus,
  stockCounts,
  summary,
  updateSkuSettings,
  updateStockCount,
  valuation,
} from '../data/inventory';
import { InventoryRuleError } from '@/modules/admin/inventory/shared/types';
import type { InventoryFilters } from '@/modules/admin/inventory/shared/types';

const base = env.apiBaseUrl + '/admin/inventory';
const body = (request: Request) =>
  request.json().catch(() => null) as Promise<Record<string, unknown> | null>;
async function respond(work: () => unknown | Promise<unknown>) {
  await delay(160);
  try {
    return HttpResponse.json((await work()) as JsonBodyType);
  } catch (error) {
    if (error instanceof InventoryRuleError)
      return HttpResponse.json(
        { message: error.message, field: error.field },
        { status: error.status },
      );
    return HttpResponse.json(
      { message: 'The inventory service could not complete the request.' },
      { status: 500 },
    );
  }
}
function filters(request: Request): InventoryFilters {
  const params = new URL(request.url).searchParams;
  return {
    search: params.get('search') ?? '',
    category: params.get('category') ?? '',
    brand: params.get('brand') ?? '',
    seller: params.get('seller') ?? '',
    location: params.get('location') ?? '',
    status: params.get('status') ?? 'all',
    type: params.get('type') ?? 'all',
    tracking: params.get('tracking') ?? 'all',
    backorder: params.get('backorder') ?? 'all',
    min: params.get('min') ?? '',
    max: params.get('max') ?? '',
    sort: z
      .enum(['product', 'sku', 'onHand', 'available', 'reserved', 'updatedAt'])
      .catch('product')
      .parse(params.get('sort')),
    direction: params.get('direction') === 'desc' ? 'desc' : 'asc',
    page: Math.max(1, Number(params.get('page') ?? 1)),
    pageSize: Math.min(100, Math.max(1, Number(params.get('pageSize') ?? 20))),
  };
}
const documentType = (value: 'receipt' | 'issue' | 'adjustment') => () =>
  respond(() => listDocuments(value));

export const inventoryHandlers = [
  http.get(base + '/summary', () => respond(summary)),
  http.get(base + '/analytics', () => respond(analytics)),
  http.get(base + '/locations', () => respond(listLocations)),
  http.get(base + '/stock', ({ request }) => respond(() => listStock(filters(request)))),
  http.get(base + '/stock/:skuId', ({ params }) =>
    respond(() => inventoryForSku(String(params.skuId))),
  ),
  http.patch(base + '/stock/:skuId/settings', async ({ params, request }) =>
    respond(() =>
      body(request).then((value) =>
        updateSkuSettings(
          String(params.skuId),
          (value ?? {}) as Parameters<typeof updateSkuSettings>[1],
        ),
      ),
    ),
  ),
  http.get(base + '/receipts', documentType('receipt')),
  http.post(base + '/receipts', async ({ request }) =>
    respond(() =>
      body(request).then((value) =>
        createDocument('receipt', (value ?? {}) as Parameters<typeof createDocument>[1]),
      ),
    ),
  ),
  http.patch(base + '/receipts/:id', async ({ params, request }) =>
    respond(() =>
      body(request).then((value) =>
        updateDocument(
          'receipt',
          String(params.id),
          (value ?? {}) as Parameters<typeof updateDocument>[2],
        ),
      ),
    ),
  ),
  http.post(base + '/receipts/:id/post', ({ params }) =>
    respond(() => postDocument('receipt', String(params.id))),
  ),
  http.get(base + '/issues', documentType('issue')),
  http.post(base + '/issues', async ({ request }) =>
    respond(() =>
      body(request).then((value) =>
        createDocument('issue', (value ?? {}) as Parameters<typeof createDocument>[1]),
      ),
    ),
  ),
  http.patch(base + '/issues/:id', async ({ params, request }) =>
    respond(() =>
      body(request).then((value) =>
        updateDocument(
          'issue',
          String(params.id),
          (value ?? {}) as Parameters<typeof updateDocument>[2],
        ),
      ),
    ),
  ),
  http.post(base + '/issues/:id/post', ({ params }) =>
    respond(() => postDocument('issue', String(params.id))),
  ),
  http.get(base + '/adjustments', documentType('adjustment')),
  http.post(base + '/adjustments', async ({ request }) =>
    respond(() =>
      body(request).then((value) =>
        createDocument('adjustment', (value ?? {}) as Parameters<typeof createDocument>[1]),
      ),
    ),
  ),
  http.post(base + '/adjustments/:id/post', ({ params }) =>
    respond(() => postDocument('adjustment', String(params.id))),
  ),
  http.get(base + '/reservations', () => respond(() => getInventorySnapshot().reservations)),
  http.post(base + '/reservations', async ({ request }) =>
    respond(() =>
      body(request).then((value) =>
        createReservation((value ?? {}) as Parameters<typeof createReservation>[0]),
      ),
    ),
  ),
  ...(['release', 'fulfill', 'cancel', 'expire'] as const).map((action) =>
    http.post(base + '/reservations/:id/' + action, async ({ params, request }) =>
      respond(() =>
        body(request).then((value) => {
          const id = String(params.id);
          if (
            listReservations().some((r) => r.id === id && r.referenceType === 'Warehouse outbound')
          )
            throw Error('Manage this reservation through its warehouse outbound task.');
          return reservationAction(id, action, Number(value?.quantity) || undefined);
        }),
      ),
    ),
  ),
  http.get(base + '/movements', ({ request }) =>
    respond(() =>
      movements({
        search: new URL(request.url).searchParams.get('search') ?? '',
        type: new URL(request.url).searchParams.get('type') ?? 'all',
        location: new URL(request.url).searchParams.get('location') ?? 'all',
        page: Number(new URL(request.url).searchParams.get('page') ?? 1),
        pageSize: Number(new URL(request.url).searchParams.get('pageSize') ?? 20),
      }),
    ),
  ),
  http.get(base + '/movements/:id', ({ params }) =>
    respond(() => movementDetail(String(params.id))),
  ),
  http.post(base + '/movements/:id/reverse', async ({ params, request }) =>
    respond(() =>
      body(request).then((value) =>
        reverseMovement(String(params.id), String(value?.reason ?? '')),
      ),
    ),
  ),
  http.get(base + '/stock-counts', () => respond(stockCounts)),
  http.post(base + '/stock-counts', async ({ request }) =>
    respond(() =>
      body(request).then((value) =>
        createStockCount((value ?? {}) as Parameters<typeof createStockCount>[0]),
      ),
    ),
  ),
  http.patch(base + '/stock-counts/:id', async ({ params, request }) =>
    respond(() =>
      body(request).then((value) =>
        updateStockCount(
          String(params.id),
          (value?.lines ?? []) as Parameters<typeof updateStockCount>[1],
        ),
      ),
    ),
  ),
  http.post(base + '/stock-counts/:id/reconcile', ({ params }) =>
    respond(() => reconcileStockCount(String(params.id))),
  ),
  http.get(base + '/alerts', () => respond(listAlerts)),
  http.patch(base + '/alerts/:id', async ({ params, request }) =>
    respond(() =>
      body(request).then((value) =>
        setAlertStatus(String(params.id), String(value?.status) as 'acknowledged' | 'dismissed'),
      ),
    ),
  ),
  http.get(base + '/valuation', () => respond(valuation)),
  http.get(base + '/reports', ({ request }) =>
    respond(() => {
      const url = new URL(request.url);
      return reportRows(url.searchParams.get('type') ?? 'stock', filters(request));
    }),
  ),
  http.get(base + '/settings', () => respond(inventorySettings)),
  http.patch(base + '/settings', async ({ request }) =>
    respond(() =>
      body(request).then((value) =>
        saveSettings((value ?? {}) as Parameters<typeof saveSettings>[0]),
      ),
    ),
  ),
];
