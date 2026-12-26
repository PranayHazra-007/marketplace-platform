import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { inventoryKey } from '@/modules/admin/inventory/shared/hooks/use-inventory';
import type { WarehouseFilters } from '../types';
import { warehouseService } from '../services/warehouses';

export const warehouseKey = ['admin', 'warehouses'] as const;
export const warehouseQueries = {
  summary: () => ({ queryKey: [...warehouseKey, 'summary'], queryFn: ({ signal }: { signal: AbortSignal }) => warehouseService.summary(signal) }),
  analytics: () => ({ queryKey: [...warehouseKey, 'analytics'], queryFn: ({ signal }: { signal: AbortSignal }) => warehouseService.analytics(signal) }),
  list: (filters: WarehouseFilters) => ({ queryKey: [...warehouseKey, 'list', filters], queryFn: ({ signal }: { signal: AbortSignal }) => warehouseService.list(filters, signal) }),
  detail: (id: string) => ({ queryKey: [...warehouseKey, 'detail', id], queryFn: ({ signal }: { signal: AbortSignal }) => warehouseService.detail(id, signal), enabled: Boolean(id) }),
  locations: (filters: { search?: string; warehouseId?: string; type?: string; occupancy?: string; status?: string }) => ({ queryKey: [...warehouseKey, 'locations', filters], queryFn: ({ signal }: { signal: AbortSignal }) => warehouseService.locations(filters, signal) }),
  locationTree: (warehouseId?: string) => ({ queryKey: [...warehouseKey, 'location-tree', warehouseId], queryFn: ({ signal }: { signal: AbortSignal }) => warehouseService.locationTree(warehouseId, signal) }),
  stock: (filters: Parameters<typeof warehouseService.stock>[0]) => ({ queryKey: [...warehouseKey, 'stock', filters], queryFn: ({ signal }: { signal: AbortSignal }) => warehouseService.stock(filters, signal) }),
  transfers: (filters: Parameters<typeof warehouseService.transfers>[0]) => ({ queryKey: [...warehouseKey, 'transfers', filters], queryFn: ({ signal }: { signal: AbortSignal }) => warehouseService.transfers(filters, signal) }),
  transfer: (id: string) => ({ queryKey: [...warehouseKey, 'transfer', id], queryFn: ({ signal }: { signal: AbortSignal }) => warehouseService.transfer(id, signal) }),
  inbound: (filters: Parameters<typeof warehouseService.inbound>[0]) => ({ queryKey: [...warehouseKey, 'inbound', filters], queryFn: ({ signal }: { signal: AbortSignal }) => warehouseService.inbound(filters, signal) }),
  inboundDetail: (id: string) => ({ queryKey: [...warehouseKey, 'inbound-detail', id], queryFn: ({ signal }: { signal: AbortSignal }) => warehouseService.inboundDetail(id, signal) }),
  outbound: (filters: Parameters<typeof warehouseService.outbound>[0]) => ({ queryKey: [...warehouseKey, 'outbound', filters], queryFn: ({ signal }: { signal: AbortSignal }) => warehouseService.outbound(filters, signal) }),
  outboundDetail: (id: string) => ({ queryKey: [...warehouseKey, 'outbound-detail', id], queryFn: ({ signal }: { signal: AbortSignal }) => warehouseService.outboundDetail(id, signal) }),
  capacity: () => ({ queryKey: [...warehouseKey, 'capacity'], queryFn: ({ signal }: { signal: AbortSignal }) => warehouseService.capacity(signal) }),
  staff: (warehouseId?: string) => ({ queryKey: [...warehouseKey, 'staff', warehouseId], queryFn: ({ signal }: { signal: AbortSignal }) => warehouseService.staff(warehouseId, signal) }),
  settings: () => ({ queryKey: [...warehouseKey, 'settings'], queryFn: ({ signal }: { signal: AbortSignal }) => warehouseService.settings(signal) }),
};
function useWarehouseMutation<TInput, TOutput>(mutationFn: (input: TInput) => Promise<TOutput>, message: string) {
  const client = useQueryClient();
  return useMutation({ mutationFn, onSuccess: async () => { await Promise.all([client.invalidateQueries({ queryKey: ['admin','orders'] }),client.invalidateQueries({ queryKey: warehouseKey }), client.invalidateQueries({ queryKey: inventoryKey }), client.invalidateQueries({ queryKey: ['admin', 'products'] }), client.invalidateQueries({ queryKey: ['admin', 'dashboard'] })]); toast.success(message); }, onError: (error) => toast.error(error instanceof Error ? error.message : 'Warehouse operation failed.') });
}
export const useSaveWarehouse = () => useWarehouseMutation((input: { id?: string; values: Parameters<typeof warehouseService.save>[0] }) => warehouseService.save(input.values, input.id), 'Warehouse saved');
export const useWarehouseStatus = () => useWarehouseMutation((input: { id: string; active: boolean }) => warehouseService.status(input.id, input.active), 'Warehouse status updated');
export const useWarehouseDefault = () => useWarehouseMutation((id: string) => warehouseService.setDefault(id), 'Default warehouse updated');
export const useSaveLocation = () => useWarehouseMutation((input: { id?: string; values: Parameters<typeof warehouseService.saveLocation>[0] }) => warehouseService.saveLocation(input.values, input.id), 'Storage location saved');
export const useDeleteLocation = () => useWarehouseMutation((id: string) => warehouseService.deleteLocation(id), 'Storage location deleted');
export const useCreateTransfer = () => useWarehouseMutation((input: Parameters<typeof warehouseService.createTransfer>[0]) => warehouseService.createTransfer(input), 'Transfer draft created');
export const useTransferAction = () => useWarehouseMutation((input: { id: string; action: 'submit' | 'approve' | 'reject' | 'dispatch' | 'receive' | 'cancel'; reason?: string; quantities?: { skuId: string; quantity: number }[]; receipts?: { skuId: string; quantity: number; discrepancyReason?: string }[] }) => input.action === 'submit' ? warehouseService.submitTransfer(input.id) : input.action === 'approve' ? warehouseService.approveTransfer(input.id) : input.action === 'reject' ? warehouseService.rejectTransfer(input.id, input.reason ?? '') : input.action === 'dispatch' ? warehouseService.dispatchTransfer(input.id, input.quantities ?? []) : input.action === 'receive' ? warehouseService.receiveTransfer(input.id, input.receipts ?? []) : warehouseService.cancelTransfer(input.id, input.reason ?? 'Cancelled by admin'), 'Transfer workflow updated');
export const useCreateInbound = () => useWarehouseMutation((input: Parameters<typeof warehouseService.createInbound>[0]) => warehouseService.createInbound(input), 'Inbound task created');
export const useInboundAction = () => useWarehouseMutation((input: { id: string; action: 'receive' | 'inspect' | 'putaway'; quantities?: { skuId: string; received: number }[]; inspection?: { skuId: string; accepted: number; damaged: number; rejected: number }[]; putaway?: { skuId: string; acceptedQuantity: number; damagedQuantity?: number }[] }) => input.action === 'receive' ? warehouseService.arriveInbound(input.id, input.quantities ?? []) : input.action === 'inspect' ? warehouseService.inspectInbound(input.id, input.inspection ?? []) : warehouseService.putawayInbound(input.id, input.putaway ?? []), 'Inbound workflow updated');
export const useCreateOutbound = () => useWarehouseMutation((input: Parameters<typeof warehouseService.createOutbound>[0]) => warehouseService.createOutbound(input), 'Outbound task created');
export const useOutboundAction = () => useWarehouseMutation((input: { id: string; action: 'allocate' | 'pick' | 'pack' | 'dispatch' | 'cancel'; quantities?: { skuId: string; quantity: number }[] }) => input.action === 'allocate' ? warehouseService.allocateOutbound(input.id) : input.action === 'pick' || input.action === 'pack' ? warehouseService.processOutbound(input.id, input.action, input.quantities ?? []) : input.action === 'dispatch' ? warehouseService.dispatchOutbound(input.id) : warehouseService.cancelOutbound(input.id), 'Outbound workflow updated');
export const useAssignWarehouseStaff = () => useWarehouseMutation((input: Parameters<typeof warehouseService.assignStaff>[0]) => warehouseService.assignStaff(input), 'Warehouse staff assignment saved');
export const useSaveWarehouseSettings = () => useWarehouseMutation((input: Parameters<typeof warehouseService.saveSettings>[0]) => warehouseService.saveSettings(input), 'Warehouse settings saved');
