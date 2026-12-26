import { Outlet } from 'react-router-dom';
export function CustomerAuthLayout() {
  return (
    <section aria-label="Customer access">
      <Outlet />
    </section>
  );
}
export function CustomerAccountLayout() {
  return (
    <section aria-label="My account">
      <Outlet />
    </section>
  );
}
export function CheckoutLayout() {
  return (
    <section aria-label="Checkout">
      <Outlet />
    </section>
  );
}
