# Commerce Admin

Commerce Admin is the admin frontend for a multi-vendor marketplace. It includes Super Admin sign-in, the responsive admin shell, and a dashboard and Category Management module backed by a local mock API. The sidebar maps the future admin modules to a shared Coming Soon page.

## Run locally

Use Node.js 22.12 or later, or Node.js 20.19 or later on the Node 20 line.

```bash
cd client
npm install
npm run dev
```

Open the local URL printed by Vite. The mock service worker needs a secure context such as localhost. On a Windows PowerShell installation that blocks npm scripts, use `npm.cmd` in place of `npm`.

The included local `.env` uses the following demo credentials.

| Email               | Password    | Role          |
| ------------------- | ----------- | ------------- |
| `admin@example.com` | `Admin@123` | `SUPER_ADMIN` |

If you start from a checkout without `.env`, copy `.env.example` to `.env` and set the two demo credential variables to the values you want to test. Restart Vite after changing environment variables.

| Variable                    | Purpose                                                   |
| --------------------------- | --------------------------------------------------------- |
| `VITE_APP_NAME`             | Name used in the admin shell and browser title            |
| `VITE_APP_MODE`             | Environment label                                         |
| `VITE_ENABLE_MOCK_API`      | Enables the MSW worker when Vite runs in development mode |
| `VITE_SUPER_ADMIN_EMAIL`    | Email accepted by the mock login handler                  |
| `VITE_SUPER_ADMIN_PASSWORD` | Password accepted by the mock login handler               |
| `VITE_API_BASE_URL`         | API base URL, defaults to `/api`                          |

Vite exposes `VITE_*` values to the browser. Use disposable demo credentials here. The demo session stores the user profile in localStorage and keeps the password in the sign-in request only. Client-side route checks provide navigation behavior. Real access control belongs on the future backend.

## Stack

- React, strict TypeScript, Vite, and React Router DOM
- Tailwind CSS, local shadcn/ui primitives built on Radix UI, and Lucide React icons
- Zustand for authentication and browser preferences
- TanStack React Query for API state and TanStack Table for recent orders
- React Hook Form and Zod for validation
- Recharts for analytics, Sonner for notifications, and MSW for development API responses
- ESLint and Prettier

## Project structure

```text
client/
├── public/                  # MSW worker for local development
├── src/
│   ├── app/
│   │   ├── providers/       # Query, error, theme, and toast providers
│   │   └── router/          # Nested routes and lazy pages
│   ├── assets/images/       # Local mock product photography
│   ├── components/
│   │   ├── ui/              # Shared shadcn/ui and Radix primitives
│   │   ├── common/          # Page header, KPI card, status badge, Coming Soon
│   │   ├── forms/           # Shared search field and select
│   │   ├── tables/          # TanStack data table
│   │   ├── charts/          # Chart panel wrapper
│   │   └── feedback/        # Dialogs, drawer, states, error boundary
│   ├── config/              # Environment and admin navigation
│   ├── layouts/
│   │   ├── admin/           # Sidebar, header, mobile drawer, breadcrumbs
│   │   └── auth/            # Public sign-in layout
│   ├── lib/                 # Shared class utility
│   ├── mocks/
│   │   ├── data/            # Seeded orders, catalogue, notifications, aggregates
│   │   └── handlers/        # MSW auth, dashboard, and notification handlers
│   ├── modules/admin/
│   │   ├── auth/            # Sign-in page, hooks, service, schema, types
│   │   └── dashboard/       # Panels, queries, contracts, reporting, date logic
│   ├── routes/              # Route guards and error pages
│   ├── services/api/        # Fetch client and API error handling
│   ├── stores/              # Zustand auth and persisted UI state
│   ├── styles/              # Theme tokens and responsive styles
│   ├── utils/               # Currency, number, and date formatting
│   └── main.tsx
├── .env.example
├── components.json
├── eslint.config.js
├── package.json
├── package-lock.json
├── tsconfig.json
└── vite.config.ts
```

Imports beginning with `@/` resolve to `src/`.

## Routes

| Path               | Behavior                                                                                     |
| ------------------ | -------------------------------------------------------------------------------------------- |
| `/`                | Redirects to sign-in or the dashboard                                                        |
| `/admin/login`     | Public sign-in. Signed-in users are redirected to the requested admin page or the dashboard. |
| `/admin/dashboard` | Super Admin dashboard                                                                        |
| `/admin/profile`   | Protected personal profile and photo settings                                                |
| `/admin/<module>`  | Protected Coming Soon page for each configured navigation item                               |
| `/403`             | Access denied                                                                                |
| `/404`             | Page missing. Unknown paths redirect here.                                                   |

