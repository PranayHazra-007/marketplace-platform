import { Link } from 'react-router-dom';
import { LoaderCircle } from 'lucide-react';
export function LoadingSpinner() {
  return (
    <span role="status" className="sf-flex">
      <LoaderCircle className="sf-spin" />
      Loading
    </span>
  );
}
export function ProductSkeleton() {
  return <div className="sf-skeleton" aria-hidden="true" />;
}
export function PageSkeleton() {
  return (
    <div className="sf sf-state">
      <LoadingSpinner />
      <ProductSkeleton />
    </div>
  );
}
export function EmptyState({ message }: { message: string }) {
  return (
    <div className="sf-state">
      <p>{message}</p>
      <Link className="sf-button" to="/categories">
        Browse categories
      </Link>
    </div>
  );
}
export function ErrorState({ retry }: { retry: () => void }) {
  return (
    <section role="alert" className="sf sf-state">
      <h2>Store temporarily unavailable</h2>
      <p>We couldn’t load this page. Please try again.</p>
      <button className="sf-button" onClick={retry}>
        Try again
      </button>
    </section>
  );
}
export function ServiceUnavailable() {
  return <ErrorState retry={() => window.location.reload()} />;
}
export function NotFound() {
  return (
    <section className="sf-state">
      <h1>Page not found</h1>
      <Link className="sf-button" to="/">
        Return home
      </Link>
    </section>
  );
}
