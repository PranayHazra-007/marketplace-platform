import { AlertCircle, Inbox, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export function LoadingSkeleton({
  className,
  label = 'Loading data',
}: {
  className?: string;
  label?: string;
}) {
  return (
    <div className={cn('skeleton-block', className)} role="status" aria-label={label}>
      <span />
      <span />
      <span />
    </div>
  );
}

export function EmptyState({
  title = 'No data for this period',
  description = 'Choose another date range to see results.',
}: {
  title?: string;
  description?: string;
}) {
  return (
    <div className="feedback-state">
      <Inbox aria-hidden="true" />
      <h3>{title}</h3>
      <p>{description}</p>
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="feedback-state" role="alert">
      <AlertCircle aria-hidden="true" />
      <h3>Unable to load data</h3>
      <p>{message}</p>
      <Button variant="outline" size="sm" onClick={onRetry}>
        <RefreshCw /> Retry
      </Button>
    </div>
  );
}