The protected route accepts a list of permitted roles as an extension point for later RBAC. Each registered navigation page supplies its own title and breadcrumbs. Global search indexes implemented admin pages.

## Dashboard and mock API

Dashboard panels use feature hooks, which call TanStack Query with typed requests. Feature services call the shared fetch client. MSW handles those HTTP requests in the browser and simulates latency with independently cached panel responses.

- `POST /api/admin/auth/login` and `POST /api/admin/auth/logout` drive the local session.
- `GET /api/admin/notifications` supplies header notifications. Read state persists per browser.
- `GET /api/admin/dashboard/{section}` accepts inclusive `from` and `to` dates in `YYYY-MM-DD` format.

Dashboard sections are `summary`, `revenue`, `order-status`, `category-sales`, `customer-growth`, `payment-methods`, `recent-orders`, `top-products`, `top-sellers`, `inventory-alerts`, `recent-activities`, and `pending-actions`. Query keys include the date range, and refresh refetches the active range.

Mock orders are generated deterministically from reporting days. GMV means gross order value excluding cancelled orders. Platform revenue is the estimated platform commission after refunded merchandise is removed. Total customers counts distinct shoppers who placed orders in the period. Active sellers and total products represent those appearing on orders in the period. Refunds are returned order value, while pending refund requests represent the review queue. Stock alerts use the period end. KPI comparisons use the immediately preceding interval with the same number of days.

The CSV export includes the date range and data returned by the dashboard sections, including up to 50 recent orders. Recent orders search, sorting, and filters apply to the table view. Custom reports accept any ordered date range ending today or earlier. The mock dataset starts on January 1 two years before the current year. Ranges outside that history show an empty state.

During development, use `/admin/dashboard?mock=empty` to exercise empty states or `/admin/dashboard?mock=error` for a simulated 503 and retry. Remove the query parameter to return to the normal fixture.

## Add a module

1. Create a feature under `src/modules/admin/<module>` with the pages, components, types, hooks, and services it needs.
2. Register a lazy page in `src/app/router/index.tsx`. Update the corresponding entry in `src/config/admin-navigation.ts` to mark it implemented so the router replaces its Coming Soon route and global search can find it.
3. Use the shared layout and primitives. Start feature-specific request logic in the module service and define query keys in the module hook.
4. Add development fixtures and handlers in `src/mocks/`. Add the handler to `src/mocks/browser.ts`.

Seller, delivery, and customer interfaces can use separate route trees, layouts, and module namespaces alongside the existing admin modules.

## Connect a backend later

1. Implement the endpoints or adapt each feature service to the backend contract. Keep the component-facing types stable and validate/map server responses at the service boundary as needed.
2. Replace the demo session persistence with an authenticated session provider and session loading state. Wire sign-in and logout to the new endpoints, and hydrate the user from a session endpoint. Apply backend authorization to every protected request.
3. Set `VITE_ENABLE_MOCK_API=false` and point `VITE_API_BASE_URL` at the service. For same-origin deployment, route `/api` to the backend and configure the host to serve `index.html` for frontend route URLs. For a separate origin, configure request credentials and CORS for the chosen session strategy.
4. Move notification read state to the backend if it needs to synchronize across devices.

The production build excludes the MSW worker and handler code. `npm run preview` verifies the built shell and requires a configured backend to sign in and load live data.

## Verification commands

```bash
npm run typecheck
npm run lint
npm run format:check
npm run build
```

## Category Management

Open Categories in the Catalog sidebar. The protected routes are the category listing, `/admin/categories/create`, `/admin/categories/:id`, and `/admin/categories/:id/edit`.

The development API uses `/api/admin/categories` for list and create, `/summary` and `/tree` for overview data, and `/:id` for details, edit and delete. Update status at `/:id/status` and send bulk changes to `/bulk-actions`.

Set `VITE_CATEGORY_MAX_DEPTH` in the local environment to configure the hierarchy limit. It defaults to four levels, counting roots as level one. Product counts use direct assignments from the existing catalog fixtures. An inactive ancestor hides a branch from effective storefront visibility. Deletion fails for categories with assigned products or direct children, and bulk deletion is atomic. Category records and uploaded images persist in the current browser through MSW.

## Brand Management

