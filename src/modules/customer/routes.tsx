import { authRoutes, accountRoute } from './auth/routes';
import { lazy, Suspense } from 'react';
import type { RouteObject } from 'react-router-dom';
import { CheckoutLayout, CustomerAccountLayout } from './layouts/Boundaries';
import { NotFound, ServiceUnavailable, PageSkeleton } from './components/feedback';
import Placeholder from './pages/Placeholder';
const Payment = lazy(() => import('./payment/PaymentPage'));
const Confirmation = lazy(() => import('./payment/OrderConfirmationPage'));
const Checkout = lazy(() => import('./checkout/CheckoutPage'));
const Cart = lazy(() => import('./cart/CartPage'));
const Wishlist = lazy(() => import('./wishlist/WishlistPage'));
const Shared = lazy(() => import('./wishlist/SharedPage'));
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

      'about',
      'contact',
      'faq',
      'help',
      'terms-and-conditions',
      'privacy-policy',
      'shipping-policy',
      'return-policy',
    ]),

    ...['cart', 'cart/saved-for-later'].map((path) => ({
      path,
      handle: { title: path === 'cart' ? 'Shopping cart' : 'Saved for later', layout: 'public' },
      element: <Cart />,
    })),
    { path: 'wishlist', handle: { title: 'My wishlist', layout: 'public' }, element: <Wishlist /> },
    {
      path: 'wishlist/shared/:shareId',
      handle: { title: 'Shared wishlist', layout: 'public' },
      element: <Shared />,
    },
    authRoutes,
    {
      element: <CustomerAccountLayout />,
      children: [
        {
          path: 'account/wishlist',
          handle: { title: 'My wishlist', layout: 'account' },
          element: <Wishlist />,
        },
        accountRoute,
        ...planned('account', [
          'account/profile',
          'account/addresses',
          'account/orders',
          'account/orders/:orderId',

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
      children: [
        ...['checkout', 'checkout/address', 'checkout/shipping', 'checkout/review'].map((path) => ({
          path,
          handle: { title: 'Checkout', layout: 'checkout' },
          element: <Checkout />,
        })),
        ...['checkout/payment', 'checkout/payment/pending', 'checkout/payment/failed'].map(
          (path) => ({
            path,
            handle: { title: 'Payment', layout: 'checkout' },
            element: <Payment />,
          }),
        ),
        {
          path: 'order-success/:orderId',
          handle: { title: 'Order confirmation', layout: 'checkout' },
          element: <Confirmation />,
        },
      ],
    },
    ...['seller/*', 'delivery/*', '*'].map((path) => ({
      path,
      handle: { title: 'Page not found' },
      element: <NotFound />,
    })),
  ],
};
