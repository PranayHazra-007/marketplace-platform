import { now } from '@/mocks/data/clock';
import { allProducts, readProductState } from '@/mocks/data/products';
import type { Product } from '@/modules/admin/products/types';
import type {
  InventoryAlert, InventoryFilters, InventoryLine, InventoryRecord, InventorySettings,
  InventoryState, InventorySummary, InventoryView, StockCount, StockDocument, StockMovement,
  StockReservation,
} from '../types';
import { InventoryRuleError } from '../types';

const storageKey = 'commerce-admin-inventory-v1';
const id = (kind: string) => kind + '-' + crypto.randomUUID();
const ref = (prefix: string) => prefix + '-' + new Date().toISOString().slice(0, 10).replaceAll('-', '') + '-' + crypto.randomUUID().slice(0, 6).toUpperCase();
const defaultSettings: InventorySettings = {
  defaultTracking: true, defaultThreshold: 10, defaultReorderQuantity: 20,
  defaultBackorderAllowed: false, lowStockAlerts: true, outOfStockAlerts: true,
  reservationExpiryHours: 24, defaultLocationId: 'location-central', countRequiresReason: true,
};
const locations = [
  { id: 'location-central', name: 'Central demo store', sellerId: null, active: true },
  { id: 'location-east', name: 'East fulfillment point', sellerId: null, active: true },
  { id: 'location-seller', name: 'Seller dispatch location', sellerId: null, active: true },
];

function initialState(): InventoryState {
  const catalog = allProducts();
  const stamp = new Date().toISOString();
  const records: InventoryRecord[] = [];
  const movements: StockMovement[] = [];
  const legacyStock = new Map(readProductState().stock.map((item) => [item.skuId, item.quantity]));
  for (const product of catalog) {
    for (const sku of product.skus) {
      const legacy = legacyStock.get(sku.id) ?? 0;
      const split = sku.code === 'EL-1042' ? Math.floor(legacy * 0.3) : 0;
      const parts = split > 0
        ? [{ locationId: 'location-central', onHand: legacy - split }, { locationId: 'location-east', onHand: split }]
        : [{ locationId: 'location-central', onHand: legacy }];
      for (const part of parts) {
        const inventory: InventoryRecord = {
          id: 'inventory-' + sku.id + '-' + part.locationId,
          productId: product.id, skuId: sku.id, sellerId: product.sellerId,
          locationId: part.locationId, onHand: part.onHand,
          reserved: sku.code === 'EL-1042' && part.locationId === 'location-central' ? 3 : 0,
          unavailable: sku.code === 'EL-1042' && part.locationId === 'location-central' ? 2 : 0,
          incoming: sku.code === 'GR-6084' ? 16 : 0, backordered: 0,
          threshold: sku.lowStockThreshold, reorderQuantity: Math.max(10, sku.lowStockThreshold * 2),
          trackInventory: sku.trackInventory, backorderAllowed: sku.backorder,
          averageUnitCostMinor: sku.costMinor, lastMovementAt: stamp, lastCountAt: null,
          createdAt: stamp, updatedAt: stamp,
        };
        records.push(inventory);
        if (part.onHand > 0) movements.push({
          id: id('movement'), reference: 'OPEN-' + sku.code, inventoryId: inventory.id,
          productId: product.id, skuId: sku.id, sellerId: product.sellerId,
          locationId: part.locationId, type: 'opening-stock', quantity: part.onHand,
          before: 0, after: part.onHand, bucket: 'on-hand', sourceType: 'opening-stock',
          sourceId: 'migration-v1', reason: 'Existing product opening stock', notes: 'Migrated from the existing product stock repository.',
          actor: 'System migration', at: stamp,
        });
      }
    }
  }
  const firstInventory = records.find((item) => item.skuId === 'sku-el-1042' && item.locationId === 'location-central');
  const reservations: StockReservation[] = firstInventory ? [{
    id: 'reservation-demo-1', reference: 'RSV-DEMO-1001', skuId: firstInventory.skuId,
    inventoryId: firstInventory.id, locationId: firstInventory.locationId,
    referenceType: 'Mock order', referenceId: 'DEMO-ORDER-1001', quantity: 3, fulfilled: 0, released: 0,
    status: 'active', reservedAt: stamp, expiresAt: new Date(Date.now() + 86400000).toISOString(), actor: 'Super Admin',
  }] : [];
  return {
    version: 1, locations, records, movements, receipts: [], issues: [], adjustments: [],
    reservations, counts: [], alerts: [], settings: { ...defaultSettings },
  };
}

function write(state: InventoryState) {
  localStorage.setItem(storageKey, JSON.stringify(state));
}

function read(): InventoryState {
  let state: InventoryState | undefined;
  try {
    const raw = localStorage.getItem(storageKey);
    if (raw) state = JSON.parse(raw) as InventoryState;
  } catch {
    throw new InventoryRuleError('Inventory data could not be read from browser storage.', 500);
  }
  if (!state) {
    state = initialState();
    write(state);
  }
  state.settings = { ...defaultSettings, ...state.settings };
  const catalog = allProducts();
  const stamp = now();
  const counted = new Set(state.records.map((item) => item.skuId));
  let legacyStock: Map<string, number> | undefined;
  for (const product of catalog) {
    for (const sku of product.skus) {
      if (!counted.has(sku.id)) {
        legacyStock ??= new Map(readProductState().stock.map((item) => [item.skuId, item.quantity]));
        const existing = legacyStock.has(sku.id) ? { quantity: legacyStock.get(sku.id)! } : undefined;
        const record: InventoryRecord = {
          id: 'inventory-' + sku.id + '-' + state.settings.defaultLocationId,
          productId: product.id, skuId: sku.id, sellerId: product.sellerId,
          locationId: state.settings.defaultLocationId, onHand: existing?.quantity ?? 0,
          reserved: 0, unavailable: 0, incoming: 0, backordered: 0,
          threshold: sku.lowStockThreshold ?? state.settings.defaultThreshold,
          reorderQuantity: Math.max(state.settings.defaultReorderQuantity, sku.lowStockThreshold * 2),
          trackInventory: sku.trackInventory, backorderAllowed: sku.backorder,
          averageUnitCostMinor: sku.costMinor, lastMovementAt: stamp, lastCountAt: null,
          createdAt: stamp, updatedAt: stamp,
        };
        state.records.push(record);
        if (record.onHand > 0) state.movements.push({
          id: id('movement'), reference: 'OPEN-' + sku.code, inventoryId: record.id,
          productId: product.id, skuId: sku.id, sellerId: product.sellerId,
          locationId: record.locationId, type: 'opening-stock', quantity: record.onHand,
          before: 0, after: record.onHand, bucket: 'on-hand', sourceType: 'opening-stock',
          sourceId: 'catalog-sync', reason: 'Existing product stock', notes: 'Imported once from the product catalog.',
          actor: 'System migration', at: stamp,
        });
      }
    }
  }
  if (!state.locations.length) state.locations = locations;
  write(state);
  return state;
}

