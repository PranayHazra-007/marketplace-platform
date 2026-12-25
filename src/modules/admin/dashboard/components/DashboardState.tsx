import type { ReactNode } from 'react';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/components/feedback/States';
import { useDashboardSection } from '../hooks/use-dashboard';
import type { DashboardRequest, DashboardSection, DashboardSections } from '../types';

export function DashboardState<T extends DashboardSection>({
  section,
  request,
  children,
  className,
}: {
  section: T;
  request: DashboardRequest;
  children: (data: DashboardSections[T]) => ReactNode;
  className?: string;
}) {
  const query = useDashboardSection(section, request);
  if (query.isPending) return <LoadingSkeleton className={className} />;
  if (query.isError)
    return <ErrorState message={query.error.message} onRetry={() => void query.refetch()} />;
  const data = query.data.data;
  if (data === null || (Array.isArray(data) && data.length === 0)) return <EmptyState />;
  return children(data);
}
