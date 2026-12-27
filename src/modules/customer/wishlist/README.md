# Customer wishlist · Phase 07

Run the storefront with the existing Vite development mock API. Open /wishlist as a guest or /account/wishlist after signing in. Both use WishlistPage. CustomerProtectedRoute guards the account URL. /wishlist/shared/:shareId opens a read-only public projection.

## Data and actions

- StorefrontLayout mounts one TanStack Query controller. useWishlist.ts exposes its data and a lookup map to the header, bottom bar, cards, product details and personal pages. Counts include all saved entries, even unavailable ones. No Zustand copy is maintained.
- The existing ProductCard heart saves a general product. On product details the heart targets the exact resolved SKU for a variable product, including the default option. Clear selection to save a general entry. These are distinct identities. Each explicit variant counts once. Changing the option creates a fresh snapshot for the same item ID. Existing duplicate targets are rejected.
- service.ts sends a demo session header when signed in. The mock resolves the owner using customer authentication. A missing header selects the guest namespace. An invalid token fails. The admin session has no customer privileges. Query keys separate customers and guests, and private queries are removed on logout.
- src/mocks/data/wishlist.ts validates the browser-local storefront-wishlists-v1 envelope with Zod. The guest and each customer have separate lists. Each has a 100-entry limit. Only IDs, timestamps, effective prices in minor units, currencies, alert preferences and link metadata persist. No catalog copy, credentials or stock allocations are written.
- On sign-in, guest entries merge with the current account. Exact matches keep the account snapshot. All references are resolved against the current catalog. Restricted entries remain removable without revealing private fields. The guest link is revoked and guest data cleared in the same storage write. A failed write leaves both lists unchanged. Retry from the wishlist. Browser Web Locks serialize writes where available.
- Product, category, brand, seller and SKU visibility follow catalogRows. One catalog read resolves all saved items. Dispatchable inventory excludes reserved and unavailable stock. A product with no sellable stock has a generic out-of-stock entry. An unavailable option never substitutes another SKU. Personal cards compare the original effective price with the current matching selection in the same currency. General entries compare minimum prices. Active automatic campaigns use the product page rules. MRP discounts are independent.
- Individual removals have brief same-tab Undo. Bulk removal validates the entire selection before writing. Clearing or removing the last item disables the link. Optimistic cache changes roll back on failure. Focus, storage events, device changes, campaign timing and mutations keep the UI current.

## API

Under /api/customer/wishlist the mock supports GET on the base and /count, POST /items, PATCH and DELETE /items/:id, POST /items/:id/undo, POST /items/bulk-remove, DELETE /items, POST /merge, POST /share, DELETE /share/:id and PATCH /alerts. GET /api/storefront/wishlist/shared/:shareId returns public items only.

Links are private until enabled, update with the list and expire after seven days. They work only with the same browser profile, origin and persisted mock data. Opening the URL in an unrelated browser or device cannot access this data. Local mock checks are no substitute for production authorization. A backend must enforce ownership, expiry, rate limits and atomic updates.

## Future integration and checks

MoveToCart and MoveSelected describe future cart inputs and success IDs. Only remove explicitly moved entries after successful validation of product, variant, quantity, stock and current price. Alerts store opt-in choices only. No evaluator or delivery channel is active. A future notification worker must deduplicate events by customer, selection and price or stock transition.

Run node src/mocks/wishlist-check.mjs from client. The test uses isolated storage, MSW, a QueryClient and server-rendered React markup. Also check real browser focus, clipboard, touch targets, account transitions, tabs, narrow displays and mobile safe areas when a browser is available.