Open **Brands** under Catalog. The protected routes are `/admin/brands`, `/admin/brands/create`, `/admin/brands/:id`, and `/admin/brands/:id/edit`.

The development API uses `/api/admin/brands` for list and create, `/summary` for directory statistics, and `/:id` for details, edit, and delete. Change visibility at `/:id/status`, featured placement at `/:id/featured`, and multiple records at `/bulk-actions`.

Brand records and uploaded media are stored together in IndexedDB in the current browser. The preferred table or grid view is saved with the other admin preferences. A brand stores category IDs from Category Management. Deleted category references disappear from the brand's available associations. Product and seller counts come from linked catalog fixtures, and deactivation preserves those links. Only active, featured brands are eligible for featured storefront placement.

## Attributes and variants

Open **Attributes & Variants** under Catalog. The module includes attribute definitions and values, groups, category mappings, a dynamic product form preview, and simulated variant configuration. All module routes are protected by the existing Super Admin guard.

Category mappings resolve against the current shared category path from root to leaf. Each attribute appears once. Individual child flags override inherited flags, explicit exclusions remove inherited attributes, and descendants can narrow allowed active values. An explicit assignment in a deeper descendant can restore an excluded field. Group and field order apply to the product form preview.

The mock data persists in this browser. Catalog fixtures have no product attribute links, so usage counts are zero. The shared product reference contract supports dependency checks when links are added. Variant combination limits are configurable from 1 to 500. Generated SKUs, barcodes, prices, stock, images, and exclusions are temporary preview values.

For future Product Management, import the service and query options for effective category attributes, the dynamic field component, the field validator, and the Cartesian combination utility from the attribute module. Keep product values keyed by stable attribute and value IDs.

## Scope and roadmap

The current frontend includes the project foundation, Super Admin mock authentication, admin layout and dashboard, Category Management, Brand Management, Attributes & Variants, and Product Management. Inventory, Warehouse, Seller, Delivery, Order, Customer Website, backend, and production authentication work remain future phases.

The mock data and product imagery are synthetic. Notification reads and UI preferences are local to a single browser. Actions and order details are read-only previews. The recent orders table works on its 50-record response, and custom date ranges use the browser’s local calendar.

The local product atlas in `src/assets/images/product-thumbnails.png` was created with the built-in ImageGen tool.

## Product Management

Open **Products** under Catalog. Protected routes:

- `/admin/products` — listing with status tabs, filters, table or grid view, pagination, bulk actions, and filtered or selected CSV export.
- `/admin/products/create` and `/admin/products/:id/edit` — product editor.
- `/admin/products/:id` — product details and activity history.
- `/admin/products/:id/preview` — administrative customer-facing preview.
- `/admin/products/approvals` — seller submission review queue.
- `/admin/products/import` — CSV template, validation preview, confirmation, and export entry point.

The module folder is `src/modules/admin/products/` and separates listing, form, preview and page concerns, with `constants`, `hooks`, `pages`, `schemas`, `services`, `types`, and `utils`. Product definitions reference shared category IDs, brand IDs, attribute IDs, and attribute value IDs. Simple and variable products share purchasable SKU records. Prices are stored as integer paise. Stock is stored separately by SKU and product totals are derived from those records. Seeded seller identities are stable demo records; no Seller Management module is included.

MSW exposes `/api/admin/products`, `/summary`, `/approvals`, `/export`, `/import`, `/import/validate`, `/bulk-actions`, and `/:id` detail, history, duplicate, submit, approval, publication, featured, and action routes. List filtering, sorting, pagination and import validation happen in the mock service layer. Mutations invalidate product, category, brand and dashboard queries. Mock product, SKU, stock and approval-history records persist in localStorage. Resized product image blobs persist in IndexedDB, and product records hold stable media references instead of object URLs or image bytes. This remains browser-local and subject to browser storage quota.

CSV import uses the template columns `name, slug, code, categoryId, brandId, sellerId, type, shortDescription, description, sku, barcode, mrpINR, sellingINR, openingStock, variantAttributes`. Use one row per SKU; group variable rows by product code and encode `variantAttributes` as an attribute ID to value ID JSON object. Unknown columns are rejected. The first import action validates the complete preview without persisting products; only a clean preview enables the second confirmation action. Export covers all pages of the current filter result, or the selected products on the current page, and protects spreadsheet formula cells.

Seller approval and publication are separate. Rejection requires a reason and all review or publication changes are recorded in product history. Publishing an unapproved seller product is blocked. Existing SKU IDs and stock survive edits; removing a SKU with stock is blocked. Product deletion is blocked for published products and products with nonzero stock. There are no order, review, or inventory transaction records in this phase, so future modules must extend those dependency checks.

