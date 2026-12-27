import { Link, useOutletContext, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CircleCheck } from 'lucide-react';
import { useCustomer } from '../stores/customer';
import { AddressText } from '../checkout/AddressForm';
import { Logo } from '../components/common';
import { ProductImage } from '../components/cards';
import { PageSkeleton } from '../components/feedback';
import type { Config } from '../types';
import { currency } from '../utils';
import { confirmation } from './service';
import './payment.css';

export default function OrderConfirmationPage() {
  const { orderId = '' } = useParams(),
    { config } = useOutletContext<{ config: Config }>(),
    { session, initialized } = useCustomer();
  const q = useQuery({
    queryKey: [
      session ? 'customer-private' : 'storefront',
      'order-confirmation',
      session?.id,
      orderId,
    ],
    queryFn: ({ signal }) => confirmation(orderId, session?.token, signal),
    enabled: initialized,
    gcTime: 0,
    retry: false,
  });
  if (q.isPending) return <PageSkeleton />;
  if (!q.data || q.isError)
    return (
      <section className="pm-panel">
        <h1>Order unavailable</h1>
        <p>{q.error?.message}</p>
        <button onClick={() => q.refetch()}>Retry</button>
        <Link to="/products">Continue shopping</Link>
      </section>
    );
  const o = q.data;
  return (
    <article className="pm-page">
      <header className="pm-row">
        <Logo config={config} />
        <Link to="/products">Continue shopping</Link>
      </header>
      <section className="pm-panel pm-confirm">
        <CircleCheck size={38} />
        <h1>Order placed</h1>
        <p>
          {o.id} ?{' '}
          {new Date(o.created).toLocaleDateString(config.locale, {
            dateStyle: 'medium',
            timeZone: config.timeZone,
          })}
        </p>
        <p>
          {o.status} ? {o.method} ?{' '}
          {o.payment === 'Pending' && o.method === 'Cash on Delivery'
            ? 'Payment due on delivery'
            : o.payment}
        </p>
        <strong>{currency(o.amount, config)}</strong>
        <small>Mock payment reference {o.reference}</small>
      </section>
      <div className="pm-grid">
        <div className="pm-stack">
          {o.groups.map((g, index) => (
            <section className="pm-panel" key={index}>
              <h2>{g.store}</h2>
              {g.items.map((i) => (
                <article className="pm-item" key={i.sku}>
                  <ProductImage image={i.image} alt={i.name} />
                  <div>
                    <strong>{i.name}</strong>
                    <p>{[i.variant, 'Qty ' + i.quantity].filter(Boolean).join(' ? ')}</p>
                    {i.delivery && i.delivery[1] > 0 && (
                      <small>Estimated {i.delivery.join('?')} days</small>
                    )}
                  </div>
                  <strong>{currency(i.total, config)}</strong>
                </article>
              ))}
              <p>Seller total {currency(g.subtotal, config)}</p>
            </section>
          ))}
        </div>
        <aside className="pm-panel">
          <h2>Delivery address</h2>
          <AddressText value={o.address} />
        </aside>
      </div>
    </article>
  );
}
