import { linkedOutbound } from '../data/order-actions';
import { delay, http, HttpResponse, type JsonBodyType } from 'msw';
import { z } from 'zod';
import { env } from '@/config/env';
import { WarehouseRuleError } from '@/modules/admin/warehouses/shared/types';
import type { WarehouseFilters } from '@/modules/admin/warehouses/shared/types';
import * as repo from '@/modules/admin/warehouses/shared/services/repository';

const base = env.apiBaseUrl + '/admin';
const body = (request: Request) =>
  request.json().catch(() => null) as Promise<Record<string, unknown> | null>;
async function respond(work: () => unknown | Promise<unknown>) {
  await delay(140);
  try {
    return HttpResponse.json((await work()) as JsonBodyType);
  } catch (error) {
    if (error instanceof WarehouseRuleError)
      return HttpResponse.json(
        { message: error.message, field: error.field },
        { status: error.status },
      );
    // Order rules throw a plain Error with a message for the administrator.
    if (error instanceof Error && error.constructor === Error)
      return HttpResponse.json({ message: error.message }, { status: 409 });
    return HttpResponse.json(
      { message: 'The warehouse service could not complete this request.' },
      { status: 500 },
    );
  }
}
/** A return to origin moves stock and order units together, so only RTO Management may process it. */
const directInbound = (id: string) => {
  const source = repo.inboundDetail(id).sourceReference;
  if (source.startsWith('RTO-'))
    throw new WarehouseRuleError('Process this return from Shipping, RTO Management.', 409);
  if (source.startsWith('RET-'))
    throw new WarehouseRuleError('Process this return from Returns & Refunds.', 409);
  return id;
};
/** A replacement keeps its own stage beside the task. */
const directOutbound = (id: string) => {
  if (repo.outboundDetail(id).sourceReference.startsWith('RPL-'))
    throw new WarehouseRuleError('Process this replacement from Returns & Refunds.', 409);
  return id;
};
const query = (request: Request) => new URL(request.url).searchParams;
const warehouseFilters = (request: Request): WarehouseFilters => {
  const q = query(request);
  return {
    search: q.get('search') ?? '',
    type: q.get('type') ?? 'all',
    ownership: q.get('ownership') ?? 'all',
    seller: q.get('seller') ?? '',
    state: q.get('state') ?? '',
    city: q.get('city') ?? '',
    status: q.get('status') ?? 'all',
    utilization: q.get('utilization') ?? 'all',
    sort: z
      .enum(['name', 'code', 'city', 'stock', 'utilization', 'updatedAt'])
      .catch('name')
      .parse(q.get('sort')),
    direction: q.get('direction') === 'desc' ? 'desc' : 'asc',
    page: Math.max(1, Number(q.get('page') ?? 1)),
    pageSize: Math.min(100, Math.max(1, Number(q.get('pageSize') ?? 10))),
  };
};
const filters = (request: Request) => {
  const q = query(request);
  return {
    search: q.get('search') ?? '',
    warehouseId: q.get('warehouseId') ?? undefined,
    status: q.get('status') ?? 'all',
  };
};