function available(record: InventoryRecord) {
  return Math.max(0, record.onHand - record.reserved - record.unavailable);
}
function status(record: InventoryRecord) {
  if (!record.trackInventory) return 'not-tracked' as const;
  if (available(record) > 0) return available(record) <= record.threshold ? 'low-stock' as const : 'in-stock' as const;
  return record.backorderAllowed ? 'backorder' as const : 'out-of-stock' as const;
}
function productFor(skuId: string) {
  const product = allProducts().find((item) => item.skus.some((sku) => sku.id === skuId));
  const sku = product?.skus.find((item) => item.id === skuId);
  if (!product || !sku) throw new InventoryRuleError('Product SKU no longer exists.', 404, 'skuId');
  return { product, sku };
}
function view(state: InventoryState, record: InventoryRecord): InventoryView {
  const { product, sku } = productFor(record.skuId);
  return {
    ...record, productName: product.name, productCode: product.code, productSlug: product.slug,
    productImage: product.media[0]?.src ?? null, skuCode: sku.code, barcode: sku.barcode,
    combination: sku.combination, categoryId: product.categoryId, categoryName: product.categoryName,
    brandId: product.brandId, brandName: product.brandName, sellerName: product.sellerStore,
    locationName: state.locations.find((item) => item.id === record.locationId)?.name ?? 'Unknown location',
    available: available(record), status: status(record), sellingMinor: sku.sellingMinor,
  };
}
function ensurePositiveQuantity(quantity: number, field = 'quantity') {
  if (!Number.isInteger(quantity) || quantity <= 0)
    throw new InventoryRuleError('Quantity must be a positive whole number.', 400, field);
}
function getRecord(state: InventoryState, skuId: string, locationId: string) {
  const record = state.records.find((item) => item.skuId === skuId && item.locationId === locationId);
  if (!record) throw new InventoryRuleError('No inventory record exists for this SKU and location.', 404);
  productFor(skuId);
  if (!state.locations.some((item) => item.id === locationId && item.active))
    throw new InventoryRuleError('Selected stock location is unavailable.', 400, 'locationId');
  return record;
}
function movement(state: InventoryState, record: InventoryRecord, fields: Omit<StockMovement, 'id' | 'inventoryId' | 'productId' | 'skuId' | 'sellerId' | 'locationId' | 'at'>) {
  const { product } = productFor(record.skuId);
  state.movements.unshift({
    ...fields, id: id('movement'), inventoryId: record.id, productId: record.productId,
    skuId: record.skuId, sellerId: record.sellerId, locationId: record.locationId, at: now(),
  });
  record.lastMovementAt = now();
  record.updatedAt = record.lastMovementAt;
  void product;
}

