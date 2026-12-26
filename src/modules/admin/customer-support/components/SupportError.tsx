import { useRouteError } from 'react-router-dom';
import { ErrorState } from '@/components/feedback/States';

export function SupportError() {
  const error = useRouteError();
  return (
    <ErrorState
      message={error instanceof Error ? error.message : 'This support page failed to load.'}
      onRetry={() => window.location.reload()}
    />
  );
}