### Product API paths

```text
GET    /api/admin/products
GET    /api/admin/products/summary
GET    /api/admin/products/approvals
GET    /api/admin/products/export
GET    /api/admin/products/:id
GET    /api/admin/products/:id/history
POST   /api/admin/products
PATCH  /api/admin/products/:id
DELETE /api/admin/products/:id
POST   /api/admin/products/:id/duplicate
POST   /api/admin/products/:id/submit
PATCH  /api/admin/products/:id/approval
PATCH  /api/admin/products/:id/publication
PATCH  /api/admin/products/:id/featured
POST   /api/admin/products/:id/actions
POST   /api/admin/products/bulk-actions
POST   /api/admin/products/import/validate
POST   /api/admin/products/import
```

### Inventory integration path

Inventory can consume the stable SKU IDs and the shared SKU-keyed stock records. Product edits do not directly change stock for existing SKUs. The future Inventory module should add stock movements, warehouse/location identifiers, reservations, and transaction-aware delete prevention while preserving product and SKU references.

## Payment Management

Payments live in `src/modules/admin/payments` and are opened from Sales › Payments. Everything is simulated. No gateway SDK, card number, UPI PIN, OTP or API secret is used or stored.

- `shared/domain.ts` holds the models, status transitions, calculations and command schema. All balances are derived from posted transactions in integer paise.
- `shared/provider.ts` defines `PaymentProvider` and its mock adapter. A backend adapter can replace it later.
- `src/mocks/data/payment-ledger.ts` is the only code that posts transactions. `payment-actions.ts` validates commands and saves payments, orders and wallets together, or restores all of them on failure.
- `commerce-admin-payments-v1` in local storage holds live payment records. Orders created before this module are migrated on first read and keep their payment references. Payments for generated historical orders are derived on demand and are read-only, except that their COD cash can be remitted.
- Allow COD is owned by Order Settings and Wallet by Customer Settings. Payment Settings edits those same values.
- Eight `PAY-DEMO-*` orders are added once to existing data. They cover pending, authorized, failed, retried, partial, split wallet and COD payments.

Run the checks with `node src/mocks/payment-check.mjs`, `node src/mocks/order-check.mjs` and `node src/mocks/customer-check.mjs`.

## Shipping Management

Shipping lives in `src/modules/admin/shipping` and is opened from Sales › Shipping. Everything is simulated. No courier SDK, GPS position, real OTP, notification or API secret is used or stored.

- A shipment (`SHP-…`) groups the fulfillment tasks (`FUL-…`) of one seller order in one warehouse. Order Management still allocates, picks and packs. Shipping Management records pickup, dispatch, delivery and return.
- `shared/domain.ts` holds the models, status transitions, zone and rate rules and the command schema. The API, the wizard and the calculators use the same functions.
- `shared/provider.ts` defines `ShippingProvider` and its mock adapter. A backend adapter can replace it later.
- `src/mocks/data/shipping-actions.ts` validates commands and saves shipping, orders, payments, stock and warehouse records together, or restores all of them on failure.
- `commerce-admin-shipping-v1` in local storage holds the live records. Example shipments and three example customers are added once to existing data. Dispatched orders from before this module are linked on first read. Generated historical orders appear as read-only imported shipments.
- Cash collected at delivery is posted once by Payment Management. A completed return to origin of a prepaid order creates a pending refund requirement, never a refund.
- Delivery agents are mock records until Delivery Agent Management exists.

Run the checks with `node src/mocks/shipping-check.mjs`.

## Returns & Refunds

Returns & Refunds lives in `src/modules/admin/returns-refunds` and is opened from Sales › Returns & Refunds. Everything is simulated. No refund reaches a bank, card, UPI account or courier.

- A return (`RET-…`) covers delivered units of one seller in one order. Its approval, reverse pickup, inspection, replacement and refund each keep their own status.
- `shared/domain.ts` holds the models, status transitions, amount calculation and the command schema. `src/mocks/data/returns-actions.ts` validates commands and saves returns, orders, payments, stock, warehouse and customer records together, or restores all of them on failure.
- Refund requirements and refund transactions stay in the Payment Management store. Wallet refunds and reward points use the customer ledger. There is no second repository for money or stock.
- A returned unit enters the warehouse through Warehouse Inbound and becomes available only after an inspection and a restock decision. Packages that were never delivered stay in RTO Management.
- `commerce-admin-returns-v1` in local storage holds the live records. Example returns with their own demo orders are added once to existing data. Generated historical returns are read-only.