export function inventorySettings() { return read().settings; }
export function saveSettings(input: Partial<InventorySettings>) {
  const state = read();
  const next = { ...state.settings, ...input };
  if (!Number.isInteger(next.defaultThreshold) || next.defaultThreshold < 0 || !Number.isInteger(next.defaultReorderQuantity) || next.defaultReorderQuantity < 0)
    throw new InventoryRuleError('Default stock thresholds must be non-negative whole numbers.');
  if (!Number.isInteger(next.reservationExpiryHours) || next.reservationExpiryHours < 1)
    throw new InventoryRuleError('Reservation expiry must be at least one hour.');
  if (!state.locations.some((item) => item.id === next.defaultLocationId))
    throw new InventoryRuleError('Choose a valid default stock location.', 400, 'defaultLocationId');
  state.settings = next;
  write(state);
  return next;
}
export function listLocations() { return read().locations.filter((item) => item.active); }
export function registerInventoryLocation(input: { id: string; name: string; sellerId?: string | null; active?: boolean }) {
  const state = read();
  const existing = state.locations.find((item) => item.id === input.id);
  if (existing) Object.assign(existing, { name: input.name, sellerId: input.sellerId ?? existing.sellerId, active: input.active ?? true });
  else state.locations.push({ id: input.id, name: input.name, sellerId: input.sellerId ?? null, active: input.active ?? true });
  write(state);
  return state.locations.find((item) => item.id === input.id)!;
}
function ensureInventoryRecord(state: InventoryState, skuId: string, locationId: string) {
  const existing = state.records.find((item) => item.skuId === skuId && item.locationId === locationId);
  if (existing) return existing;
  const { product, sku } = productFor(skuId);
  if (!state.locations.some((item) => item.id === locationId && item.active)) throw new InventoryRuleError('Selected stock location is unavailable.', 400, 'locationId');
  const stamp = now();
  const record: InventoryRecord = {
    id: 'inventory-' + skuId + '-' + locationId, productId: product.id, skuId, sellerId: product.sellerId,
    locationId, onHand: 0, reserved: 0, unavailable: 0, incoming: 0, backordered: 0,
    threshold: sku.lowStockThreshold, reorderQuantity: Math.max(10, sku.lowStockThreshold * 2),
    trackInventory: sku.trackInventory, backorderAllowed: sku.backorder,
    averageUnitCostMinor: sku.costMinor, lastMovementAt: stamp, lastCountAt: null, createdAt: stamp, updatedAt: stamp,
  };
  state.records.push(record);
  return record;
}
export function receiveInventory(input: { skuId: string; locationId: string; quantity: number; unitCostMinor?: number | null; reference: string; sourceType: string; sourceId: string; reason: string; movementType?: StockMovement['type']; unavailable?: boolean }) {
  ensurePositiveQuantity(input.quantity);
  const state = read();
  const record = ensureInventoryRecord(state, input.skuId, input.locationId);
  const before = input.unavailable ? record.unavailable : record.onHand;
  const old = record.onHand;
  record.onHand += input.quantity;
  if (input.unavailable) record.unavailable += input.quantity;
  if (input.unitCostMinor !== undefined && input.unitCostMinor !== null) {
    if (!Number.isInteger(input.unitCostMinor) || input.unitCostMinor < 0) throw new InventoryRuleError('Unit cost must be a non-negative amount.', 400);
    record.averageUnitCostMinor = old === 0 || record.averageUnitCostMinor === null ? input.unitCostMinor : Math.round((old * record.averageUnitCostMinor + input.quantity * input.unitCostMinor) / record.onHand);
  }
  movement(state, record, { reference: input.reference, type: input.movementType ?? 'inbound-receipt', quantity: input.quantity, before, after: before + input.quantity, bucket: input.unavailable ? 'unavailable' : 'on-hand', sourceType: input.sourceType, sourceId: input.sourceId, reason: input.reason, notes: '', actor: 'Super Admin' });
  write(state);
  return view(state, record);
}
export function moveInventory(input: { skuId: string; fromLocationId: string; toLocationId: string; quantity: number; reference: string; sourceType: string; sourceId: string; reason: string; movementType?: StockMovement['type'] }) {
  ensurePositiveQuantity(input.quantity);
  if (input.fromLocationId === input.toLocationId) throw new InventoryRuleError('Choose two different storage locations.', 400);
  const state = read();
  const source = getRecord(state, input.skuId, input.fromLocationId);
  const destination = ensureInventoryRecord(state, input.skuId, input.toLocationId);
  if (source.sellerId !== destination.sellerId) throw new InventoryRuleError('Stock cannot be moved across seller ownership boundaries.', 409);
  if (input.quantity > available(source)) throw new InventoryRuleError(`Only ${available(source)} sellable units are available to move.`, 409);
  const sourceBefore = source.onHand, destinationBefore = destination.onHand;
  source.onHand -= input.quantity;
  destination.onHand += input.quantity;
  movement(state, source, { reference: input.reference, type: input.movementType ?? 'putaway', quantity: input.quantity, before: sourceBefore, after: source.onHand, bucket: 'on-hand', sourceType: input.sourceType, sourceId: input.sourceId, reason: input.reason, notes: 'Stock moved to ' + input.toLocationId, actor: 'Super Admin' });
  movement(state, destination, { reference: input.reference, type: input.movementType ?? 'putaway', quantity: input.quantity, before: destinationBefore, after: destination.onHand, bucket: 'on-hand', sourceType: input.sourceType, sourceId: input.sourceId, reason: input.reason, notes: 'Stock moved from ' + input.fromLocationId, actor: 'Super Admin' });
  write(state);
  return { source: view(state, source), destination: view(state, destination) };
}
export function dispatchTransferReservation(input: { reservationId: string; quantity: number; reference: string; transferId: string; referenceType?: string; movementType?: StockMovement['type']; sourceType?: string }) {
  ensurePositiveQuantity(input.quantity);
  const state = read();
  const reservation = state.reservations.find((item) => item.id === input.reservationId);
  if (!reservation || reservation.referenceType !== (input.referenceType ?? 'Warehouse transfer')) throw new InventoryRuleError('Warehouse allocation was not found.', 404);
  if (!['active', 'partially-fulfilled'].includes(reservation.status)) throw new InventoryRuleError('Transfer allocation is no longer active.', 409);
  const remaining = reservation.quantity - reservation.fulfilled - reservation.released;
  if (input.quantity > remaining) throw new InventoryRuleError('Dispatch quantity exceeds allocated stock.', 409);
  const record = state.records.find((item) => item.id === reservation.inventoryId);
  if (!record || input.quantity > record.reserved || input.quantity > record.onHand - record.unavailable) throw new InventoryRuleError('Allocated stock is no longer available to dispatch.', 409);
  const before = record.onHand;
  record.reserved -= input.quantity; record.onHand -= input.quantity; reservation.fulfilled += input.quantity;
  reservation.status = reservation.fulfilled + reservation.released === reservation.quantity ? 'fulfilled' : 'partially-fulfilled';
  movement(state, record, { reference: input.reference, type: input.movementType ?? 'transfer-dispatch', quantity: input.quantity, before, after: record.onHand, bucket: 'on-hand', sourceType: input.sourceType ?? 'warehouse-transfer', sourceId: input.transferId, reason: input.referenceType === 'Warehouse outbound' ? 'Outbound task dispatched' : 'Warehouse transfer dispatched', notes: '', actor: 'Super Admin' });
  write(state);
  return reservation;
}
export function classifyInboundInventory(input: { skuId: string; locationId: string; accepted: number; rejected: number; reference: string; inboundId: string }) {
  if (!Number.isInteger(input.accepted) || input.accepted < 0 || !Number.isInteger(input.rejected) || input.rejected < 0) throw new InventoryRuleError('Inspection quantities must be non-negative whole numbers.');
  const state = read(); const record = getRecord(state, input.skuId, input.locationId);
  const amount = input.accepted + input.rejected;
  if (amount > record.unavailable) throw new InventoryRuleError('Inspection quantity exceeds received quarantine stock.', 409);
  if (input.accepted) movement(state, record, { reference: input.reference, type: 'stock-recovery', quantity: input.accepted, before: record.unavailable, after: record.unavailable - input.accepted, bucket: 'unavailable', sourceType: 'warehouse-inbound', sourceId: input.inboundId, reason: 'Inbound inspection accepted', notes: 'Accepted inventory is now sellable at the receiving location.', actor: 'Super Admin' });
  record.unavailable -= input.accepted;
  if (input.rejected) {
    const before = record.onHand;
    record.onHand -= input.rejected; record.unavailable -= input.rejected;
    movement(state, record, { reference: input.reference, type: 'stock-issue', quantity: input.rejected, before, after: record.onHand, bucket: 'unavailable', sourceType: 'warehouse-inbound', sourceId: input.inboundId, reason: 'Inbound inspection rejected', notes: 'Rejected receipt quantity removed from sellable inventory.', actor: 'Super Admin' });
  }
  write(state); return view(state, record);
}
export function moveUnavailableInventory(input: { skuId: string; fromLocationId: string; toLocationId: string; quantity: number; reference: string; sourceId: string; reason: string }) {
  ensurePositiveQuantity(input.quantity);
  const state = read(); const source = getRecord(state, input.skuId, input.fromLocationId); const destination = ensureInventoryRecord(state, input.skuId, input.toLocationId);
  if (source.sellerId !== destination.sellerId) throw new InventoryRuleError('Stock cannot be moved across seller ownership boundaries.', 409);
  if (input.quantity > source.unavailable) throw new InventoryRuleError('Unavailable quantity exceeds the source location balance.', 409);
  const beforeSource = source.unavailable, beforeDestination = destination.unavailable;
  source.onHand -= input.quantity; source.unavailable -= input.quantity;
  destination.onHand += input.quantity; destination.unavailable += input.quantity;
  movement(state, source, { reference: input.reference, type: 'putaway', quantity: input.quantity, before: beforeSource, after: source.unavailable, bucket: 'unavailable', sourceType: 'warehouse-inbound', sourceId: input.sourceId, reason: input.reason, notes: 'Moved to quarantine storage.', actor: 'Super Admin' });
  movement(state, destination, { reference: input.reference, type: 'putaway', quantity: input.quantity, before: beforeDestination, after: destination.unavailable, bucket: 'unavailable', sourceType: 'warehouse-inbound', sourceId: input.sourceId, reason: input.reason, notes: 'Moved from receiving storage.', actor: 'Super Admin' });
  write(state); return { source: view(state, source), destination: view(state, destination) };
}
export function listStock(filters: InventoryFilters) {
  const state = read();
  let items = state.records.map((item) => view(state, item));
  const term = filters.search.trim().toLowerCase();
  if (term) items = items.filter((item) => [item.productName, item.productCode, item.productSlug, item.skuCode, item.barcode].some((value) => value.toLowerCase().includes(term)));
  if (filters.category) items = items.filter((item) => item.categoryId === filters.category);
  if (filters.brand) items = items.filter((item) => item.brandId === filters.brand);
  if (filters.seller) items = items.filter((item) => filters.seller === 'platform' ? !item.sellerId : item.sellerId === filters.seller);
  if (filters.location) items = items.filter((item) => item.locationId === filters.location);
  if (filters.status !== 'all') items = items.filter((item) => item.status === filters.status);
  if (filters.type !== 'all') items = items.filter((item) => productFor(item.skuId).product.type === filters.type);
  if (filters.tracking !== 'all') items = items.filter((item) => item.trackInventory === (filters.tracking === 'yes'));
  if (filters.backorder !== 'all') items = items.filter((item) => item.backorderAllowed === (filters.backorder === 'yes'));
  if (filters.min) items = items.filter((item) => item.available >= Number(filters.min));
  if (filters.max) items = items.filter((item) => item.available <= Number(filters.max));
  const sign = filters.direction === 'asc' ? 1 : -1;
  items.sort((a, b) => {
    const left = filters.sort === 'product' ? a.productName : filters.sort === 'sku' ? a.skuCode : filters.sort === 'updatedAt' ? a.updatedAt : a[filters.sort];
    const right = filters.sort === 'product' ? b.productName : filters.sort === 'sku' ? b.skuCode : filters.sort === 'updatedAt' ? b.updatedAt : b[filters.sort];
    return (typeof left === 'number' && typeof right === 'number' ? left - right : String(left).localeCompare(String(right))) * sign;
  });
  const total = items.length, pageSize = Math.max(1, Math.min(100, filters.pageSize));
  return { items: items.slice((filters.page - 1) * pageSize, filters.page * pageSize), total, page: filters.page, pageSize };
}
export function inventoryForSku(skuId: string) {
  const state = read();
  const items = state.records.filter((item) => item.skuId === skuId).map((item) => view(state, item));
  if (!items.length) throw new InventoryRuleError('Inventory record not found.', 404);
  return items;
}
function completeValue(records: InventoryRecord[], selector: (item: InventoryRecord) => number) {
  if (records.some((item) => item.averageUnitCostMinor === null)) return null;
  return records.reduce((sum, item) => sum + selector(item) * (item.averageUnitCostMinor ?? 0), 0);
}
export function summary(): InventorySummary {
  const state = read();
  const all = state.records;
  return {
    skus: new Set(all.map((item) => item.skuId)).size,
    onHand: all.reduce((sum, item) => sum + item.onHand, 0),
    available: all.reduce((sum, item) => sum + available(item), 0),
    reserved: all.reduce((sum, item) => sum + item.reserved, 0),
    incoming: all.reduce((sum, item) => sum + item.incoming, 0),
    unavailable: all.reduce((sum, item) => sum + item.unavailable, 0),
    low: all.filter((item) => status(item) === 'low-stock').length,
    out: all.filter((item) => status(item) === 'out-of-stock').length,
    valuationMinor: completeValue(all, (item) => item.onHand),
    sellableValueMinor: completeValue(all, available),
    reservedValueMinor: completeValue(all, (item) => item.reserved),
    unavailableValueMinor: completeValue(all, (item) => item.unavailable),
    averageUnitCostMinor: all.length && all.every((item) => item.averageUnitCostMinor !== null)
      ? Math.round(all.reduce((sum, item) => sum + (item.averageUnitCostMinor ?? 0), 0) / all.length) : null,
  };
}
export function analytics() {
  const state = read();
  const categories = new Map<string, number>();
  const sellers = new Map<string, number>();
  for (const record of state.records) {
    const item = view(state, record);
    categories.set(item.categoryName, (categories.get(item.categoryName) ?? 0) + item.onHand);
    sellers.set(item.sellerName, (sellers.get(item.sellerName) ?? 0) + item.onHand);
  }
  return {
    categoryStock: [...categories].map(([name, quantity]) => ({ name, quantity })),
    sellerStock: [...sellers].map(([name, quantity]) => ({ name, quantity })),
    daily: Array.from({ length: 7 }, (_, index) => {
      const day = new Date(); day.setDate(day.getDate() - (6 - index));
      const label = day.toISOString().slice(0, 10);
      const movements = state.movements.filter((item) => item.at.slice(0, 10) === label);
      return { date: label, received: movements.filter((item) => ['stock-receipt', 'opening-stock'].includes(item.type)).reduce((sum, item) => sum + item.quantity, 0), issued: movements.filter((item) => item.type === 'stock-issue').reduce((sum, item) => sum + item.quantity, 0) };
    }),
  };
}
export function recentMovements(limit = 20) { return read().movements.slice(0, limit); }
export function listDocuments(type: 'receipt' | 'issue' | 'adjustment') {
  const state = read();
  return type === 'receipt' ? state.receipts : type === 'issue' ? state.issues : state.adjustments;
}
export function createDocument(type: 'receipt' | 'issue' | 'adjustment', input: { lines: InventoryLine[]; reason: string; notes?: string; referenceNumber?: string }) {
  if (!input.lines.length) throw new InventoryRuleError('Add at least one SKU line.', 400, 'lines');
  if (!input.reason.trim()) throw new InventoryRuleError('A transaction reason is required.', 400, 'reason');
  if (new Set(input.lines.map((line) => line.skuId + ':' + line.locationId)).size !== input.lines.length)
    throw new InventoryRuleError('Use one line per SKU and stock location. Combine duplicate lines before saving.', 400, 'lines');
  const state = read();
  const lines = input.lines.map((line) => {
    ensurePositiveQuantity(line.quantity);
    const record = getRecord(state, line.skuId, line.locationId);
    if (type === 'issue' && !/damaged stock disposal/i.test(input.reason) && line.quantity > available(record)) throw new InventoryRuleError(`Only ${available(record)} available units can be issued for this SKU.`, 409, 'quantity');
    if (type === 'issue' && /damaged stock disposal/i.test(input.reason) && line.quantity > record.unavailable) throw new InventoryRuleError(`Only ${record.unavailable} unavailable units can be disposed for this SKU.`, 409, 'quantity');
    if (type === 'adjustment' && input.reason === 'Mark as damaged' && line.quantity > available(record)) throw new InventoryRuleError('Damaged quantity cannot exceed available stock.', 409);
    if (type === 'adjustment' && input.reason === 'Recover unavailable stock' && line.quantity > record.unavailable) throw new InventoryRuleError('Recovery quantity cannot exceed unavailable stock.', 409);
    if (type === 'receipt' && line.unitCostMinor !== null && (!Number.isInteger(line.unitCostMinor) || line.unitCostMinor < 0)) throw new InventoryRuleError('Unit cost must be a non-negative INR amount.', 400, 'unitCostMinor');
    return { ...line, unitCostMinor: type === 'receipt' ? line.unitCostMinor : null };
  });
  const doc: StockDocument = { id: id(type), reference: ref(type === 'receipt' ? 'RCV' : type === 'issue' ? 'ISS' : 'ADJ'), status: 'draft', type, reason: input.reason.trim(), notes: input.notes ?? '', referenceNumber: input.referenceNumber ?? '', lines, createdAt: now(), postedAt: null, actor: 'Super Admin' };
  (type === 'receipt' ? state.receipts : type === 'issue' ? state.issues : state.adjustments).unshift(doc);
  write(state);
  return doc;
}
export function updateDocument(type: 'receipt' | 'issue' | 'adjustment', documentId: string, input: { lines: InventoryLine[]; reason: string; notes?: string; referenceNumber?: string }) {
  if (!input.lines.length) throw new InventoryRuleError('Add at least one SKU line.', 400, 'lines');
  if (!input.reason.trim()) throw new InventoryRuleError('A transaction reason is required.', 400, 'reason');
  if (new Set(input.lines.map((line) => line.skuId + ':' + line.locationId)).size !== input.lines.length)
    throw new InventoryRuleError('Use one line per SKU and stock location. Combine duplicate lines before saving.', 400, 'lines');
  const state = read();
  const docs = type === 'receipt' ? state.receipts : type === 'issue' ? state.issues : state.adjustments;
  const document = docs.find((item) => item.id === documentId);
  if (!document) throw new InventoryRuleError('Inventory transaction not found.', 404);
  if (document.status !== 'draft') throw new InventoryRuleError('Only draft inventory transactions can be edited.', 409);
  const lines = input.lines.map((line) => {
    ensurePositiveQuantity(line.quantity);
    const record = getRecord(state, line.skuId, line.locationId);
    if (type === 'issue' && /damaged stock disposal/i.test(input.reason) && line.quantity > record.unavailable) throw new InventoryRuleError(`Only ${record.unavailable} unavailable units can be disposed for this SKU.`, 409, 'quantity');
    if (type === 'issue' && !/damaged stock disposal/i.test(input.reason) && line.quantity > available(record)) throw new InventoryRuleError(`Only ${available(record)} available units can be issued for this SKU.`, 409, 'quantity');
    if (type === 'receipt' && line.unitCostMinor !== null && (!Number.isInteger(line.unitCostMinor) || line.unitCostMinor < 0)) throw new InventoryRuleError('Unit cost must be a non-negative INR amount.', 400, 'unitCostMinor');
    return { ...line, unitCostMinor: type === 'receipt' ? line.unitCostMinor : null };
  });
  document.lines = lines; document.reason = input.reason.trim(); document.notes = input.notes ?? '';
  document.referenceNumber = input.referenceNumber ?? '';
  write(state);
  return document;
}
export function postDocument(type: 'receipt' | 'issue' | 'adjustment', documentId: string) {
  const state = read();
  const docs = type === 'receipt' ? state.receipts : type === 'issue' ? state.issues : state.adjustments;
  const doc = docs.find((item) => item.id === documentId);
  if (!doc) throw new InventoryRuleError('Inventory transaction not found.', 404);
  if (doc.status === 'posted') throw new InventoryRuleError('This transaction has already been posted.', 409);
  // Validate every line before changing any balance so a multi-item document is atomic.
  const records = doc.lines.map((line) => {
    const record = getRecord(state, line.skuId, line.locationId);
    if (type === 'issue' && !/damaged stock disposal/i.test(doc.reason) && line.quantity > available(record)) throw new InventoryRuleError(`Only ${available(record)} available units remain for this SKU.`, 409);
    if (type === 'issue' && /damaged stock disposal/i.test(doc.reason) && line.quantity > record.unavailable) throw new InventoryRuleError(`Only ${record.unavailable} unavailable units remain for disposal.`, 409);
    if (type === 'adjustment' && doc.reason === 'Mark as damaged' && line.quantity > available(record)) throw new InventoryRuleError('Damaged quantity cannot exceed available stock.', 409);
    if (type === 'adjustment' && doc.reason === 'Recover unavailable stock' && line.quantity > record.unavailable) throw new InventoryRuleError('Recovery quantity cannot exceed unavailable stock.', 409);
    return record;
  });
  doc.lines.forEach((line, index) => {
    const record = records[index];
    const before = record.onHand;
    let bucket: StockMovement['bucket'] = 'on-hand';
    let typeOfMovement: StockMovement['type'] = type === 'receipt' ? 'stock-receipt' : type === 'issue' ? 'stock-issue' : 'adjustment-increase';
    if (type === 'receipt') {
      const old = record.onHand;
      record.onHand += line.quantity;
      if (line.unitCostMinor !== null && line.unitCostMinor >= 0) record.averageUnitCostMinor = old + line.quantity === 0 ? line.unitCostMinor : record.averageUnitCostMinor === null ? line.unitCostMinor : Math.round((old * record.averageUnitCostMinor + line.quantity * line.unitCostMinor) / (old + line.quantity));
      if (/damaged|quarantine/i.test(doc.reason)) { record.unavailable += line.quantity; typeOfMovement = 'damage-classification'; bucket = 'unavailable'; }
    } else if (type === 'issue') {
      if (/damaged stock disposal/i.test(doc.reason)) { record.onHand -= line.quantity; record.unavailable -= line.quantity; bucket = 'unavailable'; }
      else record.onHand -= line.quantity;
      typeOfMovement = 'stock-issue';
    } else if (doc.reason === 'Mark as damaged' || doc.reason === 'Mark as quarantined') {
      record.unavailable += line.quantity; bucket = 'unavailable'; typeOfMovement = 'damage-classification';
    } else if (doc.reason === 'Recover unavailable stock') {
      record.unavailable -= line.quantity; bucket = 'unavailable'; typeOfMovement = 'stock-recovery';
    } else if (doc.reason === 'Quantity decrease' || doc.reason === 'Physical stock correction decrease') {
      record.onHand -= line.quantity; typeOfMovement = 'adjustment-decrease';
    } else {
      record.onHand += line.quantity; typeOfMovement = 'adjustment-increase';
    }
    if (record.onHand < record.reserved + record.unavailable || record.unavailable < 0)
      throw new InventoryRuleError('This transaction would put physical stock below reserved or unavailable units.', 409);
    movement(state, record, { reference: doc.reference, type: typeOfMovement, quantity: line.quantity, before, after: record.onHand, bucket, sourceType: type, sourceId: doc.id, reason: doc.reason, notes: doc.notes, actor: doc.actor });
  });
  doc.status = 'posted'; doc.postedAt = now();
  write(state);
  return doc;
}
export function listReservations() { return read().reservations; }
export function createReservation(input: { skuId: string; locationId: string; quantity: number; referenceType: string; referenceId: string; expiresAt?: string }) {
  ensurePositiveQuantity(input.quantity);
  if (!input.referenceType.trim() || !input.referenceId.trim()) throw new InventoryRuleError('Reservation reference type and ID are required.');
  const state = read(); const record = getRecord(state, input.skuId, input.locationId);
  if (input.quantity > available(record)) throw new InventoryRuleError(`Reservation exceeds available stock (${available(record)}).`, 409);
  record.reserved += input.quantity; record.updatedAt = now();
  const reservation: StockReservation = { id: id('reservation'), reference: ref('RSV'), skuId: input.skuId, inventoryId: record.id, locationId: input.locationId, referenceType: input.referenceType, referenceId: input.referenceId, quantity: input.quantity, fulfilled: 0, released: 0, status: 'active', reservedAt: now(), expiresAt: input.expiresAt || null, actor: 'Super Admin' };
  state.reservations.unshift(reservation);
  movement(state, record, { reference: reservation.reference, type: 'reservation-created', quantity: input.quantity, before: record.reserved - input.quantity, after: record.reserved, bucket: 'reserved', sourceType: 'reservation', sourceId: reservation.id, reason: 'Stock reserved', notes: input.referenceType + ' ' + input.referenceId, actor: 'Super Admin' });
  write(state); return reservation;
}
export function reservationAction(reservationId: string, action: 'release' | 'fulfill' | 'cancel' | 'expire', quantity?: number) {
  const state = read(); const reservation = state.reservations.find((item) => item.id === reservationId);
  if (!reservation) throw new InventoryRuleError('Reservation not found.', 404);
  if (!['active', 'partially-fulfilled'].includes(reservation.status)) throw new InventoryRuleError('Only an active reservation can be changed.', 409);
  const record = state.records.find((item) => item.id === reservation.inventoryId);
  if (!record) throw new InventoryRuleError('Inventory record not found.', 404);
  const remaining = reservation.quantity - reservation.fulfilled - reservation.released;
  const amount = quantity ?? remaining; ensurePositiveQuantity(amount);
  if (amount > remaining) throw new InventoryRuleError('Cannot release or fulfill more than the remaining reserved quantity.', 409);
  const beforeReserved = record.reserved;
  if (action === 'fulfill') { record.reserved -= amount; record.onHand -= amount; reservation.fulfilled += amount; reservation.status = reservation.fulfilled + reservation.released === reservation.quantity ? 'fulfilled' : 'partially-fulfilled'; }
  else { record.reserved -= amount; reservation.released += amount; reservation.status = action === 'cancel' ? 'cancelled' : action === 'expire' ? 'expired' : reservation.fulfilled + reservation.released === reservation.quantity ? 'released' : 'partially-fulfilled'; }
  movement(state, record, { reference: reservation.reference, type: action === 'fulfill' ? 'reservation-fulfilled' : 'reservation-released', quantity: amount, before: action === 'fulfill' ? record.onHand + amount : beforeReserved, after: action === 'fulfill' ? record.onHand : record.reserved, bucket: action === 'fulfill' ? 'on-hand' : 'reserved', sourceType: 'reservation', sourceId: reservation.id, reason: action === 'fulfill' ? 'Reservation fulfilled' : 'Reservation ' + action + 'd', notes: '', actor: 'Super Admin' });
  write(state); return reservation;
}
export function movements(filters: { search?: string; type?: string; location?: string; page?: number; pageSize?: number }) {
  const state = read(); let items = state.movements;
  const term = (filters.search ?? '').toLowerCase();
  if (term) items = items.filter((item) => item.reference.toLowerCase().includes(term) || item.skuId.toLowerCase().includes(term) || productFor(item.skuId).sku.code.toLowerCase().includes(term));
  if (filters.type && filters.type !== 'all') items = items.filter((item) => item.type === filters.type);
  if (filters.location && filters.location !== 'all') items = items.filter((item) => item.locationId === filters.location);
  const page = filters.page ?? 1, pageSize = filters.pageSize ?? 20;
  return { items: items.slice((page - 1) * pageSize, page * pageSize), total: items.length, page, pageSize };
}
export function movementDetail(movementId: string) {
  const result = read().movements.find((item) => item.id === movementId);
  if (!result) throw new InventoryRuleError('Stock movement not found.', 404);
  return result;
}
export function reverseMovement(movementId: string, reason: string) {
  if (!reason.trim()) throw new InventoryRuleError('A corrective reason is required.');
  const state = read(); const source = state.movements.find((item) => item.id === movementId);
  if (!source) throw new InventoryRuleError('Stock movement not found.', 404);
  if (source.type === 'corrective-reversal') throw new InventoryRuleError('A reversal cannot be reversed again.', 409);
  if (state.movements.some((item) => item.sourceType === 'reversal' && item.sourceId === movementId)) throw new InventoryRuleError('This movement already has a corrective reversal.', 409);
  const record = state.records.find((item) => item.id === source.inventoryId);
  if (!record) throw new InventoryRuleError('Inventory record not found.', 404);
  const delta = source.after - source.before;
  if (source.bucket === 'on-hand' && record.onHand - delta < record.reserved + record.unavailable) throw new InventoryRuleError('Current reservations or unavailable stock prevent reversing this movement.', 409);
  const before = record.onHand;
  if (source.bucket === 'on-hand') record.onHand -= delta;
  else if (source.bucket === 'reserved') record.reserved = Math.max(0, record.reserved - delta);
  else if (source.bucket === 'unavailable') record.unavailable = Math.max(0, record.unavailable - delta);
  movement(state, record, { reference: ref('REV'), type: 'corrective-reversal', quantity: source.quantity, before, after: record.onHand, bucket: source.bucket, sourceType: 'reversal', sourceId: source.id, reason: reason.trim(), notes: 'Correction of ' + source.reference, actor: 'Super Admin' });
  write(state); return state.movements[0];
}
export function stockCounts() { return read().counts; }
export function createStockCount(input: { locationId: string; type: string; skuIds?: string[] }) {
  const state = read(); if (!state.locations.some((item) => item.id === input.locationId)) throw new InventoryRuleError('Choose a valid location.');
  const records = state.records.filter((item) => item.locationId === input.locationId && (!input.skuIds?.length || input.skuIds.includes(item.skuId)));
  if (!records.length) throw new InventoryRuleError('No SKU inventory exists at this location.');
  const count: StockCount = { id: id('count'), reference: ref('COUNT'), locationId: input.locationId, type: input.type || 'Cycle count', status: 'in-progress', createdAt: now(), countedAt: null, reconciledAt: null, lines: records.map((item) => ({ inventoryId: item.id, skuId: item.skuId, expected: item.onHand, counted: null, reason: '', snapshotUpdatedAt: item.updatedAt })) };
  state.counts.unshift(count); write(state); return count;
}
export function updateStockCount(countId: string, lines: StockCount['lines']) {
  const state = read(); const count = state.counts.find((item) => item.id === countId);
  if (!count) throw new InventoryRuleError('Stock count not found.', 404);
  if (!['draft', 'in-progress', 'pending-review'].includes(count.status)) throw new InventoryRuleError('This stock count can no longer be edited.', 409);
  for (const line of lines) {
    if (line.counted !== null && (!Number.isInteger(line.counted) || line.counted < 0)) throw new InventoryRuleError('Physical counts must be non-negative whole numbers.', 400, 'counted');
    if (line.counted !== null && line.counted !== line.expected && !line.reason.trim()) throw new InventoryRuleError('Enter a reason for each count discrepancy.', 400, 'reason');
  }
  count.lines = lines; count.countedAt = now(); count.status = lines.some((item) => item.counted === null) ? 'in-progress' : 'pending-review';
  write(state); return count;
}
export function reconcileStockCount(countId: string) {
  const state = read(); const count = state.counts.find((item) => item.id === countId);
  if (!count) throw new InventoryRuleError('Stock count not found.', 404);
  if (count.status !== 'pending-review' || count.lines.some((item) => item.counted === null)) throw new InventoryRuleError('Complete all physical counts before reconciliation.', 409);
  const records = count.lines.map((line) => {
    const record = state.records.find((item) => item.id === line.inventoryId);
    if (!record) throw new InventoryRuleError('A counted inventory record no longer exists.', 409);
    if (record.updatedAt !== line.snapshotUpdatedAt) throw new InventoryRuleError('Stock changed after this count snapshot. Refresh the count before reconciling.', 409);
    const counted = line.counted ?? 0;
    if (counted < record.reserved + record.unavailable) throw new InventoryRuleError('Counted quantity cannot be below reserved plus unavailable stock.', 409);
    if (counted !== line.expected && !line.reason.trim()) throw new InventoryRuleError('A reason is required for each variance.', 400);
    return record;
  });
  count.lines.forEach((line, index) => {
    const record = records[index]; const after = line.counted ?? 0; const before = record.onHand;
    if (after !== before) { record.onHand = after; movement(state, record, { reference: count.reference, type: 'stock-count-adjustment', quantity: Math.abs(after - before), before, after, bucket: 'on-hand', sourceType: 'stock-count', sourceId: count.id, reason: line.reason, notes: 'Physical stock reconciliation', actor: 'Super Admin' }); }
    record.lastCountAt = now();
  });
  count.status = 'reconciled'; count.reconciledAt = now(); write(state); return count;
}
function alertRows(state: InventoryState): InventoryAlert[] {
  const rows: InventoryAlert[] = [];
  for (const record of state.records) {
    const current = status(record);
    if (current !== 'low-stock' && current !== 'out-of-stock') continue;
    const alertType = current;
    const old = state.alerts.find((item) => item.inventoryId === record.id && item.type === alertType);
    if (old?.status === 'resolved' && old.createdAt === record.updatedAt) {
      rows.push(old);
    } else {
      rows.push(old && old.status !== 'resolved' ? old : { id: 'alert-' + record.id + '-' + alertType, inventoryId: record.id, type: alertType, severity: alertType === 'out-of-stock' ? 'critical' : 'warning', status: 'active', createdAt: record.updatedAt, acknowledgedAt: null });
    }
  }
  return rows;
}
export function listAlerts() {
  const state = read(); const current = alertRows(state);
  const activeIds = new Set(current.map((item) => item.id));
  const resolved = state.alerts.filter((item) => item.status !== 'resolved' && !activeIds.has(item.id)).map((item) => ({ ...item, status: 'resolved' as const }));
  state.alerts = [...current, ...resolved, ...state.alerts.filter((item) => item.status === 'resolved')].filter((item, index, all) => all.findIndex((candidate) => candidate.id === item.id) === index);
  write(state);
  return state.alerts.map((item) => ({
    ...item,
    skuId: state.records.find((record) => record.id === item.inventoryId)?.skuId,
  }));
}
export function setAlertStatus(alertId: string, status: 'acknowledged' | 'dismissed') {
  const state = read(); const list = alertRows(state); const alert = list.find((item) => item.id === alertId);
  if (!alert || alert.status === 'resolved') throw new InventoryRuleError('This alert condition has already resolved or was dismissed.', 404);
  const saved = { ...alert, status: status === 'dismissed' ? 'resolved' as const : 'acknowledged' as const, acknowledgedAt: now() };
  state.alerts = [...state.alerts.filter((item) => item.id !== alertId), saved]; write(state); return saved;
}
export function valuation() {
  const state = read();
  return state.records.map((record) => {
    const item = view(state, record); const cost = record.averageUnitCostMinor;
    return { ...item, costValueMinor: cost === null ? null : cost * record.onHand, sellableCostMinor: cost === null ? null : cost * available(record), retailValueMinor: item.sellingMinor * record.onHand };
  });
}
export function reportRows(type: string, filters: Partial<InventoryFilters>) {
  const state = read();
  const search = (filters.search ?? '').toLowerCase();
  if (type === 'movements') return movements({ search, type: 'all', location: filters.location, page: 1, pageSize: 1000 }).items;
  if (type === 'stock-in' || type === 'stock-out' || type === 'adjustments') {
    const docs = type === 'stock-in' ? state.receipts : type === 'stock-out' ? state.issues : state.adjustments;
    return docs.flatMap((document) => document.lines.map((line) => ({
      reference: document.reference, status: document.status, reason: document.reason,
      createdAt: document.createdAt, postedAt: document.postedAt, skuId: line.skuId,
      locationId: line.locationId, quantity: line.quantity,
      unitCostMinor: line.unitCostMinor,
    }))).filter((row) => (!filters.location || row.locationId === filters.location) && (!search || [row.reference, row.reason, row.skuId].some((value) => value.toLowerCase().includes(search))));
  }
  if (type === 'reservations') return state.reservations.filter((item) => (!search || [item.reference, item.skuId, item.referenceId].some((value) => value.toLowerCase().includes(search))) && state.records.find((record) => record.id === item.inventoryId)?.locationId === (filters.location || state.records.find((record) => record.id === item.inventoryId)?.locationId));
  if (type === 'stock-count') return state.counts.flatMap((count) => count.lines.map((line) => ({
    reference: count.reference, status: count.status, locationId: count.locationId,
    skuId: line.skuId, expected: line.expected, counted: line.counted,
    variance: line.counted === null ? null : line.counted - line.expected, reason: line.reason,
  }))).filter((row) => (!filters.location || row.locationId === filters.location) && (!search || [row.reference, row.skuId].some((value) => value.toLowerCase().includes(search))));
  if (type === 'valuation') return valuation().filter((item) => (!filters.location || item.locationId === filters.location) && (!search || [item.productName, item.skuCode].some((value) => value.toLowerCase().includes(search))));
  return listStock({ search, category: filters.category ?? '', brand: filters.brand ?? '', seller: filters.seller ?? '', location: filters.location ?? '', status: type === 'low-stock' ? 'low-stock' : type === 'out-of-stock' ? 'out-of-stock' : 'all', type: 'all', tracking: 'all', backorder: 'all', min: '', max: '', sort: 'product', direction: 'asc', page: 1, pageSize: 1000 }).items;
}
export function updateSkuSettings(skuId: string, input: Partial<Pick<InventoryRecord, 'trackInventory' | 'threshold' | 'reorderQuantity' | 'backorderAllowed'>>) {
  const state = read(); const records = state.records.filter((item) => item.skuId === skuId);
  if (!records.length) throw new InventoryRuleError('SKU inventory not found.', 404);
  if ((input.threshold !== undefined && (!Number.isInteger(input.threshold) || input.threshold < 0)) || (input.reorderQuantity !== undefined && (!Number.isInteger(input.reorderQuantity) || input.reorderQuantity < 0))) throw new InventoryRuleError('Threshold and reorder quantity must be non-negative whole numbers.');
  for (const record of records) Object.assign(record, input, { updatedAt: now() });
  write(state); return records.map((item) => view(state, item));
}
export function getInventorySnapshot() { return read(); }
export function currentProductStock(product: Product) {
  const state = read();
  return product.skus.reduce((sum, sku) => sum + state.records.filter((item) => item.skuId === sku.id).reduce((total, record) => total + available(record), 0), 0);
}
