import { authRoutes, accountRoute } from './auth/routes';
import { lazy, Suspense } from 'react';
import type { RouteObject } from 'react-router-dom';
import { CheckoutLayout, CustomerAccountLayout } from './layouts/Boundaries';
import { NotFound, ServiceUnavailable, PageSkeleton } from './components/feedback';
import Placeholder from './pages/Placeholder';
const Storefront = lazy(() => import('./layouts/StorefrontLayout'));
const Home = lazy(() => import('./home/HomePage'));
const Directory = lazy(() => import('./catalog/Directory'));
const Listing = lazy(() => import('./catalog/Listing'));
const Catalog = lazy(() => import('./pages/Catalog'));
function planned(layout: string, paths: string[]): RouteObject[] {
  return paths.map((path) => {
    const title = path
      .split('/')
      .filter((x) => !x.startsWith(':'))
      .at(-1)!
      .replaceAll('-', ' ')
      .replace(/^./, (x) => x.toUpperCase());
    return {
      path,
      handle: { layout, title, pending: true },
      element: <Placeholder title={title} />,
    };
  });
}
export const storefrontRoutes: RouteObject = {
  path: '/',
  element: (
    <Suspense fallback={<PageSkeleton />}>
      <Storefront />
    </Suspense>
  ),
  errorElement: <ServiceUnavailable />,
  children: [
    ...[
      '',
      'categories',
      'category/:slug',
      'brands',
      'brand/:slug',
      'search',
      'products',
      'product/:slug',
    ].map((path) => {
      const mode = path.split('/')[0] || 'home';
      return {
        path,
        handle: { title: mode.charAt(0).toUpperCase() + mode.slice(1), layout: 'public' },
        element: !path ? (
          <Home />
        ) : mode === 'product' ? (
          <Catalog />
        ) : mode === 'categories' || mode === 'brands' ? (
          <Directory mode={mode} />
        ) : (
          <Listing mode={mode} />
        ),
      };
    }),
    ...planned('public', [
      'offers',
      'store/:sellerSlug',
      'cart',
      'wishlist',
      'about',
      'contact',
      'faq',
      'help',
      'terms-and-conditions',
      'privacy-policy',
      'shipping-policy',
      'return-policy',
    ]),
    authRoutes,
    {
      element: <CustomerAccountLayout />,
      children: [
        accountRoute,
        ...planned('account', [
          'account/profile',
          'account/addresses',
          'account/orders',
          'account/orders/:orderId',
          'account/wishlist',
          'account/returns',
          'account/reviews',
          'account/notifications',
          'account/support',
          'account/settings',
        ]),
      ],
    },
    {
      element: <CheckoutLayout />,
      children: planned('checkout', [
        'checkout',
        'checkout/address',
        'checkout/shipping',
        'checkout/payment',
        'order-success/:orderId',
      ]),
    },
    ...['seller/*', 'delivery/*', '*'].map((path) => ({
      path,
      handle: { title: 'Page not found' },
      element: <NotFound />,
    })),
  ],
};
