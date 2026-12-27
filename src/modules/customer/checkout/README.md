# Customer checkout ? Phase 09

Choose Proceed to checkout from the cart or Buy now from Product Details. The router uses /checkout, /checkout/address, /checkout/shipping and /checkout/review. /checkout/payment opens the simulation for a validated checkout. Entry URLs accept mode=cart or mode=buy-now. Buy Now starts from a selected product and SKU.

## Architecture

- CheckoutPage.tsx restores the session, applies route guards and coordinates React Query with the customer session.
- Steps.tsx renders the address, delivery, review and summary sections. AddressForm.tsx provides reusable React Hook Form and Zod address forms.
- useStartCheckout.ts connects the cart and Product Details entry points. service.ts and model.ts define requests, address snapshots, validation issues and the provisional payment context.
- src/mocks/data/checkout.ts reuses current cart pricing, SKU eligibility, sellers, inventory and the Admin Customer address repository. src/mocks/handlers/checkout.ts exposes the MSW API.

The checkout record stores references and validated contact and address snapshots. A browser-tab session reference supports reload. Customer identity and the tab identifier scope access. The 45-minute duration is configured in model.ts. A login can claim the guest checkout in the same tab after cart merge when the selected quantities still match. The account confirms its own contact and address details. Use synthetic details in the frontend mock.

Cart-mode checkout captures only explicitly selected lines. Changes to these lines require starting again from the cart. Buy Now captures one independent selection. Current prices and availability are recalculated. A changed quote requires acknowledgement. The cart and order ledger are unchanged by checkout preparation.

Shipping shows separate fulfillment groups, supported methods and estimates where destination rules exist. In development, PIN 700091 resolves to the synthetic delivery zone. Other PINs stay blocked when delivery is unconfirmed. No published coupons are configured. A valid PIN alone establishes format. Tax uses the existing mock order settings and SKU pricing. Business GST registration, gift services and real payment methods depend on future configured data and workflows.

## Mock API

Under /api/customer/checkout/session, POST creates a session. GET, PATCH and DELETE on /:id read, claim or acknowledge, and cancel. POST subroutes support validate, address, billing-address, serviceability, shipping-method, coupons/apply, recalculate and prepare-payment. GET subroutes expose shipping-methods and summary. DELETE coupons/:code removes a coupon reference when applicable. The canonical address book uses GET and POST /api/customer/addresses and PATCH and DELETE /api/customer/addresses/:id.

The payment context includes the session revision, seller and fulfillment groups, address snapshots, methods, totals and allocations. It remains provisional and requires revalidation by the next phase.

Run node src/mocks/checkout-check.mjs from client. It uses isolated mock storage and a deterministic shipping zone fixture to check both confirmed and unconfirmed delivery. Live keyboard and device checks require a connected browser.
