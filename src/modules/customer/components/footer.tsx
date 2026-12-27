import { Link } from 'react-router-dom';
import { Container, Logo } from './common';
import type { Config, FooterData } from '../types';
export function Footer({ config, data }: { config: Config; data: FooterData }) {
  return (
    <footer className="sf-footer">
      <Container>
        <div className="sf-columns">
          <div>
            <Logo config={config} />
            {data.email && <a href={'mailto:' + data.email}>{data.email}</a>}
            {data.phone && <a href={'tel:' + data.phone}>{data.phone}</a>}
            {data.social
              .filter((x) => /^https:\/\/[\w.-]+\.[a-z]{2,}\//i.test(x.to))
              .map((l) => (
                <a key={l.to} href={l.to}>
                  {l.title}
                </a>
              ))}
          </div>
          <nav aria-label="Footer">
            <h3>Explore</h3>
            <Link to="/">Home</Link>
            <Link to="/categories">Categories</Link>
            <Link to="/products">All products</Link>
          </nav>
          {data.groups
            .filter((g) => g.links.length)
            .map((g) => (
              <div key={g.title}>
                <h3>{g.title}</h3>
                {g.links.map((l) => (
                  <Link key={l.to} to={l.to}>
                    {l.title}
                  </Link>
                ))}
              </div>
            ))}
          {!data.groups.length && (
            <>
              <div>
                <h3>Customer service</h3>
                <small>Coming soon</small>
                <p>Contact & help center</p>
                <p>FAQs</p>
                <p>Shipping & returns</p>
              </div>
              <div>
                <h3>
                  <Link to="/account">My account</Link>
                </h3>
                <small>Orders & tracking coming soon</small>
                <Link to="/wishlist">Wishlist</Link>
              </div>
              <div>
                <h3>Marketplace</h3>
                <small>Coming soon</small>
                <p>About us</p>
                <p>Selling on {config.name}</p>
                <p>Marketplace policies</p>
              </div>
              <div>
                <h3>Legal</h3>
                <small>Coming soon</small>
                <p>Terms & conditions</p>
                <p>Privacy policy</p>
                <p>Return & shipping policies</p>
              </div>
            </>
          )}
        </div>
        <div className="sf-row">
          <small>
            © {new Date().getFullYear()} {config.name}
          </small>
          <small>
            {data.payments.join(' · ')} {config.currency}
          </small>
        </div>
      </Container>
    </footer>
  );
}
