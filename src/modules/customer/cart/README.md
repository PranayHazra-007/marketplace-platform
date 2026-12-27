# Customer shopping cart ? Phase 08

Open /cart for the active cart or /cart/saved-for-later for saved items. The same storefront controller drives the desktop and mobile cart. The badge counts active units, including unavailable items. Saved-for-later units stay outside the badge and totals.

## Structure

- CartPage.tsx renders seller groups, availability warnings, quantity and variant editing, selection, saved items, and the order summary.
- EntryActions.tsx supplies the mini cart and quick add dialog. Variable cards link to Product Details for the full option picker. A saved exact variant can be added directly.
- useCart.ts uses a shared React Query cache for each active owner. It serializes local mutations and rolls back optimistic changes on failure.
- service.ts exposes browser API calls. model.ts provides identity, grouping, totals, discount allocation, and the checkout context.
- src/mocks/data/cart.ts owns persistence and validation. src/mocks/handlers/cart.ts exposes it through MSW.

## Cart rules

The mock stores references, quantities, selection, and the unit price observed on addition. The active session resolves customer ownership. Guests and customers use separate namespaces in the same browser-local repository. Logout clears private query data and retains the account's persisted cart. Guest merge preserves distinct seller and SKU lines and combines compatible quantities. If any combined quantity fails validation, the complete guest cart stays intact. Adjust the guest cart and retry. Browser Web Locks serialize writes where supported.

Current products, sellers, SKU options and available dispatch stock come from the public catalog eligibility rules. Quantities respect reservations, unavailable stock and configured purchase limits. Seller groups use stable marketplace ownership references. Stored prices only help explain changes. Automatic campaigns reuse the Product Details rules. The summary uses integer paise and calculates configured tax on exclusive lines only. The total excludes pending physical shipping. There are no configured destination zones or published coupon definitions in this workspace. A syntactically valid PIN or coupon therefore cannot produce a shipping quote or coupon saving.

Checkout preparation returns the current version, customer context, validated selected lines grouped by seller, discount allocations, estimated totals and delivery PIN. Buy Now has a separate endpoint that validates a single selection. Each context is provisional. Cart changes, transfers and checkout preparation do not create orders, reserve stock or redeem promotions.

Wishlist transfers write to the destination first. If the source removal fails, the source entry remains and the destination is reported separately.

## Mock endpoints

All paths below use /api/customer/cart.

| Method | Path |
| --- | --- |
| GET | base, /count, /saved-for-later |
| POST | /items, /items/bulk-remove, /selection, /merge, /validate, /estimate |
| PATCH | /items/:id |
| DELETE | /items, /items/:id |
| POST | /saved-for-later, /saved-for-later/:id/restore |
| DELETE | /saved-for-later/:id |
| POST | /coupons/apply |
| DELETE | /coupons/:code |
| POST | /prepare-checkout, /prepare-buy-now |

## Verification

Run node src/mocks/cart-check.mjs from client. It runs against real mock handlers with isolated browser storage and renders the cart in a memory router. Browser layout, keyboard and touch checks require a live browser.
