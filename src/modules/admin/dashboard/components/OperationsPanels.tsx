import {
  ArrowRight,
  Images,
  Bell,
  Users,
  BadgeIndianRupee,
  BadgePercent,
  ClipboardList,
  Headset,
  Package,
  RotateCcw,
  ShoppingBag,
  Star,
  Store,
  TriangleAlert,
  Truck,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { ProductImage } from '@/modules/admin/products/components/ProductImage';
import '@/modules/admin/products/products.css';
import { ChartCard } from '@/components/charts/ChartCard';
import { StatusBadge } from '@/components/common/StatusBadge';
import { EmptyState } from '@/components/feedback/States';
import { DialogPanel } from '@/components/ui/dialog';
import { formatCurrency, formatDate, formatNumber } from '@/utils/format';
import type { DashboardRequest, PendingAction } from '../types';
import { DashboardState } from './DashboardState';

const activityIcons = {
  customer: Users,
  order: ShoppingBag,
  seller: Store,
  payment: BadgeIndianRupee,
  product: Package,
  refund: RotateCcw,
  stock: TriangleAlert,
  shipping: Truck,
  promotion: BadgePercent,
  review: Star,
  notification: Bell,
  cms: Images,
};
const actionIcons = {
  sellers: Store,
  orders: ClipboardList,
  refunds: RotateCcw,
  'return-approvals': RotateCcw,
  'promotion-approvals': BadgePercent,
  'cms-reviews': Images,
  'review-moderation': Star,
  'notification-failures': TriangleAlert,
  'notifications-due': Bell,
  'reported-reviews': TriangleAlert,
  products: Package,
  support: Headset,
};

export function Rankings({ request }: { request: DashboardRequest }) {
  return (
    <div className="dashboard-halves">
      <ChartCard title="Top selling products" description="Ranked by units sold">
        <DashboardState section="top-products" request={request}>
          {(data) => (
            <div
              className="table-scroll"
              tabIndex={0}
              role="region"
              aria-label="Top products table"
            >
              <table className="data-table compact-table">
                <thead>
                  <tr>
                    <th scope="col">Product</th>
                    <th scope="col">Units</th>
                    <th scope="col">Revenue</th>
                    <th scope="col">Stock</th>
                  </tr>
                </thead>
                <tbody>
                  {data.map((item) => (
                    <tr key={item.name}>
                      <td>
                        <div className="ranked-product">
                          <ProductImage
                            className="product-image"
                            src={item.image}
                            spriteIndex={item.imageIndex}
                            alt={item.name}
                          />
                          <div className="table-vendor">
                            <strong>{item.name}</strong>
                            <small>{item.category}</small>
                          </div>
                        </div>
                      </td>
                      <td>{formatNumber(item.units)}</td>
                      <td>
                        <strong>{formatCurrency(item.revenue)}</strong>
                      </td>
                      <td>
                        <StatusBadge status={item.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </DashboardState>
      </ChartCard>
      <ChartCard title="Top performing sellers" description="Ranked by gross sales">
        <DashboardState section="top-sellers" request={request}>
          {(data) => (
            <div className="table-scroll" tabIndex={0} role="region" aria-label="Top sellers table">
              <table className="data-table compact-table">
                <thead>
                  <tr>
                    <th scope="col">Seller</th>
                    <th scope="col">Orders</th>
                    <th scope="col">Gross sales</th>
                    <th scope="col">Rating</th>
                    <th scope="col">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {data.map((item) => (
                    <tr key={item.store}>
                      <td>
                        <div className="table-vendor">
                          <strong>{item.store}</strong>
                          <small>{item.name}</small>
                        </div>
                      </td>
                      <td>{formatNumber(item.orders)}</td>
                      <td>
                        <strong>{formatCurrency(item.sales)}</strong>
                      </td>
                      <td>
                        <span className="seller-rating">
                          <Star />
                          {item.rating.toFixed(1)}
                        </span>
                      </td>
                      <td>
                        <StatusBadge status={item.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </DashboardState>
      </ChartCard>
    </div>
  );
}

export function OperationalOverview({ request }: { request: DashboardRequest }) {
  const [selected, setSelected] = useState<PendingAction | null>(null);
  const actionTrigger = useRef<HTMLButtonElement>(null);

  return (
    <div className="dashboard-operations">
      <ChartCard title="Inventory alerts" description="Stock levels at the end of the period">
        <DashboardState section="inventory-alerts" request={request}>
          {(data) => (
            <ul className="operation-list">
              {data.map((item) => (
                <li key={item.sku}>
                  <div>
                    <strong>{item.name}</strong>
                    <small>
                      {item.sku} · {item.stock} in stock · Threshold {item.threshold}
                    </small>
                  </div>
                  <StatusBadge status={item.status} />
                </li>
              ))}
            </ul>
          )}
        </DashboardState>
      </ChartCard>
      <ChartCard title="Promotions" description="Usage and discount expense in the period">
        <DashboardState section="promotions" request={request}>
          {(data) => (
            <ul className="operation-list">
              {data.map((item) => (
                <li key={item.name}>
                  <div>
                    <strong>{item.name}</strong>
                    <small>{item.detail}</small>
                  </div>
                  <strong>{item.value}</strong>
                </li>
              ))}
            </ul>
          )}
        </DashboardState>
      </ChartCard>
      <ChartCard title="Banners & CMS" description="Content for the future storefront">
        <DashboardState section="cms" request={request}>
          {(data) => (
            <ul className="operation-list">
              {data.map((item) => (
                <li key={item.name}>
                  <div>
                    <strong>{item.name}</strong>
                    <small>{item.detail}</small>
                  </div>
                  <strong>{item.value}</strong>
                </li>
              ))}
            </ul>
          )}
        </DashboardState>
      </ChartCard>
      <ChartCard title="Recent activity" description="Latest marketplace events">
        <DashboardState section="recent-activities" request={request}>
          {(data) => (
            <ol className="activity-list">
              {data.map((item) => {
                const Icon = activityIcons[item.kind];
                return (
                  <li key={item.id}>
                    <span className={'activity-icon activity-' + item.kind}>
                      <Icon />
                    </span>
                    <div>
                      <strong>{item.title}</strong>
                      <small>{item.description}</small>
                      <time dateTime={item.date}>{formatDate(item.date)}</time>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </DashboardState>
      </ChartCard>
      <ChartCard title="Pending actions" description="Queues that need attention">
        <DashboardState section="pending-actions" request={request}>
          {(data) => (
            <ul className="action-list">
              {data.map((item) => {
                const Icon = actionIcons[item.key as keyof typeof actionIcons] ?? ClipboardList;
                return (
                  <li key={item.key}>
                    <button
                      type="button"
                      onClick={(event) => {
                        actionTrigger.current = event.currentTarget;
                        setSelected(item);
                      }}
                    >
                      <Icon />
                      <span>{item.title}</span>
                      <strong>{formatNumber(item.count)}</strong>
                      <ArrowRight />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </DashboardState>
      </ChartCard>
      <DialogPanel
        open={Boolean(selected)}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
        title={selected?.title ?? 'Pending actions'}
        description={
          selected ? formatNumber(selected.count) + ' items in the selected period' : undefined
        }
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          actionTrigger.current?.focus();
        }}
      >
        {selected &&
          (selected.items.length ? (
            <ul className="operation-list preview-list">
              {selected.items.map((item) => (
                <li key={item.id}>
                  <div>
                    <strong>{item.title}</strong>
                    <small>{item.detail}</small>
                  </div>
                  <span className="muted">{item.id}</span>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              title="No pending items"
              description="There are no items in this queue for the selected dates."
            />
          ))}
      </DialogPanel>
    </div>
  );
}