Run the checks with `node src/mocks/returns-check.mjs`.

## Reviews & Ratings

Reviews & Ratings lives in `src/modules/admin/reviews` and is opened from Marketing › Reviews & Ratings. Everything is simulated. The Customer Website does not exist yet, so a development-only form (Product Reviews › Mock review submission) stands in for it.

- Product reviews (`REV-…`), seller ratings (`SRT-…`) and delivery feedback (`DLF-…`) are separate records. A poor delivery never lowers a product rating, and a seller rating is not the average of product ratings.
- Moderation status and visibility are separate. Only an approved and published record counts in public figures. `shared/domain.ts` holds the transition tables, the single rating calculation (`summarize`) and the command schema.
- Verified purchase is derived from the order, item and shipment records. Nobody sets it by hand, and a later return does not remove it.
- `src/mocks/data/reviews-actions.ts` validates every command and saves reviews, decisions, media, replies, reports, votes and history in one transaction. Review actions never create payments, stock changes or refunds.
- An edit to an approved review waits for moderation while the earlier version stays public. Original text, ratings and every decision are kept.
- `commerce-admin-reviews-v1` in local storage holds the live records. The demonstration reviews are added once to existing data, with their own customers and delivered orders. They are marked as demonstration data. A report never hides a review by itself.
- Product pages, seller pages, customer profiles, order pages, shipment pages and the dashboard read the same records.
- Optional review rewards use the customer loyalty ledger, once per review, and do not depend on the rating. They are off by default.

Run the checks with `node src/mocks/reviews-check.mjs`.

## Notification Management

Notification Management lives in `src/modules/admin/notifications` and is opened from Marketing › Notifications. Every send is simulated. No email, SMS, push or WhatsApp provider is contacted, and no credential is stored.

- A notification has three separate states: its own status (Draft … Archived), one delivery status per recipient and channel, and engagement (read, opened, clicked). `constants/index.ts` holds the transition tables, the event and variable lists and the rules of each channel.
- `src/mocks/data/notif-engine.ts` resolves audiences (a person who is in several selections counts once), checks preferences, simulates delivery, retries failures within the limit and runs the due schedules. One command saves once, after every rule passed.
- Automated rules read business events from the records that the other modules already keep (`notif-events.ts`). Nothing was added to those modules, and sending a notification never changes an order, payment, stock level, refund or ticket. The event simulator covers events that no module produces yet.
- Promotional messages never bypass an opt-out. Security and system messages ignore it. A send never changes a stored preference.
- A sent notification keeps its content and the template version it used. A template edit saves a new version and changes no history.
- Scheduled notifications run while the application is open (once a minute) or when someone chooses Process due schedules. Each run has a key, so a refresh or a second process never sends it twice.
- The header bell shows the signed-in administrator's own in-app notifications. `commerce-admin-notifications-v2` is packed with a small lossless coder (`utils/pack.ts`), because the browser keeps only about 5 MB for all modules together.
- One mock dispatch handles at most the mock batch size of people (250 by default). The rest of a large audience is counted but not simulated.

Run the checks with `node src/mocks/notifications-check.mjs`.

## Coupons & Discounts (Promotions)

Admin module under Marketing, routes `/admin/promotions/*` (`src/modules/admin/promotions`). All data is simulated in the browser (MSW and localStorage key `commerce-admin-promotions-v1`). No backend, payment, marketing, ad or settlement service exists.

- **One record, many views.** Coupons, automatic discounts, flash sales, BOGO, seller promotions, customer group offers and free shipping offers are filtered views of one promotion list (`views` in `shared/domain.ts`). Campaigns group promotions under one schedule and a shared budget.
- **One engine.** `shared/engine/evaluate.ts` is the only discount calculation. Checkout, the simulator, the editor preview and the reservation endpoint all call it. It is pure and reads no storage.
- **Usage is derived.** Usage counts, budgets and flash quotas are computed from redemption records. Nothing keeps a counter that could drift.
- **Orders.** Order Management creates a `Reserved` redemption with the order, `Redeemed` on confirmation, `Released` or `Cancelled` on cancellation, and adjusts on returns. Order prices and discount allocations are stored on the order and never change when a promotion changes.
- **Funding.** Each applied offer is split into platform and seller shares per order line. Seller-funded discounts lower the commission base when the policy is "After seller-funded discounts". Returns post a "Promotion Funding Reversal" seller adjustment.
- **Time.** Status follows the clock whenever it is read. Reservation expiry is a manual "simulated expiry check". No scheduler runs.
- **Checks.** `node src/mocks/promotion-check.mjs` covers seeds, engine rules, validation, limits, reservations, order integration, cancellation, endpoints, reports and CSV escaping. Run it with the other `src/mocks/*-check.mjs` files.
- **Seeds.** Examples are created once, through the same commands as the UI, with real mock orders (`src/mocks/data/promotion-demo.ts`). They add three demo customers tagged "Promotions demo".

