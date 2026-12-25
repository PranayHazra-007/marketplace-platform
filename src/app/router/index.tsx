import { lazy, Suspense } from 'react';
import { createBrowserRouter, Navigate } from 'react-router-dom';
import { LoadingSkeleton } from '@/components/feedback/States';
import { adminPages, adminProfilePage } from '@/config/admin-navigation';
import { AdminLayout } from '@/layouts/admin/AdminLayout';
import { ProtectedRoute } from '@/routes/ProtectedRoute';
import { PublicRoute } from '@/routes/PublicRoute';
import { HomeRedirect } from '@/routes/HomeRedirect';

const LoginPage = lazy(() => import('@/modules/admin/auth/pages/LoginPage'));
const AuthLayout = lazy(() => import('@/layouts/auth/AuthLayout'));
const DashboardPage = lazy(() => import('@/modules/admin/dashboard'));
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
    element: <ProtectedRoute roles={['SUPER_ADMIN']} />,
    children: [
      {
        element: <AdminLayout />,
        children: [
          { index: true, element: <Navigate to="dashboard" replace /> },
          { path: 'dashboard', element: <DashboardPage /> },
          { path: adminProfilePage.slug, element: <ProfilePage /> },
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