export const warehouseHandlers = [
  http.get(base + '/warehouses/summary', () => respond(repo.summary)),
  http.get(base + '/warehouses/analytics', () => respond(repo.analytics)),
  http.get(base + '/warehouses/capacity', () => respond(repo.capacity)),
  http.get(base + '/warehouses/activities', () => respond(repo.recentActivities)),
  http.get(base + '/warehouses/settings', () => respond(repo.settings)),
  http.patch(base + '/warehouses/settings', async ({ request }) =>
    respond(() =>
      body(request).then((value) =>
        repo.saveSettings((value ?? {}) as Parameters<typeof repo.saveSettings>[0]),
      ),
    ),
  ),
  http.get(base + '/warehouses/staff', ({ request }) =>
    respond(() => repo.staffList(query(request).get('warehouseId') ?? undefined)),
  ),
  http.post(base + '/warehouses/staff/assign', async ({ request }) =>
    respond(() =>
      body(request).then((value) =>
        repo.assignStaff((value ?? {}) as Parameters<typeof repo.assignStaff>[0]),
      ),
    ),
  ),
  http.get(base + '/warehouses/reports', ({ request }) =>
    respond(() => {
      const q = query(request);
      return repo.reports(q.get('type') ?? 'warehouse-stock', {
        warehouseId: q.get('warehouseId') ?? undefined,
        sellerId: q.get('sellerId') ?? undefined,
        search: q.get('search') ?? undefined,
      });
    }),
  ),
  http.get(base + '/warehouses/stock', ({ request }) =>
    respond(() => {
      const q = query(request);
      return repo.warehouseStock({
        warehouseId: q.get('warehouseId') ?? undefined,
        locationId: q.get('locationId') ?? undefined,
        seller: q.get('seller') ?? '',
        search: q.get('search') ?? '',
        category: q.get('category') ?? '',
        brand: q.get('brand') ?? '',
        status: q.get('status') ?? 'all',
      });
    }),
  ),
  http.post(base + '/warehouses/:id/default', ({ params }) =>
    respond(() => repo.setDefaultWarehouse(String(params.id))),
  ),
  http.patch(base + '/warehouses/:id/status', async ({ params, request }) =>
    respond(() =>
      body(request).then((value) =>
        repo.setWarehouseStatus(String(params.id), Boolean(value?.active)),
      ),
    ),
  ),
  http.get(base + '/warehouses/:id', ({ params }) =>
    respond(() => repo.warehouseDetail(String(params.id))),
  ),
  http.get(base + '/warehouses', ({ request }) =>
    respond(() => repo.listWarehouses(warehouseFilters(request))),
  ),
  http.post(base + '/warehouses', async ({ request }) =>
    respond(() =>
      body(request).then((value) =>
        repo.saveWarehouse((value ?? {}) as Parameters<typeof repo.saveWarehouse>[0]),
      ),
    ),
  ),
  http.patch(base + '/warehouses/:id', async ({ params, request }) =>
    respond(() =>
      body(request).then((value) =>
        repo.saveWarehouse(
          (value ?? {}) as Parameters<typeof repo.saveWarehouse>[0],
          String(params.id),
        ),
      ),
    ),
  ),
  http.get(base + '/warehouse-locations/tree', ({ request }) =>
    respond(() => repo.locationTree(query(request).get('warehouseId') ?? undefined)),
  ),
  http.get(base + '/warehouse-locations', ({ request }) =>
    respond(() => {
      const q = query(request);
      return repo.listLocations({
        search: q.get('search') ?? '',
        warehouseId: q.get('warehouseId') ?? undefined,
        type: q.get('type') ?? 'all',
        occupancy: q.get('occupancy') ?? 'all',
        status: q.get('status') ?? 'all',
      });
    }),
  ),
  http.post(base + '/warehouse-locations', async ({ request }) =>
    respond(() =>
      body(request).then((value) =>
        repo.saveLocation((value ?? {}) as Parameters<typeof repo.saveLocation>[0]),
      ),
    ),
  ),
  http.patch(base + '/warehouse-locations/:id', async ({ params, request }) =>
    respond(() =>
      body(request).then((value) =>
        repo.saveLocation(
          (value ?? {}) as Parameters<typeof repo.saveLocation>[0],
          String(params.id),
        ),
      ),
    ),
  ),
  http.delete(base + '/warehouse-locations/:id', ({ params }) =>
    respond(() => repo.deleteLocation(String(params.id))),
  ),
  http.get(base + '/warehouse-transfers', ({ request }) =>
    respond(() => {
      const q = query(request);
      return repo.transferList({
        search: q.get('search') ?? '',
        status: q.get('status') ?? 'all',
        warehouseId: q.get('warehouseId') ?? undefined,
        page: Number(q.get('page') ?? 1),
        pageSize: Number(q.get('pageSize') ?? 10),
      });
    }),
  ),
  http.get(base + '/warehouse-transfers/:id', ({ params }) =>
    respond(() => repo.transferDetail(String(params.id))),
  ),
  http.post(base + '/warehouse-transfers', async ({ request }) =>
    respond(() =>
      body(request).then((value) =>
        repo.createTransfer((value ?? {}) as Parameters<typeof repo.createTransfer>[0]),
      ),
    ),
  ),
  http.post(base + '/warehouse-transfers/:id/submit', ({ params }) =>
    respond(() => repo.submitTransfer(String(params.id))),
  ),
  http.post(base + '/warehouse-transfers/:id/approve', ({ params }) =>
    respond(() => repo.approveTransfer(String(params.id))),
  ),
  http.post(base + '/warehouse-transfers/:id/reject', async ({ params, request }) =>
    respond(() =>
      body(request).then((value) =>
        repo.rejectTransfer(String(params.id), String(value?.reason ?? '')),
      ),
    ),
  ),
  http.post(base + '/warehouse-transfers/:id/dispatch', async ({ params, request }) =>
    respond(() =>
      body(request).then((value) =>
        repo.dispatchTransfer(
          String(params.id),
          (value?.quantities ?? []) as Parameters<typeof repo.dispatchTransfer>[1],
        ),
      ),
    ),
  ),
  http.post(base + '/warehouse-transfers/:id/receive', async ({ params, request }) =>
    respond(() =>
      body(request).then((value) =>
        repo.receiveTransfer(
          String(params.id),
          (value?.receipts ?? []) as Parameters<typeof repo.receiveTransfer>[1],
        ),
      ),
    ),
  ),
  http.post(base + '/warehouse-transfers/:id/cancel', async ({ params, request }) =>
    respond(() =>
      body(request).then((value) =>
        repo.cancelTransfer(String(params.id), String(value?.reason ?? 'Cancelled by admin')),
      ),
    ),
  ),
  http.get(base + '/warehouse-inbound', ({ request }) =>
    respond(() => repo.inboundList(filters(request))),
  ),
  http.get(base + '/warehouse-inbound/:id', ({ params }) =>
    respond(() => repo.inboundDetail(String(params.id))),
  ),
  http.post(base + '/warehouse-inbound', async ({ request }) =>
    respond(() =>
      body(request).then((value) =>
        repo.createInbound((value ?? {}) as Parameters<typeof repo.createInbound>[0]),
      ),
    ),
  ),
  http.post(base + '/warehouse-inbound/:id/receive', async ({ params, request }) =>
    respond(() =>
      body(request).then((value) =>
        repo.arriveInbound(
          directInbound(String(params.id)),
          (value?.quantities ?? []) as Parameters<typeof repo.arriveInbound>[1],
        ),
      ),
    ),
  ),
  http.post(base + '/warehouse-inbound/:id/inspect', async ({ params, request }) =>
    respond(() =>
      body(request).then((value) =>
        repo.inspectInbound(
          directInbound(String(params.id)),
          (value?.inspection ?? []) as Parameters<typeof repo.inspectInbound>[1],
        ),
      ),
    ),
  ),
  http.post(base + '/warehouse-inbound/:id/putaway', async ({ params, request }) =>
    respond(() =>
      body(request).then((value) =>
        repo.putawayInbound(
          directInbound(String(params.id)),
          (value?.actions ?? []) as Parameters<typeof repo.putawayInbound>[1],
        ),
      ),
    ),
  ),
  http.get(base + '/warehouse-outbound', ({ request }) =>
    respond(() => repo.outboundList(filters(request))),
  ),
  http.get(base + '/warehouse-outbound/:id', ({ params }) =>
    respond(() => repo.outboundDetail(String(params.id))),
  ),
  http.post(base + '/warehouse-outbound', async ({ request }) =>
    respond(() =>
      body(request).then((value) =>
        repo.createOutbound((value ?? {}) as Parameters<typeof repo.createOutbound>[0]),
      ),
    ),
  ),
  http.post(base + '/warehouse-outbound/:id/allocate', ({ params }) =>
    respond(() => repo.allocateOutbound(directOutbound(String(params.id)))),
  ),
  http.post(base + '/warehouse-outbound/:id/pick', async ({ params, request }) =>
    respond(() =>
      body(request).then((value) =>
        linkedOutbound(
          directOutbound(String(params.id)),
          'pick',
          (value?.quantities ?? []) as Parameters<typeof repo.processOutbound>[2],
        ),
      ),
    ),
  ),
  http.post(base + '/warehouse-outbound/:id/pack', async ({ params, request }) =>
    respond(() =>
      body(request).then((value) =>
        linkedOutbound(
          directOutbound(String(params.id)),
          'pack',
          (value?.quantities ?? []) as Parameters<typeof repo.processOutbound>[2],
        ),
      ),
    ),
  ),
  http.post(base + '/warehouse-outbound/:id/dispatch', ({ params }) =>
    respond(() => linkedOutbound(directOutbound(String(params.id)), 'dispatch')),
  ),
  http.post(base + '/warehouse-outbound/:id/cancel', ({ params }) =>
    respond(() => linkedOutbound(directOutbound(String(params.id)), 'cancel')),
  ),
];
