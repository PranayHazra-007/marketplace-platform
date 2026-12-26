import { promotionRoutes } from '@/modules/admin/promotions/routes';
import { notificationRoutes } from '@/modules/admin/notifications/routes';
import { reportRoutes } from '@/modules/admin/reports-analytics/routes';
import { cmsRoutes } from '@/modules/admin/cms/routes';
import { reviewRoutes } from '@/modules/admin/reviews/routes';
import { returnRoutes } from '@/modules/admin/returns-refunds/routes';
import { shippingRoutes } from '@/modules/admin/shipping/routes';
import { paymentRoutes } from '@/modules/admin/payments/routes';
import { orderRoutes } from '@/modules/admin/orders/routes';
import { supportRoutes } from '@/modules/admin/customer-support/routes';
import { adminUserRoutes } from '@/modules/admin/admin-users/routes';
import { rolesPermissionsRoutes } from '@/modules/admin/roles-permissions/routes';
import { ForbiddenPage } from '@/shared/access-control/components';
import {customerRoutes} from '@/modules/admin/customers/routes';
import { settingsRoutes } from '@/modules/admin/settings/routes';
import { auditRoutes } from '@/modules/admin/audit-logs/routes';
import { lazy, Suspense } from 'react';
import { createBrowserRouter, Navigate, Outlet } from 'react-router-dom';
import { LoadingSkeleton } from '@/components/feedback/States';
import { adminPages, adminProfilePage } from '@/config/admin-navigation';
import { AdminLayout } from '@/layouts/admin/AdminLayout';
import { ProtectedRoute } from '@/routes/ProtectedRoute';
import { PublicRoute } from '@/routes/PublicRoute';
import { HomeRedirect } from '@/routes/HomeRedirect';

