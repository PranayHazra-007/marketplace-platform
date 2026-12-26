# Customer catalog

Directory.tsx renders /categories and /brands. Listing.tsx renders /products, /category/:slug and /brand/:slug inside StorefrontLayout. The product link opens the existing read-only preview. Search, cart, wishlist and a full product detail page remain separate phases.

## URL contract

- Repeat category, brand, seller, availability and attr.<attribute-slug> parameters for multiple values. Use public category, brand and store slugs, in-stock for availability and canonical value codes for selectable attributes. The attributes=color:V1,size:V3 shorthand is accepted. For numeric attributes use min.<slug> and max.<slug>.
- minPrice and maxPrice use rupees up to two decimal places. Comparisons use integer paise. Rating and discount are single minimum thresholds.
- collection accepts new-arrivals, best-sellers, trending, featured and deals on /products. Sort values are defined in model.ts. Page sizes are 12, 24, 36 and 48. Invalid pages are clamped. View is grid or list, with a local preference when omitted.
- Example route `/category/fashion?minPrice=500&sort=price-asc&view=list`. Filters and sorting reset the page. Drawer changes remain local until Apply. Desktop price edits require Apply range.
- Category, brand or collection scope survives clearing optional filters. Filtered and sorted pages use noindex,follow and a base canonical URL derived from the runtime origin. Metadata is client-rendered.

## Data

GET /api/storefront/catalog/directory returns the active tree and brands with eligible product counts. GET /api/storefront/catalog/listing accepts the same query plus scopeCategory, scopeBrand and device. It returns public products, context, counts, range and facet options, normalized filters, sort and pagination. Existing product and category preview endpoints are unchanged.

The mock projection in src/mocks/data/listing.ts uses the public eligibility checks in storefront.ts, the shared inventory and dispatch catalog, category-effective definitions and approved stores. A malformed category lineage is excluded without rewriting storage. Only active mapped, filterable specification fields are offered. A SKU must be eligible and satisfy every selected dimension, including price. Selections within a group are alternatives. A product appears once with the surviving price range and option count. A single original price is shown only for a common price and MRP. Price sorts use the lowest surviving selling price, discount sort uses the highest surviving valid percentage. Each facet ignores its own selection when counting distinct products across all pages.

Popularity uses seven days of sales, best sellers thirty. Trending falls back to featured products when no recent sales qualify. New arrivals uses the publication timestamp within thirty days. Featured uses the published product flag. Deals require a live automatic campaign. The current snapshot has no active CMS, coupon, public review or platform policy repository. Unrated products do not qualify for rating thresholds. Only sellable inventory is exposed. No invented ratings, preorder or out-of-stock options are added.

## Checks

Run node src/mocks/catalog-check.mjs and node src/mocks/storefront-check.mjs from client. Both use isolated test storage. For browser QA compare desktop and mobile, open and cancel a filter drawer, apply a selection, reload the URL, use back and forward, and check keyboard focus and safe-area spacing on a mobile device.
