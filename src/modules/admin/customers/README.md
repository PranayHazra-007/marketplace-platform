# Admin customer management

Open User Management → Customers. All pages inherit the protected admin layout. The base path /admin/customers redirects to overview. Child links stay active on record and editor routes.

| Sidebar section | Paths relative to /admin/customers | Module |
| --- | --- | --- |
| Overview | overview | overview/Overview.tsx |
| All Customers | list, list/create, list/:id, list/:id/edit | management/List.tsx, Editor.tsx, Profile.tsx, actions.ts |
| Customer Groups | groups, groups/create, groups/:id, groups/:id/edit | groups/Groups.tsx |
| Customer Segments | segments, segments/create, segments/:id, segments/:id/edit | segments/Segments.tsx |
| Customer Addresses | addresses, addresses/create, addresses/:id | addresses/Addresses.tsx |
| Purchase History | purchase-history, purchase-history/:customerId | purchase-history/Purchases.tsx |
| Wallet & Rewards | wallet-rewards, wallet-rewards/:customerId | wallet-rewards/Wallet.tsx |
| Customer Activity | activity, activity/:customerId | activity/Activity.tsx |
| Reports & Analytics | reports | reports/Reports.tsx |
| Customer Settings | settings | settings/Settings.tsx |

The feature root contains routes.tsx, navigation.ts and customers.css. Shared code lives in shared/domain.ts (Zod schemas, entities, eligibility and comparisons), contracts.ts (queries and responses), service.ts (HTTP and Query hooks), UI.tsx, use-editor.tsx, csv.ts and checkout.ts.

## Integration files

New files under src/mocks include data/purchases.ts (the extracted original dashboard generator), data/customers.ts (persistent overrides and projections), data/customer-query.ts, data/customer-actions.ts, handlers/customers.ts and customer-check.mjs. Existing integration points are app/router/index.tsx, config/admin-navigation.ts, layouts/admin/components/Sidebar.tsx, components/common/StatusBadge.tsx, mocks/browser.ts, mocks/data/dashboard.ts and modules/admin/dashboard/{types/index.ts,components/OperationsPanels.tsx,components/SummaryCards.tsx}.

## Data and metrics

The deterministic fixture starts on January 1 two years before first use. Its starting date is retained across reloads. Numeric dashboard customer IDs become their exact decimal string in customer routes. Existing order names, stores, cities and catalog SKUs remain order snapshots. Current products resolve by SKU and historical stores by name when available. Missing relationships remain unavailable. No stock or warehouse operations occur. The dashboard reads registered totals at the end of the selected period, current active status for those accounts, daily registrations and recent admin changes.

Browser storage key commerce-admin-customers-v1 holds changed profiles, settings, classifications, saved addresses, restrictions, entries, notes and admin events. Generated orders and unchanged legacy profiles stay out of storage. For returning customers without an original registration timestamp, the day before fixture coverage represents pre-existing membership. Phone, email, location and verification enrichments are synthetic. Profile photos use bounded data URLs. Browser storage quotas apply.

Order counts include every status. Spending and average order value include only delivered orders. The average divides that value by delivered order count. Pending covers all nonfinal statuses. Return rate divides returned orders by all orders. A missing history is distinct from a known empty history. Missing operands fail all rules, including inequality. Days since purchase uses registration for known non-buyers. Recent registrations are based on the configured window on the list and selected dates on the overview. Returning buyers purchased before and during the selected period. Repeat purchase rate divides buyers with multiple deliveries by buyers with at least one delivery in the period. Retention divides buyers present in both periods by buyers in the preceding equal period. Missing coverage or a zero denominator yields Unavailable.

Groups are manual ID memberships with historical assignment and removal events. Inactive groups cannot receive new members. Referenced groups should be deactivated. For future benefit conflicts, choose one active group by ascending display order or descending multiplier, then display order and stable ID. Coupon and discount references are descriptive. Dynamic segments match all or any configured rules against current projections. Membership refreshes on writes and date changes. Explicit evaluation records the last requested evaluation timestamp.

Each address belongs to a single customer. Active and eligible defaults are exclusive per shipping or billing role. Changing defaults never modifies order snapshots. Profile closure is terminal. Suspension, blocking and reinstatement record the reason, actor, capabilities and dates. These controls do not cancel obligations or change balances. Administrative notes are excluded from the checkout snapshot.

Wallet amounts are integer paise. Separate rewards use integer points. Posted signed entries determine balances. Each ledger requires unique references and nonnegative resulting balances. Corrections link to one original entry. A frozen wallet cannot be debited. Purchase rewards require a delivered order ID and round down the eligible value per INR 100 times the earning rate and tier multiplier. The highest ordered active tier satisfying spending and points wins. Expiry is a manual adjustment, with earlier expiry dates consumed first. No background jobs or actual payments run.

## Mock API

All paths below are relative to the configured API base plus /admin. The shared service uses typed command bodies for general writes and the scoped resource payloads for individual workflows. Query results include rows, total, summary, filter options, charts and panels. Pages contain 15 records. CSV export fetches the full filtered result and escapes spreadsheet formulas.

| Method | Paths |
| --- | --- |
| GET | customers, customers/summary, customers/analytics, customers/:id |
| POST, PATCH | customers, customers/:id respectively |
| POST | customers/bulk, customers/status, customers/:id/suspend, customers/:id/block, customers/:id/reinstate, customers/:id/close |
| GET, POST | customer-groups, customer-segments |
| GET, PATCH, DELETE | customer-groups/:id, customer-segments/:id, customer-addresses/:id |
| POST | customer-groups/:id/members, customer-segments/preview |
| DELETE | customer-groups/:id/members/:customerId |
| GET | customer-addresses, customers/purchase-history, customers/:id/purchase-history |
| GET, POST | customers/:id/addresses, customers/:id/notes |
| POST | customers/notes (note edits), customers/wallet/status, customers/:id/wallet/adjustments, wallet-transactions/:id/reverse, customers/:id/reward-adjustments |
| GET | customer-wallets, customers/:id/wallet, customers/:id/wallet/transactions, customers/:id/rewards, transactions, rewards |
| GET, POST | loyalty-tiers |
| PATCH | loyalty-tiers/:id |
| GET | customer-activity, customers/:id/activity, customer-reports |
| GET, PATCH | customer-settings |

Future order entry can use the customer search, shared customerSnapshot helper, eligibility checks and independent address roles. Persist selected address and identity snapshots with stable customer, SKU and seller IDs. Replace the fixture generator with order references when available. Future customer-facing APIs must enforce identity and ownership on the backend and exclude internal admin data.

## Verification

From client, run node src/mocks/customer-check.mjs, npm run typecheck, npm run lint and npm run build -- --configLoader runner. The customer checks use isolated memory storage and Vite module loading. They exercise the domain, mock HTTP calls, report exports, route matching and static React rendering. Interactive browser checks are separate.