const LoginPage = lazy(() => import('@/modules/admin/auth/pages/LoginPage'));
const AuthLayout = lazy(() => import('@/layouts/auth/AuthLayout'));
const DashboardPage = lazy(() => import('@/modules/admin/dashboard'));
const ProductsPage = lazy(() =>
  import('@/modules/admin/products').then(({ ProductsPage }) => ({ default: ProductsPage })),
);
const ProductEditorPage = lazy(() =>
  import('@/modules/admin/products').then(({ ProductEditorPage }) => ({
    default: ProductEditorPage,
  })),
);
const ProductDetailsPage = lazy(() =>
  import('@/modules/admin/products').then(({ ProductDetailsPage }) => ({
    default: ProductDetailsPage,
  })),
);
const ProductPreviewPage = lazy(() =>
  import('@/modules/admin/products').then(({ ProductPreviewPage }) => ({
    default: ProductPreviewPage,
  })),
);
const ProductApprovalsPage = lazy(() =>
  import('@/modules/admin/products').then(({ ProductApprovalsPage }) => ({
    default: ProductApprovalsPage,
  })),
);
const ProductImportPage = lazy(() =>
  import('@/modules/admin/products').then(({ ProductImportPage }) => ({
    default: ProductImportPage,
  })),
);
const InventoryOverviewPage = lazy(() => import('@/modules/admin/inventory/overview/pages/OverviewPage'));
const InventoryStockPage = lazy(() => import('@/modules/admin/inventory/stock/pages/StockPage'));
const InventoryStockDetailsPage = lazy(() => import('@/modules/admin/inventory/stock/pages/StockDetailsPage'));
const InventoryStockInPage = lazy(() => import('@/modules/admin/inventory/stock-in/pages/StockInPage'));
const InventoryReceiptCreatePage = lazy(() => import('@/modules/admin/inventory/stock-in/pages/CreateStockReceiptPage'));
const InventoryReceiptEditPage = lazy(() => import('@/modules/admin/inventory/stock-in/pages/EditStockReceiptPage'));
const InventoryReceiptDetailsPage = lazy(() => import('@/modules/admin/inventory/stock-in/pages/StockReceiptDetailsPage'));
const InventoryStockOutPage = lazy(() => import('@/modules/admin/inventory/stock-out/pages/StockOutPage'));
const InventoryIssueCreatePage = lazy(() => import('@/modules/admin/inventory/stock-out/pages/CreateStockIssuePage'));
const InventoryIssueEditPage = lazy(() => import('@/modules/admin/inventory/stock-out/pages/EditStockIssuePage'));
const InventoryIssueDetailsPage = lazy(() => import('@/modules/admin/inventory/stock-out/pages/StockIssueDetailsPage'));
const InventoryAdjustmentsPage = lazy(() => import('@/modules/admin/inventory/adjustments/pages/AdjustmentsPage'));
const InventoryAdjustmentCreatePage = lazy(() => import('@/modules/admin/inventory/adjustments/pages/CreateAdjustmentPage'));
const InventoryAdjustmentDetailsPage = lazy(() => import('@/modules/admin/inventory/adjustments/pages/AdjustmentDetailsPage'));
const InventoryReservationsPage = lazy(() => import('@/modules/admin/inventory/reservations/pages/ReservationsPage'));
const InventoryReservationCreatePage = lazy(() => import('@/modules/admin/inventory/reservations/pages/CreateReservationPage'));
const InventoryReservationDetailsPage = lazy(() => import('@/modules/admin/inventory/reservations/pages/ReservationDetailsPage'));
const InventoryMovementsPage = lazy(() => import('@/modules/admin/inventory/movements/pages/MovementsPage'));
const InventoryMovementDetailsPage = lazy(() => import('@/modules/admin/inventory/movements/pages/MovementDetailsPage'));
const InventoryCountsPage = lazy(() => import('@/modules/admin/inventory/stock-count/pages/StockCountsPage'));
const InventoryCountCreatePage = lazy(() => import('@/modules/admin/inventory/stock-count/pages/CreateStockCountPage'));
const InventoryCountDetailsPage = lazy(() => import('@/modules/admin/inventory/stock-count/pages/StockCountDetailsPage'));
const InventoryCountEditPage = lazy(() => import('@/modules/admin/inventory/stock-count/pages/EditStockCountPage'));
const InventoryAlertsPage = lazy(() => import('@/modules/admin/inventory/alerts/pages/InventoryAlertsPage'));
const InventoryValuationPage = lazy(() => import('@/modules/admin/inventory/valuation/pages/InventoryValuationPage'));
const InventoryReportsPage = lazy(() => import('@/modules/admin/inventory/reports/pages/InventoryReportsPage'));
const InventorySettingsPage = lazy(() => import('@/modules/admin/inventory/settings/pages/InventorySettingsPage'));
const WarehouseOverviewPage = lazy(() => import('@/modules/admin/warehouses/routes').then((module) => ({ default: module.WarehouseOverviewPage })));
const WarehouseListPage = lazy(() => import('@/modules/admin/warehouses/routes').then((module) => ({ default: module.WarehouseListPage })));
const WarehouseFormPage = lazy(() => import('@/modules/admin/warehouses/routes').then((module) => ({ default: module.WarehouseFormPage })));
const WarehouseDetailsPage = lazy(() => import('@/modules/admin/warehouses/routes').then((module) => ({ default: module.WarehouseDetailsPage })));
const StorageLocationsPage = lazy(() => import('@/modules/admin/warehouses/routes').then((module) => ({ default: module.StorageLocationsPage })));
const StorageLocationFormPage = lazy(() => import('@/modules/admin/warehouses/routes').then((module) => ({ default: module.StorageLocationFormPage })));
const StorageLocationDetailsPage = lazy(() => import('@/modules/admin/warehouses/routes').then((module) => ({ default: module.StorageLocationDetailsPage })));
const WarehouseStockPage = lazy(() => import('@/modules/admin/warehouses/routes').then((module) => ({ default: module.WarehouseStockPage })));
const WarehouseSkuDetailsPage = lazy(() => import('@/modules/admin/warehouses/routes').then((module) => ({ default: module.WarehouseSkuDetailsPage })));
const StockTransfersPage = lazy(() => import('@/modules/admin/warehouses/routes').then((module) => ({ default: module.StockTransfersPage })));
const StockTransferFormPage = lazy(() => import('@/modules/admin/warehouses/routes').then((module) => ({ default: module.StockTransferFormPage })));
const StockTransferDetailsPage = lazy(() => import('@/modules/admin/warehouses/routes').then((module) => ({ default: module.StockTransferDetailsPage })));
const InboundOperationsPage = lazy(() => import('@/modules/admin/warehouses/routes').then((module) => ({ default: module.InboundOperationsPage })));
const InboundFormPage = lazy(() => import('@/modules/admin/warehouses/routes').then((module) => ({ default: module.InboundFormPage })));
const InboundDetailsPage = lazy(() => import('@/modules/admin/warehouses/routes').then((module) => ({ default: module.InboundDetailsPage })));
const OutboundOperationsPage = lazy(() => import('@/modules/admin/warehouses/routes').then((module) => ({ default: module.OutboundOperationsPage })));
const OutboundFormPage = lazy(() => import('@/modules/admin/warehouses/routes').then((module) => ({ default: module.OutboundFormPage })));
const OutboundDetailsPage = lazy(() => import('@/modules/admin/warehouses/routes').then((module) => ({ default: module.OutboundDetailsPage })));
const CapacityManagementPage = lazy(() => import('@/modules/admin/warehouses/routes').then((module) => ({ default: module.CapacityManagementPage })));
const WarehouseStaffPage = lazy(() => import('@/modules/admin/warehouses/routes').then((module) => ({ default: module.WarehouseStaffPage })));
const WarehouseStaffDetailsPage = lazy(() => import('@/modules/admin/warehouses/routes').then((module) => ({ default: module.WarehouseStaffDetailsPage })));
const WarehouseReportsPage = lazy(() => import('@/modules/admin/warehouses/routes').then((module) => ({ default: module.WarehouseReportsPage })));
const WarehouseSettingsPage = lazy(() => import('@/modules/admin/warehouses/routes').then((module) => ({ default: module.WarehouseSettingsPage })));
const SellerOverviewPage = lazy(() => import('@/modules/admin/sellers/routes').then((module) => ({default:module.SellerOverviewPage})));
const SellersListPage = lazy(() => import('@/modules/admin/sellers/routes').then((module) => ({default:module.SellersListPage})));
const SellerFormPage = lazy(() => import('@/modules/admin/sellers/routes').then((module) => ({default:module.SellerFormPage})));
const SellerDetailsPage = lazy(() => import('@/modules/admin/sellers/routes').then((module) => ({default:module.SellerDetailsPage})));
const SellerApplicationsPage = lazy(() => import('@/modules/admin/sellers/routes').then((module) => ({default:module.SellerApplicationsPage})));
const SellerApplicationDetailsPage = lazy(() => import('@/modules/admin/sellers/routes').then((module) => ({default:module.SellerApplicationDetailsPage})));
const SellerVerificationPage = lazy(() => import('@/modules/admin/sellers/routes').then((module) => ({default:module.SellerVerificationPage})));
const SellerVerificationDetailsPage = lazy(() => import('@/modules/admin/sellers/routes').then((module) => ({default:module.SellerVerificationDetailsPage})));
const SellerStoresPage = lazy(() => import('@/modules/admin/sellers/routes').then((module) => ({default:module.SellerStoresPage})));
const SellerStoreDetailsPage = lazy(() => import('@/modules/admin/sellers/routes').then((module) => ({default:module.SellerStoreDetailsPage})));
const SellerStoreEditPage = lazy(() => import('@/modules/admin/sellers/routes').then((module) => ({default:module.SellerStoreEditPage})));
const SellerProductsPage = lazy(() => import('@/modules/admin/sellers/routes').then((module) => ({default:module.SellerProductsPage})));
const SellerInventoryPage = lazy(() => import('@/modules/admin/sellers/routes').then((module) => ({default:module.SellerInventoryPage})));
const SellerCommissionsPage = lazy(() => import('@/modules/admin/sellers/routes').then((module) => ({default:module.SellerCommissionsPage})));
const SellerCommissionFormPage = lazy(() => import('@/modules/admin/sellers/routes').then((module) => ({default:module.SellerCommissionFormPage})));
const SellerCommissionDetailsPage = lazy(() => import('@/modules/admin/sellers/routes').then((module) => ({default:module.SellerCommissionDetailsPage})));
const SellerSettlementsPage = lazy(() => import('@/modules/admin/sellers/routes').then((module) => ({default:module.SellerSettlementsPage})));
const SellerSettlementDetailsPage = lazy(() => import('@/modules/admin/sellers/routes').then((module) => ({default:module.SellerSettlementDetailsPage})));
const SellerPerformancePage = lazy(() => import('@/modules/admin/sellers/routes').then((module) => ({default:module.SellerPerformancePage})));
const SellerPerformanceDetailsPage = lazy(() => import('@/modules/admin/sellers/routes').then((module) => ({default:module.SellerPerformanceDetailsPage})));
const SellerDisputesPage = lazy(() => import('@/modules/admin/sellers/routes').then((module) => ({default:module.SellerDisputesPage})));
const SellerDisputeFormPage = lazy(() => import('@/modules/admin/sellers/routes').then((module) => ({default:module.SellerDisputeFormPage})));
const SellerDisputeDetailsPage = lazy(() => import('@/modules/admin/sellers/routes').then((module) => ({default:module.SellerDisputeDetailsPage})));
const SellerReportsPage = lazy(() => import('@/modules/admin/sellers/routes').then((module) => ({default:module.SellerReportsPage})));
const SellerSettingsPage = lazy(() => import('@/modules/admin/sellers/routes').then((module) => ({default:module.SellerSettingsPage})));
const ProfilePage = lazy(() => import('@/modules/admin/profile/ProfilePage'));
const CategoriesPage = lazy(() =>
  import('@/modules/admin/categories').then(({ CategoriesPage }) => ({ default: CategoriesPage })),
);
const CategoryEditorPage = lazy(() =>
  import('@/modules/admin/categories').then(({ CategoryEditorPage }) => ({
    default: CategoryEditorPage,
  })),
);
const CategoryDetailsPage = lazy(() =>
  import('@/modules/admin/categories').then(({ CategoryDetailsPage }) => ({
    default: CategoryDetailsPage,
  })),
);
const BrandsPage = lazy(() =>
  import('@/modules/admin/brands').then(({ BrandsPage }) => ({ default: BrandsPage })),
);
const BrandEditorPage = lazy(() =>
  import('@/modules/admin/brands').then(({ BrandEditorPage }) => ({ default: BrandEditorPage })),
);
const BrandDetailsPage = lazy(() =>
  import('@/modules/admin/brands').then(({ BrandDetailsPage }) => ({ default: BrandDetailsPage })),
);
const AttributesPage = lazy(() =>
  import('@/modules/admin/attributes').then(({ AttributesPage }) => ({ default: AttributesPage })),
);
const AttributeEditorPage = lazy(() =>
  import('@/modules/admin/attributes').then(({ AttributeEditorPage }) => ({
    default: AttributeEditorPage,
  })),
);
const AttributeDetailsPage = lazy(() =>
  import('@/modules/admin/attributes').then(({ AttributeDetailsPage }) => ({
    default: AttributeDetailsPage,
  })),
);
const GroupsPage = lazy(() =>
  import('@/modules/admin/attributes').then(({ GroupsPage }) => ({ default: GroupsPage })),
);
const GroupEditorPage = lazy(() =>
  import('@/modules/admin/attributes').then(({ GroupEditorPage }) => ({
    default: GroupEditorPage,
  })),
);
const ValuesPage = lazy(() =>
  import('@/modules/admin/attributes').then(({ ValuesPage }) => ({ default: ValuesPage })),
);
const CategoryMappingPage = lazy(() =>
  import('@/modules/admin/attributes').then(({ CategoryMappingPage }) => ({
    default: CategoryMappingPage,
  })),
);
const VariantConfigurationPage = lazy(() =>
  import('@/modules/admin/attributes').then(({ VariantConfigurationPage }) => ({
    default: VariantConfigurationPage,
  })),
);
const ComingSoon = lazy(() => import('@/components/common/ComingSoon'));
const RouteMessage = lazy(() => import('@/routes/RouteMessage'));

