import { apiRequest } from '@/services/api/client';
import type {
  InventoryFilters, InventoryLine, InventorySettings, StockCount, StockDocument,
} from '../types';

const base = '/admin/inventory';
const json = (method: string, body: unknown) => ({ method, body: JSON.stringify(body) });
const query = (value: object) => '?' + new URLSearchParams(Object.entries(value).map(([key, item]) => [key, String(item)]));
export const inventoryService = {
  summary: (signal?: AbortSignal) => apiRequest<import('../types').InventorySummary>(base + '/summary', { signal }),
  analytics: (signal?: AbortSignal) => apiRequest<ReturnType<typeof import('./repository').analytics>>(base + '/analytics', { signal }),
  stock: (filters: InventoryFilters, signal?: AbortSignal) => apiRequest<import('../types').InventoryList>(base + '/stock' + query(filters), { signal }),
  sku: (skuId: string, signal?: AbortSignal) => apiRequest<import('../types').InventoryView[]>(base + '/stock/' + encodeURIComponent(skuId), { signal }),
  locations: (signal?: AbortSignal) => apiRequest<import('../types').InventoryState['locations']>(base + '/locations', { signal }),
  documents: (type: 'receipt' | 'issue' | 'adjustment', signal?: AbortSignal) => apiRequest<StockDocument[]>(base + (type === 'receipt' ? '/receipts' : type === 'issue' ? '/issues' : '/adjustments'), { signal }),
  createDocument: (type: 'receipt' | 'issue' | 'adjustment', input: { lines: InventoryLine[]; reason: string; notes?: string; referenceNumber?: string }) => apiRequest<StockDocument>(base + (type === 'receipt' ? '/receipts' : type === 'issue' ? '/issues' : '/adjustments'), json('POST', input)),
  updateDocument: (type: 'receipt' | 'issue', id: string, input: { lines: InventoryLine[]; reason: string; notes?: string; referenceNumber?: string }) => apiRequest<StockDocument>(base + (type === 'receipt' ? '/receipts/' : '/issues/') + encodeURIComponent(id), json('PATCH', input)),
  postDocument: (type: 'receipt' | 'issue' | 'adjustment', id: string) => apiRequest<StockDocument>(base + (type === 'receipt' ? '/receipts/' : type === 'issue' ? '/issues/' : '/adjustments/') + encodeURIComponent(id) + '/post', { method: 'POST' }),
  reservations: (signal?: AbortSignal) => apiRequest<import('../types').StockReservation[]>(base + '/reservations', { signal }),
  createReservation: (input: { skuId: string; locationId: string; quantity: number; referenceType: string; referenceId: string; expiresAt?: string }) => apiRequest<import('../types').StockReservation>(base + '/reservations', json('POST', input)),
  reservationAction: (id: string, action: 'release' | 'fulfill' | 'cancel' | 'expire', quantity?: number) => apiRequest<import('../types').StockReservation>(base + '/reservations/' + encodeURIComponent(id) + '/' + action, json('POST', { quantity })),
  movements: (filters: { search?: string; type?: string; location?: string; page?: number; pageSize?: number }, signal?: AbortSignal) => apiRequest<{ items: import('../types').StockMovement[]; total: number; page: number; pageSize: number }>(base + '/movements' + query(filters), { signal }),
  movement: (id: string, signal?: AbortSignal) => apiRequest<import('../types').StockMovement>(base + '/movements/' + encodeURIComponent(id), { signal }),
  reverseMovement: (id: string, reason: string) => apiRequest<import('../types').StockMovement>(base + '/movements/' + encodeURIComponent(id) + '/reverse', json('POST', { reason })),
  counts: (signal?: AbortSignal) => apiRequest<StockCount[]>(base + '/stock-counts', { signal }),
  createCount: (input: { locationId: string; type: string; skuIds?: string[] }) => apiRequest<StockCount>(base + '/stock-counts', json('POST', input)),
  updateCount: (id: string, lines: StockCount['lines']) => apiRequest<StockCount>(base + '/stock-counts/' + encodeURIComponent(id), json('PATCH', { lines })),
  reconcileCount: (id: string) => apiRequest<StockCount>(base + '/stock-counts/' + encodeURIComponent(id) + '/reconcile', { method: 'POST' }),
  alerts: (signal?: AbortSignal) => apiRequest<import('../types').InventoryAlert[]>(base + '/alerts', { signal }),
  alertStatus: (id: string, status: 'acknowledged' | 'dismissed') => apiRequest<import('../types').InventoryAlert>(base + '/alerts/' + encodeURIComponent(id), json('PATCH', { status })),
  valuation: (signal?: AbortSignal) => apiRequest<ReturnType<typeof import('./repository').valuation>>(base + '/valuation', { signal }),
  report: (type: string, filters: Partial<InventoryFilters>, signal?: AbortSignal) => apiRequest<unknown[]>(base + '/reports' + query({ type, ...filters }), { signal }),
  settings: (signal?: AbortSignal) => apiRequest<InventorySettings>(base + '/settings', { signal }),
  saveSettings: (input: Partial<InventorySettings>) => apiRequest<InventorySettings>(base + '/settings', json('PATCH', input)),
  updateSkuSettings: (skuId: string, input: { trackInventory?: boolean; threshold?: number; reorderQuantity?: number; backorderAllowed?: boolean }) => apiRequest<import('../types').InventoryView[]>(base + '/stock/' + encodeURIComponent(skuId) + '/settings', json('PATCH', input)),
};
