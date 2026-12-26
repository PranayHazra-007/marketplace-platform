// Inventory uses the same browser-persisted repository as its admin feature.
// Keeping this adapter under mocks/data lets MSW own all HTTP-facing access.
export * from '@/modules/admin/inventory/shared/services/repository';
