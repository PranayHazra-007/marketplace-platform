# Customer storefront · Phases 01–07

Run `npm run dev` in client with the existing development mock API enabled. Open `/` for the store and `/admin/login` for staff. The router replaces the former root redirect. Both interfaces use the same providers, QueryClient, toast host and MSW worker.

## Files and boundaries

- `routes.tsx` owns customer routes and handle metadata. Pending routes carry `pending: true`.
- `layouts/StorefrontLayout.tsx` owns the public chrome, metadata and scroll restoration. `layouts/Boundaries.tsx` contains auth, account and checkout outlets. See [customer authentication](auth/README.md) for the session lifecycle and development tests.
- `components/header.tsx` contains the announcement, navigation, account menu, PIN preference, [search and suggestions](search/README.md) and mobile bar. `components/footer.tsx` accepts published navigation groups and business settings.
- `components/cards.tsx` provides product and category cards, stock, rating, image, price and discount components. Product actions are optional slots.
- `components/common.tsx` provides headers, breadcrumbs, quantity and Radix dialog primitives. `components/feedback.tsx` contains loading, empty, retry, service unavailable and not found states.
- [Dynamic homepage](home/README.md) owns / and consumes the shared public catalog.
- `pages/Catalog.tsx` loads the [product details page](products/README.md). [Catalog](catalog/README.md) owns category and brand directories and listings. `pages/Placeholder.tsx` labels future pages.
- `types.ts`, `utils.ts`, `services/storefront.ts` and `stores/customer.ts` define public models, money helpers, query keys and guest state. Only the delivery PIN preference and dismissed announcement are persisted under storefront-preferences-v1. A PIN does not guarantee service.
- `storefront.css` scopes tokens and styles under sf-prefixed selectors. Breakpoints are 1100, 760 and 480 CSS pixels. `tee.svg` illustrates the seeded cotton tee. Other seeded pictures reuse the shared product sprite. Uploaded media uses the existing IndexedDB resolver.
- New files under src/mocks are `data/storefront.ts`, `handlers/storefront.ts` and `storefront-check.mjs`. Existing changes are limited to src/app/router/index.tsx, src/mocks/browser.ts and src/main.tsx.

## Routes

| State | Paths |
| --- | --- |
| Storefront and catalog | /, /categories, /category/:slug, /products, /brands, /brand/:slug, /product/:slug?variant=… |
| Search | /search?q=headphones |
| Pending public | /offers, /store/:sellerSlug |
| [Shopping cart](cart/README.md) | /cart, /cart/saved-for-later |
| [Wishlist](wishlist/README.md) | /wishlist, /account/wishlist (protected), /wishlist/shared/:shareId |
| Pending information | /about, /contact, /faq, /help, /terms-and-conditions, /privacy-policy, /shipping-policy, /return-policy |
| Customer access | /login, /register, /forgot-password, /verify-email, /verify-phone, /reset-password, /account-locked, /account |
| Protected placeholders | /account/profile, /account/addresses, /account/orders, /account/orders/:orderId, /account/returns, /account/reviews, /account/notifications, /account/support, /account/settings |
| [Payment](payment/README.md) | /checkout/payment, /checkout/payment/pending, /checkout/payment/failed, /order-success/:orderId |
| [Checkout](checkout/README.md) | /checkout, /checkout/address, /checkout/shipping, /checkout/review |
| Reserved | /seller/*, /delivery/* |

## Public data

GET under /api/storefront supports config, navigation, categories, categories/:slug, brands, products, products/:slug, banners, announcements and footer. Individual hidden and unknown records return 404. Customer responses use an explicit field list. Active categories require visible ancestors. Products require published, approved public records, active associated brands, eligible stores and at least one active SKU with stock at an eligible site. Stock subtracts reservations and unavailable units. Prices represent available variants in paise. A crossed-out MRP requires a consistent original price. No sales or seller contact details are included.

The API reads shared storage on request. Queries refresh on mount, focus and changes to admin storage in another tab. The development worker runs only in Vite development mode. A production deployment needs real public endpoints, authorization and SPA history fallback. Mock storage and public projections are not a security boundary.

This checkout routes CMS, settings, public notifications, reviews and role management to Coming Soon. The store derives the display name from the configured app name and uses the layer mark. Defaults are INR, en-IN and Asia/Kolkata. Banners and announcements are empty. Footer contact, social, payment and policy data are absent. Replace the empty public sources with published-only projections once repositories exist. Never forward staff notifications or account records.

## Checks

Run `npm run typecheck`, `npm run lint`, `npm run build -- --configLoader runner` and the following standalone tests individually.

- `node src/mocks/storefront-check.mjs`
- `node src/mocks/customer-check.mjs`
- `node src/mocks/order-check.mjs`

The storefront test uses in-memory storage, Vite SSR and MSW. It verifies API responses, eligibility changes, admin credential handling, store separation, route matching and static rendering. Browser checks still needed include drawer focus return, Escape and outside click, keyboard menus, browser history, reload, theme switching, touch targets and overflow at 320, 390, 768, 1024 and 1440 pixels.
