# Storefront homepage

The lazy index route renders HomePage inside the existing StorefrontLayout. The header, category tree, announcement bar, footer and customer session stay in the layout. Catalog retains the existing read-only previews. Open / signed out, then /login and return via the logo. Use a private window to compare both views.

## Development account

The ignored client/.env sets VITE_CUSTOMER_EMAIL to shopper5000@example.test and VITE_CUSTOMER_PASSWORD to a synthetic test value. For a fresh clone, supply a test passphrase in .env and restart Vite. The development handler checks this fallback only for existing customer 5000 with the matching address. Stored reset credentials take precedence. Account eligibility and verification settings still apply. No real secrets belong in Vite variables.

## Data and rendering

GET /api/storefront/home returns a bounded selection per section. GET parameters device and repeated view slugs determine layout and recent history. The optional X-Demo-Session header is resolved through the customer auth mock for purchase-based suggestions. TanStack Query separates customers and device variants, evicts unobserved homepage data and refreshes on remount, focus, scheduled boundaries and shared admin storage events. The mock scans local records. The browser API response excludes private order and seller data.

- src/mocks/data/home-config.ts defines the adapter and fallback order. Replace the fallback with a published CMS snapshot when CMS exists. The checkout has no editor for this configuration. Unpublished, disabled, expired or mismatched sections are excluded. Only implemented internal CTA paths are supported.
- Product spotlight uses available product imagery without a published hero. Controls support arrow keys, swipe, pause and reduced motion. Category tiles reuse the header tree. Empty optional blocks disappear.
- Sales use delivered units less cancellations and returns. Historical sales use the same ID mapping as Admin Orders. Popular this week uses seven calendar days and best sellers uses 30 by default. Matching fallback lists can share a section. New arrivals uses publishedAt in the past 30 days. Recommendations use available category and purchase context or popular items. No synthetic popularity scores are stored.
- Recently viewed slugs are local to each customer or guest, newest first, capped at 20. The existing product preview calls useViewed. A future details page can reuse it.
- POST /api/storefront/newsletter/subscribe expects email and explicit consent. Verified matching customers can update their shared marketing preference. Guest requests use local mock subscription storage. No account is created and no email is sent.
- Campaigns require an automatic price in minor units and a valid time window. Coupon-only offers and ambiguous multi-price ranges are excluded. There are no live campaign, rating or service-policy repositories here. The renderer leaves unavailable information out.
- Homepage metadata uses client-side document tags. Canonical and social image URLs require configured values. A Vite SPA does not provide comprehensive server-rendered SEO.

## Verification

Run node src/mocks/storefront-check.mjs and node src/mocks/auth-check.mjs from client. Synthetic campaign and banner fixtures live only in tests. For visual QA check 320, 375, 425, 768, 1024, 1280, 1440 and wider screens. Test swipe, focus pause, keyboard arrows, reduced motion, navigation, newsletter errors and history clearing.
