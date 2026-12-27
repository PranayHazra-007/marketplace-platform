# Mock payment and order confirmation ? Phase 10

Use PIN 700091 on the checkout address page in Vite development. Select Standard delivery for each fulfillment group, review the total and open payment. The sample zone is synthetic. Other unconfigured destinations remain unavailable for payment.

## Routes and modules

- /checkout/payment presents eligible mock methods and synthetic payment instruments.
- /checkout/payment/pending can check, cancel or resolve an in-progress simulation.
- /checkout/payment/failed presents the attempt result and supports an eligible retry or method change.
- /order-success/:orderId displays the canonical order with its captured prices and delivery details. Refresh reads the existing order.

PaymentPage.tsx and OrderConfirmationPage.tsx render the storefront states. model.ts defines the public contracts and service.ts defines requests. src/mocks/data/payment.ts owns the attempt lifecycle and reconciliation. storefront-order.ts projects the checkout into the shared Admin Orders repository. payment-config.ts owns the development payment and delivery fixtures.

## Consistency and access

Only synthetic payment instruments are displayed. The wallet outcome never debits a customer wallet. COD creates an order with collection pending, subject to the checkout shipping and COD rules. Processing, pending, and success are separate states. A pending attempt expires after two minutes or can be resolved in development. Status checks are bounded on the page.

Initiation checks the current checkout revision, currency and amount. Stable request IDs deduplicate submissions. A successful outcome uses the checkout ID as the canonical order token and revalidates before committing. Web Locks serialize storefront commits where available. The existing order transaction rolls back order, warehouse, inventory, cart and payment writes on a synchronous failure. A successful payment with a failed commit remains successful and exposes reconciliation. Browser storage and rollback cannot provide production database guarantees.

Orders retain seller groups, per-line fulfillment and commission snapshots. The order-time reservation uses existing warehouse outbound and inventory logic. Quantity is physically deducted by the normal dispatch workflow. Confirmation settings control whether the order starts pending or confirmed. Cart cleanup removes purchased lines or quantities and retains saved or unselected items. Buy Now leaves the cart intact. Guest confirmation uses the originating browser tab; registered confirmation uses customer ownership.

## APIs

All endpoints use /api/customer.

| Method | Paths                                                                                                                                          |
| ------ | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | /checkout/:id/payment-methods, /payments/session/:id, /payments/attempts/:id, /payments/attempts/:id/status                                    |
| POST   | /payments/session, /payments/session/:id/initiate, /payments/attempts/:id/retry, /payments/attempts/:id/cancel, /payments/attempts/:id/resolve |
| POST   | /checkout/:id/place-order                                                                                                                      |
| GET    | /orders/:id/confirmation                                                                                                                       |

Admin Orders, dashboard, seller reports and customer purchase history use the canonical order records. Order events record placement, payment, seller grouping and reservations. Admin Payments, Notifications, Invoices and Coupons currently have no active repositories. The payment attempt API and order events provide integration points; invoice downloads, notification delivery and coupon redemptions require those modules.

Run node src/mocks/payment-check.mjs in client to check isolated storage, payment states, duplicate handling, inventory reservations, rollback, COD and the rendered receipt.
