import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { InventoryFilters, InventoryLine, InventorySettings, StockCount } from '../types';
import { inventoryService } from '../services/inventory';

export const inventoryKey = ['admin', 'inventory'] as const;
export const inventoryQueries = {
  summary: () => ({ queryKey: [...inventoryKey, 'summary'], queryFn: ({ signal }: { signal: AbortSignal }) => inventoryService.summary(signal) }),
  analytics: () => ({ queryKey: [...inventoryKey, 'analytics'], queryFn: ({ signal }: { signal: AbortSignal }) => inventoryService.analytics(signal) }),
  stock: (filters: InventoryFilters) => ({ queryKey: [...inventoryKey, 'stock', filters], queryFn: ({ signal }: { signal: AbortSignal }) => inventoryService.stock(filters, signal) }),
  sku: (skuId: string) => ({ queryKey: [...inventoryKey, 'sku', skuId], queryFn: ({ signal }: { signal: AbortSignal }) => inventoryService.sku(skuId, signal), enabled: Boolean(skuId) }),
  locations: () => ({ queryKey: [...inventoryKey, 'locations'], queryFn: ({ signal }: { signal: AbortSignal }) => inventoryService.locations(signal) }),
  documents: (type: 'receipt' | 'issue' | 'adjustment') => ({ queryKey: [...inventoryKey, type + 's'], queryFn: ({ signal }: { signal: AbortSignal }) => inventoryService.documents(type, signal) }),
  reservations: () => ({ queryKey: [...inventoryKey, 'reservations'], queryFn: ({ signal }: { signal: AbortSignal }) => inventoryService.reservations(signal) }),
  movements: (filters: { search?: string; type?: string; location?: string; page?: number; pageSize?: number }) => ({ queryKey: [...inventoryKey, 'movements', filters], queryFn: ({ signal }: { signal: AbortSignal }) => inventoryService.movements(filters, signal) }),
  counts: () => ({ queryKey: [...inventoryKey, 'counts'], queryFn: ({ signal }: { signal: AbortSignal }) => inventoryService.counts(signal) }),
  alerts: () => ({ queryKey: [...inventoryKey, 'alerts'], queryFn: ({ signal }: { signal: AbortSignal }) => inventoryService.alerts(signal) }),
  valuation: () => ({ queryKey: [...inventoryKey, 'valuation'], queryFn: ({ signal }: { signal: AbortSignal }) => inventoryService.valuation(signal) }),
  settings: () => ({ queryKey: [...inventoryKey, 'settings'], queryFn: ({ signal }: { signal: AbortSignal }) => inventoryService.settings(signal) }),
};
function useInventoryMutation<TInput, TOutput>(mutationFn: (input: TInput) => Promise<TOutput>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: inventoryKey }),
        client.invalidateQueries({ queryKey: ['admin', 'products'] }),
        client.invalidateQueries({ queryKey: ['admin', 'dashboard'] }),
      ]);
      toast.success('Inventory updated');
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : 'Inventory update failed.'),
  });
}
export const useCreateDocument = () => useInventoryMutation((input: { type: 'receipt' | 'issue' | 'adjustment'; lines: InventoryLine[]; reason: string; notes?: string; referenceNumber?: string }) => inventoryService.createDocument(input.type, input));
export const useUpdateDocument = () => useInventoryMutation((input: { type: 'receipt' | 'issue'; id: string; lines: InventoryLine[]; reason: string; notes?: string; referenceNumber?: string }) => inventoryService.updateDocument(input.type, input.id, input));
export const usePostDocument = () => useInventoryMutation((input: { type: 'receipt' | 'issue' | 'adjustment'; id: string }) => inventoryService.postDocument(input.type, input.id));
export const useCreateReservation = () => useInventoryMutation((input: Parameters<typeof inventoryService.createReservation>[0]) => inventoryService.createReservation(input));
export const useReservationAction = () => useInventoryMutation((input: { id: string; action: 'release' | 'fulfill' | 'cancel' | 'expire'; quantity?: number }) => inventoryService.reservationAction(input.id, input.action, input.quantity));
export const useReverseMovement = () => useInventoryMutation((input: { id: string; reason: string }) => inventoryService.reverseMovement(input.id, input.reason));
export const useCreateCount = () => useInventoryMutation((input: Parameters<typeof inventoryService.createCount>[0]) => inventoryService.createCount(input));
export const useUpdateCount = () => useInventoryMutation((input: { id: string; lines: StockCount['lines'] }) => inventoryService.updateCount(input.id, input.lines));
export const useReconcileCount = () => useInventoryMutation((id: string) => inventoryService.reconcileCount(id));
export const useAlertStatus = () => useInventoryMutation((input: { id: string; status: 'acknowledged' | 'dismissed' }) => inventoryService.alertStatus(input.id, input.status));
export const useSaveInventorySettings = () => useInventoryMutation((input: Partial<InventorySettings>) => inventoryService.saveSettings(input));
export const useSaveSkuSettings = () => useInventoryMutation((input: { id: string; trackInventory?: boolean; threshold?: number; reorderQuantity?: number; backorderAllowed?: boolean }) => inventoryService.updateSkuSettings(input.id, input));
