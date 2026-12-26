export { sellerOptions } from '@/modules/admin/sellers/shared/services/repository';
import { sellerOptions } from '@/modules/admin/sellers/shared/services/repository';
export const sellerAccountExists = (sellerId: string) =>
  sellerOptions().some((seller) => seller.id === sellerId);
export const sellerCanAcceptCatalogWork = (sellerId: string) =>
  sellerOptions().some((seller) => seller.id === sellerId && seller.active);
