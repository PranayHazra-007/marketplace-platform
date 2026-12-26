# Customer authentication · Phase 02

Run `npm run dev` from client on localhost with the existing development mocks enabled. Use synthetic data only. The administrator and customer can sign in independently in the same browser.

## Try it locally

1. For a two-step demo, enable email and phone verification under Admin → Customers → Customer Settings before registering. Website registration must be enabled. The default settings allow immediate access without verification. Record your original settings so you can restore them.
2. Open /register. Use a fresh example.test address, an unused mobile number with the correct calling code and a disposable passphrase of 10–256 characters. Accept the terms. Marketing is optional. Conditional fields come from Customer Settings.
3. When prompted, choose **Show mock code** in development. Enter or paste all six digits. Email comes first when both checks are required. A pending registration email can be corrected with the registration password. Codes expire in five minutes, permit five guesses and can be resent after 30 seconds. No messages leave the browser.
4. Check the record, group, consent and verification flags in Admin Customer Management. Pending checks gate entry even when the admin status is Active. A restricted or non-active account cannot sign in. To simulate suspension, change the synthetic customer's status in Admin and refocus the store.
5. Visit /account and refresh. Sign out and open /account again. Sign in with email or mobile (include +country code outside India), then try OTP. Existing demo customers have no built-in password. Use OTP or forgot password to access an eligible synthetic record.
6. Test /forgot-password and /reset-password. A completed reset revokes previous tickets and requires a new sign-in. Five incorrect password attempts on a known account temporarily limit password login for five minutes.

## Boundaries and persistence

The forms use React Hook Form and shared Zod contracts. Guest and protected routes wait for customer initialization. Redirects accept listed account destinations only. The account landing page shows public profile fields. Account subsections, help and legal content remain development placeholders.

Zustand holds the live profile. The storefront-ticket-v1 reference lasts one hour in sessionStorage or 30 days in localStorage with Remember me. The current challenge descriptor lives in sessionStorage under storefront-flow-v1. The store checks eligibility on restoration, focus, storage changes and every 30 seconds. Logout clears customer state and private queries. Admin credentials and sessions use separate keys.

MSW routes use /api/customer/auth. GET policy and me return settings and a public session projection. GET demo-code/:id exists only in development. POST routes include register, login, logout, session/refresh, otp/request, otp/verify, email/change, email/request-code, email/verify, phone/request-code, phone/verify, forgot-password and reset-password.

Customer records and activity use the existing admin repository. The separate storefront-mock-auth-v1 storage contains salted PBKDF2 mock credentials, tickets, attempts and synthetic challenges. Browser users can inspect and edit these values. Codes prove no real ownership. Local storage has no multi-tab transaction guarantees. No referral service, real notification delivery or platform password policy is configured.

## Checks and deployment

Run `node src/mocks/auth-check.mjs` from client. It uses isolated storage, server rendering and MSW to exercise routes, identity and verification flows, simulated expiry, restrictions and session isolation. Check responsive sizing, focus, paste and keyboard submission in a browser separately.

Production requires server-managed password hashing and verification, authorization on every protected operation, secure cookie sessions with CSRF protection, revocation, rate limits, real delivery and recovery services, and atomic identity uniqueness checks. Replace mock handlers and browser ticket storage before deployment.