const suspense = (element: React.ReactNode) => (
  <Suspense
    fallback={
      <main className="standalone-feedback">
        <LoadingSkeleton label="Loading page" />
      </main>
    }
  >
    {element}
  </Suspense>
);

export const router = createBrowserRouter([
  { path: '/', element: <HomeRedirect /> },
  {
    element: <PublicRoute />,
    children: [
      {
        element: suspense(<AuthLayout />),
        children: [{ path: '/admin/login', element: <LoginPage /> }],
      },
    ],
  },
  {
    path: '/admin',
    element: <ProtectedRoute roles={['SUPER_ADMIN', 'ADMIN']} />,
    children: [
      {
        element: <AdminLayout />,
        children: [
          { index: true, element: <Navigate to="dashboard" replace /> },
          { path: 'dashboard', element: <DashboardPage /> },
          { path: adminProfilePage.slug, element: <ProfilePage /> },
          {
            path: 'products',
            children: [
              { index: true, element: <ProductsPage /> },
              { path: 'create', element: <ProductEditorPage /> },
              { path: 'approvals', element: <ProductApprovalsPage /> },
              { path: 'import', element: <ProductImportPage /> },
              { path: ':id/edit', element: <ProductEditorPage /> },
              { path: ':id/preview', element: <ProductPreviewPage /> },
              { path: ':id', element: <ProductDetailsPage /> },
            ],
          },
          {
            path: 'categories',
            children: [
              { index: true, element: <CategoriesPage /> },
              { path: 'create', element: <CategoryEditorPage /> },
              { path: ':id', element: <CategoryDetailsPage /> },
              { path: ':id/edit', element: <CategoryEditorPage /> },
            ],
          },
          {
            path: 'brands',
            children: [
              { index: true, element: <BrandsPage /> },
              { path: 'create', element: <BrandEditorPage /> },
              { path: ':id', element: <BrandDetailsPage /> },
              { path: ':id/edit', element: <BrandEditorPage /> },
            ],
          },
          {
            path: 'attributes',
            children: [
              { index: true, element: <AttributesPage /> },
              { path: 'create', element: <AttributeEditorPage /> },
              { path: 'groups', element: <GroupsPage /> },
              { path: 'groups/create', element: <GroupEditorPage /> },
              { path: 'groups/:id/edit', element: <GroupEditorPage /> },
              { path: 'category-mapping', element: <CategoryMappingPage /> },
              { path: 'category-mapping/:categoryId', element: <CategoryMappingPage /> },
              { path: 'variant-configuration', element: <VariantConfigurationPage /> },
              { path: ':id/values', element: <ValuesPage /> },
              { path: ':id/edit', element: <AttributeEditorPage /> },
              { path: ':id', element: <AttributeDetailsPage /> },
            ],
          },
          {
            path: 'inventory',
            element: <Outlet />,
            children: [
              { index: true, element: <Navigate to="overview" replace /> },
              { path: 'overview', element: <InventoryOverviewPage /> },
              { path: 'stock', element: <InventoryStockPage /> },
              { path: 'stock/:skuId', element: <InventoryStockDetailsPage /> },
              { path: 'stock-in', element: <InventoryStockInPage /> },
              { path: 'stock-in/create', element: <InventoryReceiptCreatePage /> },
              { path: 'stock-in/:id/edit', element: <InventoryReceiptEditPage /> },
              { path: 'stock-in/:id', element: <InventoryReceiptDetailsPage /> },
              { path: 'stock-out', element: <InventoryStockOutPage /> },
              { path: 'stock-out/create', element: <InventoryIssueCreatePage /> },
              { path: 'stock-out/:id/edit', element: <InventoryIssueEditPage /> },
              { path: 'stock-out/:id', element: <InventoryIssueDetailsPage /> },
              { path: 'adjustments', element: <InventoryAdjustmentsPage /> },
              { path: 'adjustments/create', element: <InventoryAdjustmentCreatePage /> },
              { path: 'adjustments/:id', element: <InventoryAdjustmentDetailsPage /> },
              { path: 'reservations', element: <InventoryReservationsPage /> },
              { path: 'reservations/create', element: <InventoryReservationCreatePage /> },
              { path: 'reservations/:id', element: <InventoryReservationDetailsPage /> },
              { path: 'movements', element: <InventoryMovementsPage /> },
              { path: 'movements/:id', element: <InventoryMovementDetailsPage /> },
              { path: 'stock-count', element: <InventoryCountsPage /> },
              { path: 'stock-count/create', element: <InventoryCountCreatePage /> },
              { path: 'stock-count/:id/edit', element: <InventoryCountEditPage /> },
              { path: 'stock-count/:id', element: <InventoryCountDetailsPage /> },
              { path: 'alerts', element: <InventoryAlertsPage /> },
              { path: 'valuation', element: <InventoryValuationPage /> },
              { path: 'reports', element: <InventoryReportsPage /> },
              { path: 'settings', element: <InventorySettingsPage /> },
            ],
          },
          {
            path: 'warehouses',
            element: <Outlet />,
            children: [
              { index: true, element: <Navigate to="overview" replace /> },
              { path: 'overview', element: <WarehouseOverviewPage /> },
              { path: 'list', element: <WarehouseListPage /> },
              { path: 'list/create', element: <WarehouseFormPage /> },
              { path: 'list/:id/edit', element: <WarehouseFormPage /> },
              { path: 'list/:id', element: <WarehouseDetailsPage /> },
              { path: 'locations', element: <StorageLocationsPage /> },
              { path: 'locations/create', element: <StorageLocationFormPage /> },
              { path: 'locations/:id/edit', element: <StorageLocationFormPage /> },
              { path: 'locations/:id', element: <StorageLocationDetailsPage /> },
              { path: 'stock', element: <WarehouseStockPage /> },
              { path: 'stock/:skuId', element: <WarehouseSkuDetailsPage /> },
              { path: 'transfers', element: <StockTransfersPage /> },
              { path: 'transfers/create', element: <StockTransferFormPage /> },
              { path: 'transfers/:id', element: <StockTransferDetailsPage /> },
              { path: 'inbound', element: <InboundOperationsPage /> },
              { path: 'inbound/create', element: <InboundFormPage /> },
              { path: 'inbound/:id', element: <InboundDetailsPage /> },
              { path: 'outbound', element: <OutboundOperationsPage /> },
              { path: 'outbound/create', element: <OutboundFormPage /> },
              { path: 'outbound/:id', element: <OutboundDetailsPage /> },
              { path: 'capacity', element: <CapacityManagementPage /> },
              { path: 'staff', element: <WarehouseStaffPage /> },
              { path: 'staff/:id', element: <WarehouseStaffDetailsPage /> },
              { path: 'reports', element: <WarehouseReportsPage /> },
              { path: 'settings', element: <WarehouseSettingsPage /> },
            ],
          },
          orderRoutes,
          paymentRoutes,
          shippingRoutes,
          returnRoutes,
          promotionRoutes,
          reviewRoutes,
          cmsRoutes,
          notificationRoutes,
          reportRoutes,
          customerRoutes,
          supportRoutes,
          adminUserRoutes,
          settingsRoutes,
          auditRoutes,
          rolesPermissionsRoutes,
          { path: 'forbidden', element: <ForbiddenPage /> },
          {
            path: 'sellers',
            element: <Outlet />,
            children: [
              { index: true, element: <Navigate to="overview" replace /> },
              { path: 'overview', element: <SellerOverviewPage /> },
              { path: 'list', element: <SellersListPage /> },
              { path: 'list/create', element: <SellerFormPage /> },
              { path: 'list/:id/edit', element: <SellerFormPage /> },
              { path: 'list/:id', element: <SellerDetailsPage /> },
              { path: 'applications', element: <SellerApplicationsPage /> },
              { path: 'applications/:id', element: <SellerApplicationDetailsPage /> },
              { path: 'verification', element: <SellerVerificationPage /> },
              { path: 'verification/:id', element: <SellerVerificationDetailsPage /> },
              { path: 'stores', element: <SellerStoresPage /> },
              { path: 'stores/:id/edit', element: <SellerStoreEditPage /> },
              { path: 'stores/:id', element: <SellerStoreDetailsPage /> },
              { path: 'products', element: <SellerProductsPage /> },
              { path: 'inventory', element: <SellerInventoryPage /> },
              { path: 'commissions', element: <SellerCommissionsPage /> },
              { path: 'commissions/create', element: <SellerCommissionFormPage /> },
              { path: 'commissions/:id/edit', element: <SellerCommissionFormPage /> },
              { path: 'commissions/:id', element: <SellerCommissionDetailsPage /> },
              { path: 'settlements', element: <SellerSettlementsPage /> },
              { path: 'settlements/:id', element: <SellerSettlementDetailsPage /> },
              { path: 'performance', element: <SellerPerformancePage /> },
              { path: 'performance/:id', element: <SellerPerformanceDetailsPage /> },
              { path: 'disputes', element: <SellerDisputesPage /> },
              { path: 'disputes/create', element: <SellerDisputeFormPage /> },
              { path: 'disputes/:id', element: <SellerDisputeDetailsPage /> },
              { path: 'reports', element: <SellerReportsPage /> },
              { path: 'settings', element: <SellerSettingsPage /> },
            ],
          },
          ...adminPages
            .filter((page) => !page.implemented)
            .map((page) => ({
              path: page.slug,
              element: <ComingSoon title={page.label} />,
            })),
        ],
      },
    ],
  },
  { path: '/403', element: suspense(<RouteMessage code={403} />) },
  { path: '/404', element: suspense(<RouteMessage code={404} />) },
  { path: '*', element: <Navigate to="/404" replace /> },
]);
