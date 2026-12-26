export type InventoryStatus = 'in-stock' | 'low-stock' | 'out-of-stock' | 'backorder' | 'not-tracked';
export type InventoryRecord = {
  id: string;
  productId: string;
  skuId: string;
  sellerId: string | null;
  locationId: string;
  onHand: number;
  reserved: number;
  unavailable: number;
  incoming: number;
  backordered: number;
  threshold: number;
  reorderQuantity: number;
  trackInventory: boolean;
  backorderAllowed: boolean;
  averageUnitCostMinor: number | null;
  lastMovementAt: string;
  lastCountAt: string | null;
  createdAt: string;
  updatedAt: string;
};
export type StockLocation = { id: string; name: string; sellerId: string | null; active: boolean };
export type MovementType =
  | 'opening-stock' | 'stock-receipt' | 'stock-issue' | 'adjustment-increase'
  | 'adjustment-decrease' | 'reservation-created' | 'reservation-released'
  | 'reservation-fulfilled' | 'damage-classification' | 'stock-recovery'
  | 'stock-count-adjustment' | 'corrective-reversal' | 'transfer-dispatch'
  | 'transfer-receipt' | 'putaway' | 'outbound-dispatch' | 'inbound-receipt';
export type StockMovement = {
  id: string; reference: string; inventoryId: string; productId: string; skuId: string;
  sellerId: string | null; locationId: string; type: MovementType; quantity: number;
  before: number; after: number; bucket: 'on-hand' | 'reserved' | 'unavailable' | 'incoming';
  sourceType: string; sourceId: string; reason: string; notes: string; actor: string; at: string;
};
export type TransactionStatus = 'draft' | 'posted';
export type InventoryLine = { skuId: string; locationId: string; quantity: number; unitCostMinor: number | null };
export type StockDocument = {
  id: string; reference: string; status: TransactionStatus; type: 'receipt' | 'issue' | 'adjustment';
  reason: string; notes: string; referenceNumber: string; lines: InventoryLine[];
  createdAt: string; postedAt: string | null; actor: string;
};
export type ReservationStatus = 'active' | 'partially-fulfilled' | 'fulfilled' | 'released' | 'expired' | 'cancelled';
export type StockReservation = {
  id: string; reference: string; skuId: string; inventoryId: string; locationId: string;
  referenceType: string; referenceId: string; quantity: number; fulfilled: number; released: number;
  status: ReservationStatus; reservedAt: string; expiresAt: string | null; actor: string;
};
export type StockCountStatus = 'draft' | 'in-progress' | 'pending-review' | 'reconciled' | 'cancelled';
export type StockCountLine = { inventoryId: string; skuId: string; expected: number; counted: number | null; reason: string; snapshotUpdatedAt: string };
export type StockCount = {
  id: string; reference: string; locationId: string; type: string; status: StockCountStatus;
  lines: StockCountLine[]; createdAt: string; countedAt: string | null; reconciledAt: string | null;
};
export type InventoryAlert = {
  id: string; inventoryId: string; type: 'low-stock' | 'out-of-stock'; severity: 'warning' | 'critical';
  status: 'active' | 'acknowledged' | 'resolved'; createdAt: string; acknowledgedAt: string | null; skuId?: string;
};
export type InventorySettings = {
  defaultTracking: boolean; defaultThreshold: number; defaultReorderQuantity: number;
  defaultBackorderAllowed: boolean; lowStockAlerts: boolean; outOfStockAlerts: boolean;
  reservationExpiryHours: number; defaultLocationId: string; countRequiresReason: boolean;
};
export type InventoryView = InventoryRecord & {
  productName: string; productCode: string; productSlug: string; productImage: string | null;
  skuCode: string; barcode: string; combination: Record<string, string>; categoryId: string;
  categoryName: string; brandId: string | null; brandName: string; sellerName: string;
  locationName: string; available: number; status: InventoryStatus; sellingMinor: number;
};
export type InventoryFilters = {
  search: string; category: string; brand: string; seller: string; location: string;
  status: string; type: string; tracking: string; backorder: string; min: string; max: string;
  sort: 'product' | 'sku' | 'onHand' | 'available' | 'reserved' | 'updatedAt';
  direction: 'asc' | 'desc'; page: number; pageSize: number;
};
export type InventoryList = { items: InventoryView[]; total: number; page: number; pageSize: number };
export type InventorySummary = {
  skus: number; onHand: number; available: number; reserved: number; incoming: number;
  unavailable: number; low: number; out: number; valuationMinor: number | null;
  sellableValueMinor: number | null; reservedValueMinor: number | null;
  unavailableValueMinor: number | null; averageUnitCostMinor: number | null;
};
export type InventoryState = {
  version: 1; locations: StockLocation[]; records: InventoryRecord[]; movements: StockMovement[];
  receipts: StockDocument[]; issues: StockDocument[]; adjustments: StockDocument[];
  reservations: StockReservation[]; counts: StockCount[]; alerts: InventoryAlert[];
  settings: InventorySettings;
};
export class InventoryRuleError extends Error {
  constructor(message: string, public status = 400, public field?: string) {
    super(message);
    this.name = 'InventoryRuleError';
  }
}
