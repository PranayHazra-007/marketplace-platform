# Customer product details · Phase 06

Open /products and select a published product. The homepage, category and brand listings, product suggestions, search results and recommendations use /product/:slug. A complete selection can be shared through ?variant=<public SKU id>. While choosing, ?choose=1 and option.<attribute id> preserve partial selections in browser history. Copy link and native share omit incomplete options. Unknown selections require recovery.

## Data flow

- pages/Catalog.tsx composes the lazy route. home/service.ts shares device, session, recent history and campaign refresh behavior across personalized requests. React Query uses the storefront cache prefix and refetches on remount, focus and admin storage events.
- GET /api/storefront/products/:slug/details returns the public model in model.ts. The existing product summary endpoint remains available. Optional repeated view parameters contain recent slugs, capped at 20. Device and the demo session header determine campaign eligibility.
- mocks/data/product-details.ts projects catalogRows, which requires eligible sellers, active brands, visible category paths and published, approved public products. A product without any stocked, valid option is hidden. Individual non-sellable variants on a visible product have a zero limit. Stock is read from dispatchable locations after reservations and unavailable units. Order settings limit quantity and determine whether locations can be combined. No stock is reserved.
- POST /api/storefront/delivery/check accepts slug, skuId, quantity and a six-digit Indian pin. It rechecks dispatch eligibility. No canonical destination zones are configured, so eligible stock returns unknown. Zone estimates, charges and COD are conditional on configured rules. Warehouse origin pins do not establish coverage.
- domain.ts resolves exact combinations, quantity constraints, media order and review aggregates. Purchase.tsx renders choices, paise pricing, quantity, delivery and optional typed callbacks. Future cart and checkout services must revalidate the full selection before acting. WishlistButton saves the exact resolved variant or a general product. Cart uses the validated SKU and quantity. Buy Now starts checkout for the validated SKU and quantity.
- Gallery.tsx uses the shared image resolver, Radix dialog, arrow keys, touch swipes, scrollable zoom and native video controls for direct MP4, WebM and OGV links. Information.tsx renders structured specifications, policies, restricted rich text and read-only reviews. product.css scopes layout and responsive styles.
- metadata.ts emits canonical, Open Graph and JSON-LD metadata in the browser. Crawlers without JavaScript need server rendering or prerendering. Browser-only image references and sprite crops are unsuitable for sharing metadata.

## Integration limits

The current fixture has no published reviews, Q&A, seller destination pages, service zones or redeemable coupon service. Review content must come from a public moderation projection. No sample reviews, guarantees or discounts are generated. Automatic offers reuse eligible timed home campaigns. Related items use category, seller, brand and price affinity. History is local per customer or guest and stores at most 20 slugs with timestamps. Mock projection is not a production authorization boundary.

Run `node src/mocks/product-check.mjs` from client. It uses isolated mock storage, MSW, route rendering and domain assertions. Browser checks should also cover keyboard focus return, native share permissions, responsive media sizing, swipe, video and IndexedDB uploads.
