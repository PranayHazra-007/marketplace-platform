import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { PageHeader } from '@/components/common/PageHeader';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/components/feedback/States';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/ui/button';
import { productsPath } from '../constants';
import { productQueries, useProductAction } from '../hooks/use-products';
import { inr, statusLabel } from '../utils/products';
import '../products.css';
export default function ProductApprovalsPage() {
  const [reasonFor, setReasonFor] = useState('');
  const list = useQuery(productQueries.approvals());
  const summary = useQuery(productQueries.summary());
  const action = useProductAction();
  async function act(id: string, next: 'review' | 'approve' | 'reject') {
    const reason =
      next === 'reject'
        ? reasonFor || window.prompt('Enter the rejection or change request reason:') || ''
        : '';
    if (next === 'reject' && !reason.trim()) return;
    try {
      await action.mutateAsync({ id, action: next, reason });
      setReasonFor('');
    } catch {
      /* toast from mutation */
    }
  }
  const items =
    list.data?.items.filter(
      (item) => item.approval === 'pending-review' || item.approval === 'under-review',
    ) ?? [];
  return (
    <div className="product-page">
      <PageHeader
        title="Product approvals"
        description="Review seller submissions. Approval and publication remain separate states."
      >
        <Button variant="outline" asChild>
          <Link to={productsPath}>All products</Link>
        </Button>
      </PageHeader>
      <section className="product-metrics" aria-label="Approval summary">
        {[
          ['pending', 'Pending review'],
          ['underReview', 'Under review'],
          ['approved', 'Approved'],
          ['rejected', 'Rejected'],
        ].map(([key, label]) => (
          <article className="surface product-stat" key={key}>
            <h2>{label}</h2>
            <strong>{summary.data?.[key as keyof typeof summary.data] ?? '—'}</strong>
          </article>
        ))}
      </section>
      {list.isError ? (
        <ErrorState message={list.error.message} onRetry={() => void list.refetch()} />
      ) : list.isPending ? (
        <LoadingSkeleton label="Loading product approval queue" />
      ) : !items.length ? (
        <section className="surface">
          <EmptyState
            title="Approval queue is clear"
            description="Seller products submitted for review appear here."
          />
        </section>
      ) : (
        <section className="surface product-table-wrap">
          <table className="product-table">
            <thead>
              <tr>
                {[
                  'Product',
                  'Seller',
                  'Category',
                  'Brand',
                  'Price',
                  'Submitted / updated',
                  'Approval',
                  'Review actions',
                ].map((x) => (
                  <th key={x}>{x}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {items.map((product) => (
                <tr key={product.id}>
                  <td>
                    <Link to={productsPath + '/' + product.id}>{product.name}</Link>
                  </td>
                  <td>{product.sellerStore}</td>
                  <td>{product.categoryName}</td>
                  <td>{product.brandName}</td>
                  <td>{inr(product.minSellingMinor)}</td>
                  <td>{new Date(product.updatedAt).toLocaleDateString('en-IN')}</td>
                  <td>
                    <StatusBadge status={statusLabel(product.approval)} />
                  </td>
                  <td>
                    <div className="product-actions">
                      <Button permission="catalog.products.approve"
                        size="sm"
                        variant="outline"
                        onClick={() => void act(product.id, 'review')}
                      >
                        Start review
                      </Button>
                      <Button permission="catalog.products.approve" size="sm" onClick={() => void act(product.id, 'approve')}>
                        Approve
                      </Button>
                      <Button permission="catalog.products.reject"
                        size="sm"
                        variant="destructive"
                        onClick={() => void act(product.id, 'reject')}
                      >
                        Reject / request changes
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <label className="product-form">
            Review reason (required for rejection)
            <textarea
              className="product-approval-reason"
              value={reasonFor}
              onChange={(event) => setReasonFor(event.target.value)}
              placeholder="Explain what the seller should change."
            />
          </label>
        </section>
      )}
    </div>
  );
}
