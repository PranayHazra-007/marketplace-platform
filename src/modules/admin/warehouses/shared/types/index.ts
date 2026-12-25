export type WarehouseType = 'regional-distribution-center' | 'fulfillment-center' | 'seller-warehouse' | 'pickup-center' | 'returns-center' | 'shared-fulfillment';
export type WarehouseOwnership = 'platform' | 'seller' | 'shared';
export type Warehouse = {
  id: string; name: string; code: string; type: WarehouseType; ownership: WarehouseOwnership;
  sellerId: string | null; description: string; active: boolean; operationalStatus: 'operational' | 'maintenance' | 'closed'; isDefault: boolean;
  address1: string; address2: string; city: string; district: string; state: string; pinCode: string; country: string;
  latitude: number | null; longitude: number | null; manager: string; contactPerson: string; email: string; phone: string;
  workingDays: string[]; openingTime: string; closingTime: string; pickupCutoff: string;
  canReceive: boolean; canDispatch: boolean; canTransfer: boolean; canProcessReturns: boolean;
  totalArea: number | null; usableArea: number | null; areaUnit: 'sqft' | 'sqm'; storageVolume: number | null; volumeUnit: 'cuft' | 'cum'; maxWeightKg: number | null;
  createdAt: string; updatedAt: string;
};
export type StorageLocationType = 'zone' | 'aisle' | 'rack' | 'shelf' | 'bin' | 'receiving' | 'dispatch' | 'quarantine' | 'returns' | 'bulk';
export type StorageLocation = {
  id: string; warehouseId: string; parentId: string | null; name: string; code: string; type: StorageLocationType;
  path: string; stockLocationId: string | null; capacity: number | null; capacityUnit: 'slots' | 'kg' | 'litres' | 'm3';
  maxWeightKg: number | null; allowedCategoryIds: string[]; sellerId: string | null;
  sellable: boolean; active: boolean; createdAt: string; updatedAt: string;
};
export type TransferStatus = 'draft' | 'pending-approval' | 'approved' | 'rejected' | 'ready-for-dispatch' | 'in-transit' | 'partially-received' | 'received' | 'exception' | 'cancelled';
export type TransferLine = { skuId: string; sellerId: string | null; requested: number; approved: number; dispatched: number; received: number; reservationId: string | null; sourceLocationId: string; destinationLocationId: string; discrepancy: number };
export type WarehouseTransfer = { id: string; reference: string; sourceWarehouseId: string; destinationWarehouseId: string; sellerId: string | null; lines: TransferLine[]; reason: string; requestedBy: string; approvedBy: string | null; dispatchedBy: string | null; receivedBy: string | null; expectedDate: string; status: TransferStatus; notes: string; createdAt: string; updatedAt: string; activity: { at: string; label: string; actor: string; detail: string }[] };
export type InboundStatus = 'expected' | 'arrived' | 'inspection-pending' | 'inspected' | 'putaway-pending' | 'partially-put-away' | 'completed' | 'exception' | 'cancelled';
export type InboundLine = { skuId: string; expected: number; received: number; accepted: number; damaged: number; rejected: number; putAway: number; receivingLocationId: string; destinationLocationId: string | null; unitCostMinor: number | null };
export type WarehouseInbound = { id: string; reference: string; warehouseId: string; sellerId: string | null; type: 'supplier' | 'seller' | 'transfer' | 'return' | 'opening'; sourceReference: string; transferId: string | null; expectedAt: string; arrivedAt: string | null; status: InboundStatus; lines: InboundLine[]; notes: string; createdAt: string; updatedAt: string };
export type OutboundStatus = 'pending' | 'allocated' | 'picking' | 'picked' | 'packing' | 'packed' | 'ready-for-dispatch' | 'dispatched' | 'exception' | 'cancelled';
export type OutboundLine = { skuId: string; required: number; allocated: number; picked: number; packed: number; dispatched: number; reservationId: string | null; locationId: string };
export type WarehouseOutbound = { id: string; reference: string; warehouseId: string; sellerId: string | null; type: 'order' | 'transfer' | 'supplier-return' | 'other'; sourceReference: string; transferId: string | null; lines: OutboundLine[]; assignedStaffId: string | null; packageCount: number; weightKg: number | null; notes: string; status: OutboundStatus; createdAt: string; updatedAt: string };
export type WarehouseStaff = { id: string; name: string; email: string; employeeCode: string; warehouseId: string; role: 'manager' | 'supervisor' | 'inventory-operator' | 'receiving-operator' | 'picking-operator' | 'packing-operator' | 'dispatch-operator' | 'quality-inspector'; shift: string; active: boolean; activeTasks: number };
export type WarehouseSettings = { defaultWarehouseId: string; warehouseCodeFormat: string; locationCodeFormat: string; hierarchyLevels: StorageLocationType[]; capacityTracking: 'slots' | 'weight' | 'volume' | 'area'; requireTransferApproval: boolean; allowPartialDispatch: boolean; allowPartialReceipt: boolean; requireDiscrepancyReason: boolean; requireInspection: boolean; requirePutawayConfirmation: boolean; requirePicking: boolean; requirePacking: boolean; requireDispatchConfirmation: boolean; capacityAlertThreshold: number; enforceCapacity: boolean };
export type WarehouseFilters = { search: string; type: string; ownership: string; seller: string; state: string; city: string; status: string; utilization: string; sort: 'name' | 'code' | 'city' | 'stock' | 'utilization' | 'updatedAt'; direction: 'asc' | 'desc'; page: number; pageSize: number };
export type WarehouseListItem = Warehouse & { locationCount: number; occupiedLocations: number; totalSkus: number; onHand: number; utilization: number | null; storageStatus: 'available' | 'near-capacity' | 'full' | 'incomplete' };
export type StorageLocationView = StorageLocation & { warehouseName: string; skus: number; units: number; occupied: number; utilization: number | null };
export type StorageLocationTree = StorageLocationView & { children: StorageLocationTree[] };
export type WarehousePage = { items: WarehouseListItem[]; total: number; page: number; pageSize: number };
export type WarehouseSummary = { total: number; active: number; inactive: number; platformOwned: number; sellerOwned: number; locations: number; occupiedLocations: number; utilization: number | null; onHand: number; incoming: number; pendingTransfers: number; inTransit: number; pendingOutbound: number; nearCapacity: number };
export class WarehouseRuleError extends Error { constructor(message: string, public status = 400, public field?: string) { super(message); this.name = 'WarehouseRuleError'; } }