## Roles & Permissions (access control)

Code: `src/shared/access-control` (registry, role templates, evaluator, page and API rules), `src/modules/admin/roles-permissions`, `src/modules/admin/admin-users`, `src/mocks/handlers/guard.ts`.

- **Evaluation:** default deny. Permissions come from all active role assignments, limited by their resource scopes; deny policies override. An unsupported scope grants nothing. Super Admin bypasses policies so the system stays recoverable.
- **Adding a page or endpoint:** add its rule in `shared/access-control/policies/rules.ts`. Anything without a rule is Super Admin only.
- **Scope filtering** is applied to warehouses, warehouse transfers, sellers and support tickets only.

### Security limitations

Client-side permission checks and the mock API are **not** a security boundary. Anyone using the browser can edit the code, `localStorage` or the requests. Vite `VITE_*` variables, including the mock credentials, are visible to every client. A real backend must authenticate users, derive the identity from a server session and enforce every permission and scope on each request. Do not put real passwords or secrets in this project.

### Testing restricted roles (development only)

With `npm run dev`, the sign-in page has a "sign in as a demo admin" list of synthetic accounts. No passwords exist for them. The picker and its mock endpoints are excluded from production builds.

Checks: `node src/mocks/access-check.mjs`.

## Banners & CMS

Admin module under Marketing, routes `/admin/cms/*` (`src/modules/admin/cms`). Everything is simulated in the browser: MSW plus localStorage (`commerce-admin-cms-v1`), and the existing browser media store for uploads. No backend, CDN, hosting, background publisher or production SEO exists.

- **One content model.** Banners, sliders, collections, promotional sections, menus, pages, articles, the homepage and the footer are *entries* with a draft, immutable versions and a published version (`shared/types/domain.ts`). Saving writes a new draft version. Publishing points the entry at one version. Failed checks leave the live version alone.
- **References, not copies.** A section stores ids of products, categories, brands, sellers, campaigns and promotions. Prices, stock, ratings and offers are resolved when the content is rendered (`src/mocks/data/cms-resolve.ts`), through the catalogue, Inventory, Reviews and the promotion engine.
- **One renderer.** `shared/renderers` has no Admin imports. Previews in Admin and the future Customer Website use the same section registry (`registry.tsx`).
- **Storefront contracts.** `GET /api/storefront/{homepage,navigation,footer,pages,articles,collections,seo}` return published content only. `cms-check.mjs` proves drafts do not leak.
- **Scheduling.** Schedules are applied by an explicit simulation (Publishing page). Nothing runs in the background.
- **Safety.** Rich text is refused when it holds scripts, embeds or event handlers, and sanitised otherwise. Destinations accept only known records, relative paths and https addresses.
- **Checks.** `node src/mocks/cms-check.mjs`.

## Reports & Analytics (Phase 19)

Business → Reports & Analytics has 19 pages under `/admin/reports/*`: an overview, 14 standard reports, Custom Reports (7-step builder), Saved Reports, Scheduled Reports and Export History.

- Code: `src/modules/admin/reports-analytics/` (metric registry in `constants/registry.ts`, report definitions in `constants/reports.ts`, calculation engine in `utils/engine.ts`). Mock side: `src/mocks/data/analytics-*.ts` and `src/mocks/handlers/analytics.ts`.
- Reports read the records of the other modules and change none of them. Totals match the Dashboard (GMV, platform revenue, refunds, orders).
- A metric that the data cannot support (profit, ROI, conversion, lifetime value, sales channel) shows as unavailable, never as zero.
- Exports: CSV, Excel (.xlsx), PDF and chart image (PNG) are written in the browser with no extra library. Files are kept in browser storage for 7 days.
- Schedules are a mock: they run only while the app is open, through Run now or Run due schedules. No email is sent.
- Check: `node src/mocks/analytics-check.mjs`.
