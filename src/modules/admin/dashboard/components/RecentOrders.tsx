import {Link} from 'react-router-dom'
import { Eye, Package, Receipt } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import { ChartCard } from '@/components/charts/ChartCard';
import { StatusBadge } from '@/components/common/StatusBadge';
import { DetailsDrawer } from '@/components/feedback/DetailsDrawer';
import { FilterDropdown } from '@/components/forms/FilterDropdown';
import { DataTable } from '@/components/tables/DataTable';
import { Button } from '@/components/ui/button';
import { formatCurrency, formatDate, formatNumber } from '@/utils/format';
import { orderStatuses, type DashboardRequest, type Order } from '../types';
import { DashboardState } from './DashboardState';

export function RecentOrders({ request }: { request: DashboardRequest }) {
  const [selected, setSelected] = useState<Order | null>(null);
  const activeTrigger = useRef<HTMLButtonElement>(null);

  const columns = useMemo<ColumnDef<Order>[]>(
    () => [
      {
        accessorKey: 'id',
        header: 'Order ID',
        cell: ({ row }) => <span className="order-id">{row.original.id}</span>,
      },
      { accessorKey: 'customer', header: 'Customer' },
      {
        id: 'seller',
        accessorFn: (order) => order.store + ' ' + order.seller,
        header: 'Seller',
        cell: ({ row }) => (
          <div className="table-vendor">
            <span>{row.original.store}</span>
            <small>{row.original.seller}</small>
          </div>
        ),
      },
      {
        accessorKey: 'date',
        header: 'Order date',
        cell: ({ row }) => formatDate(row.original.date),
      },
      {
        accessorKey: 'total',
        header: 'Total amount',
        cell: ({ row }) => <strong>{formatCurrency(row.original.total)}</strong>,
      },
      { accessorKey: 'paymentMethod', header: 'Payment method' },
      {
        accessorKey: 'paymentStatus',
        filterFn: 'equalsString',
        header: 'Payment status',
        cell: ({ row }) => <StatusBadge status={row.original.paymentStatus} />,
      },
      {
        accessorKey: 'status',
        header: 'Order status',
        filterFn: 'equalsString',
        cell: ({ row }) => <StatusBadge status={row.original.status} />,
      },
      {
        id: 'actions',
        header: 'Actions',
        enableSorting: false,
        cell: ({ row }) => (
          <Button
            variant="ghost"
            size="sm"
            className="view-order"
            aria-label={'View order ' + row.original.id}
            onClick={(event) => {
              activeTrigger.current = event.currentTarget;
              setSelected(row.original);
            }}
          >
            <Eye /> View
          </Button>
        ),
      },
    ],
    [],
  );

  return (
    <ChartCard
      title="Recent orders"
      description="The 50 most recent orders in the selected period"
      className="order-panel"
    >
      <DashboardState section="recent-orders" request={request} className="table-loading">
        {(data) => (
          <DataTable
            columns={columns}
            data={data}
            searchLabel="Search recent orders"
            searchPlaceholder="Search orders…"
            filters={(filters, setFilters) => (
              <>
                <FilterDropdown
                  aria-label="Filter by order status"
                  value={String(filters.find((item) => item.id === 'status')?.value ?? '')}
                  onChange={(event) =>
                    setFilters([
                      ...filters.filter((item) => item.id !== 'status'),
                      ...(event.target.value ? [{ id: 'status', value: event.target.value }] : []),
                    ])
                  }
                >
                  <option value="">All order statuses</option>
                  {orderStatuses.map((status) => (
                    <option key={status}>{status}</option>
                  ))}
                </FilterDropdown>
                <FilterDropdown
                  aria-label="Filter by payment status"
                  value={String(filters.find((item) => item.id === 'paymentStatus')?.value ?? '')}
                  onChange={(event) =>
                    setFilters([
                      ...filters.filter((item) => item.id !== 'paymentStatus'),
                      ...(event.target.value
                        ? [{ id: 'paymentStatus', value: event.target.value }]
                        : []),
                    ])
                  }
                >
                  <option value="">All payment statuses</option>
                  {['Paid', 'Awaiting payment', 'Refunded'].map((status) => (
                    <option key={status}>{status}</option>
                  ))}
                </FilterDropdown>
              </>
            )}
          />
        )}
      </DashboardState>
      <DetailsDrawer
        open={Boolean(selected)}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
        title={selected ? 'Order ' + selected.id : 'Order details'}
        description={selected ? 'Placed on ' + formatDate(selected.date) : undefined}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          activeTrigger.current?.focus();
        }}
      >
        {selected && (
          <>
            <Button asChild variant="outline"><Link to={'/admin/orders/list/'+selected.id}>Full order details</Link></Button><div className="order-drawer-summary">
              <div>
                <span>Order total</span>
                <strong>{formatCurrency(selected.total)}</strong>
              </div>
              <StatusBadge status={selected.status} />
            </div>
            <h3>
              <Package /> Order information
            </h3>
            <dl className="drawer-data">
              <div>
                <dt>Customer</dt>
                <dd>{selected.customer}</dd>
              </div>
              <div>
                <dt>Destination</dt>
                <dd>{selected.city}</dd>
              </div>
              <div>
                <dt>Seller</dt>
                <dd>{selected.seller}</dd>
              </div>
              <div>
                <dt>Store</dt>
                <dd>{selected.store}</dd>
              </div>
              <div>
                <dt>Product</dt>
                <dd>{selected.product}</dd>
              </div>
              <div>
                <dt>Quantity</dt>
                <dd>{formatNumber(selected.quantity)}</dd>
              </div>
            </dl>
            <h3>
              <Receipt /> Payment
            </h3>
            <dl className="drawer-data">
              <div>
                <dt>Method</dt>
                <dd>{selected.paymentMethod}</dd>
              </div>
              <div>
                <dt>Status</dt>
                <dd>
                  <StatusBadge status={selected.paymentStatus} />
                </dd>
              </div>
            </dl>
          </>
        )}
      </DetailsDrawer>
    </ChartCard>
  );
}
