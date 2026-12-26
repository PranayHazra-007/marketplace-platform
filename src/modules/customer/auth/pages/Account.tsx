import { useCustomer } from '../../stores/customer';
import { useLogout } from '../hooks';
export default function Account() {
  const customer = useCustomer((s) => s.session),
    logout = useLogout();
  if (!customer) return null;
  return (
    <section className="ca-account">
      <div className="sf-row">
        <h1>My account</h1>
        <button className="sf-button" disabled={logout.isPending} onClick={() => logout.mutate()}>
          Sign out
        </button>
      </div>
      <div className="ca-pair">
        <article>
          <h2>{customer.name}</h2>
          <dl>
            {Object.entries({
              'Account status': customer.status,
              Email: customer.email,
              'Email verification': customer.emailCheck,
              Mobile: customer.maskedPhone,
              'Mobile verification': customer.phoneCheck,
            }).map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        </article>
        <article>
          <h2>Coming soon</h2>
          <ul>
            {[
              'Profile',
              'Addresses',
              'My orders',
              'Wishlist',
              'Returns',
              'Reviews',
              'Notifications',
              'Support',
              'Settings',
            ].map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </article>
      </div>
    </section>
  );
}
