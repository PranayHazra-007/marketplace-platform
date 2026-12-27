import { Link, Outlet, useOutletContext } from 'react-router-dom';
import { Logo } from '../components/common';
import { ProductImage } from '../components/cards';
import type { Config } from '../types';
import { CustomerProtectedRoute } from '../auth/guards';
import '../auth/auth.css';
export function CustomerAuthLayout() {
  const { config } = useOutletContext<{ config: Config }>();
  return (
    <section className="ca-shell" aria-label="Customer access">
      <div className="ca-visual">
        <Logo config={config} />
        <ProductImage image="" alt="Canvas shopping tote" art={7} />
        <Link to="/">← Back to shopping</Link>
      </div>
      <div className="ca-form">
        <Outlet />
        <small>Demo only. Use synthetic details and a unique test password.</small>
        <nav aria-label="Customer help">
          <Link to="/">Shop</Link>
          <Link to="/help">Help</Link>
          <Link to="/terms-and-conditions">Terms</Link>
          <Link to="/privacy-policy">Privacy</Link>
        </nav>
      </div>
    </section>
  );
}
export function CustomerAccountLayout() {
  return (
    <section aria-label="My account">
      <CustomerProtectedRoute />
    </section>
  );
}
export function CheckoutLayout() {
  const context = useOutletContext();
  return (
    <section aria-label="Checkout">
      <Outlet context={context} />
    </section>
  );
}
