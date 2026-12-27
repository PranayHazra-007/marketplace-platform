import { useQuery } from '@tanstack/react-query';
import { useParams, Link } from 'react-router-dom';
import { ApiError } from '@/services/api/client';
import { PageHeader } from '../components/common';
import { ErrorState, EmptyState } from '../components/feedback';
import { loadShared } from './service';
import { SavedProduct, Skeleton } from './Items';
import './wishlist.css';
export default function SharedPage() {
  const { shareId = '' } = useParams();
  const q = useQuery({
    queryKey: ['storefront', 'wishlist', 'shared', shareId],
    queryFn: ({ signal }) => loadShared(shareId, signal),
    retry: false,
    staleTime: 0,
    gcTime: 0,
    refetchInterval: (q) =>
      q.state.data && !q.state.error
        ? Math.min(2147483647, Math.max(100, q.state.data.refreshAt - Date.now() + 50))
        : false,
  });
  if (q.isError)
    return q.error instanceof ApiError && q.error.status === 404 ? (
      <EmptyState message="This wishlist link is invalid, expired or revoked." />
    ) : (
      <ErrorState retry={() => q.refetch()} />
    );
  if (!q.data) return <Skeleton />;
  return (
    <div className="wl">
      <PageHeader title="Shared wishlist" />
      <p>Read-only · Current public products and prices</p>
      {q.data.items.length ? (
        <div className="sf-grid">
          {q.data.items.map((i) => (
            <SavedProduct shared key={JSON.stringify([i.product?.slug, i.variantId])} entry={i} />
          ))}
        </div>
      ) : (
        <EmptyState message="There are no public products in this list." />
      )}
      <Link className="wl-link" to="/products">
        Continue shopping
      </Link>
    </div>
  );
}
