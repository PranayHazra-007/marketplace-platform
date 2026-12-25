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

Phase 1 covers the frontend foundation, the Super Admin demo, shared admin navigation and controls, and dashboard reporting and previews. Future phases will implement admin business modules individually, then the seller, delivery, and customer interfaces. Backend integration and production authentication follow the frontend work.

The mock data and product imagery are synthetic. Notification reads and UI preferences are local to a single browser. Actions and order details are read-only previews. The recent orders table works on its 50-record response, and custom date ranges use the browser’s local calendar.

The local product atlas in `src/assets/images/product-thumbnails.png` was created with the built-in ImageGen tool.

> Use case: product-mockup. Produce a square 3 by 3 contact sheet / sprite atlas for nine thumbnail photographs in a mock ecommerce admin dashboard. Exact equally sized cells, no spacing, no grid lines, no typography, logo or watermark. Center one product in each cell with comfortable margins, soft studio light, and an individual near-white or subtle tinted background. Read left to right, top to bottom: black wireless over-ear headphones, off-white running sneakers, matte cream modern table lamp, amber glass skincare serum bottle, sage green yoga mat rolled up, kraft pouch of coffee beans, dark watch with black strap, tan canvas everyday tote, teal insulated water bottle. True raster photorealistic catalog photography. Make each object distinct at small size.
> #   m a r k e t p l a c e - p l a t f o r m 
>  
>  
> Use **My profile** in the account menu to update your display name, phone number, bio, status message, and profile photo. JPG, PNG, and WebP uploads up to 5 MB are resized in the browser and saved with the other profile changes. The profile is stored by account in the current browser across sign-outs. Sign-in email, account role, and account access status come from the demo authentication configuration.
> #   m a r k e t p l a c e - p l a t f o r m 
>  
>  #   m a r k e t p l a c e - p l a t f o r m 
>  
>  
