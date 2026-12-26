import * as Tooltip from '@radix-ui/react-tooltip';
import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEffect, type ReactNode } from 'react';
import { Toaster } from 'sonner';
import { ErrorBoundary } from '@/components/feedback/ErrorBoundary';
import { ApiError } from '@/services/api/client';
import { usePreferences } from '@/stores/preferences';

/** A refused call means our copy of the permissions may be stale, so load it again. */
function refreshAccess(error: Error) {
  if (error instanceof ApiError && (error.status === 401 || error.status === 403))
    void queryClient.invalidateQueries({ queryKey: ['access', 'me'] });
}

const queryClient: QueryClient = new QueryClient({
  queryCache: new QueryCache({
    onError: (error, query) => {
      if (query.queryKey[0] !== 'access') refreshAccess(error);
    },
  }),
  mutationCache: new MutationCache({
    onError: refreshAccess,
    // Reports are calculated from the records of the other modules. When one of them changes, a report is out of date.
    onSuccess: (_data, _vars, _ctx, mutation) => {
      if (mutation.options.mutationKey?.[0] === 'analytics') return;
      void queryClient.invalidateQueries({ queryKey: ['analytics', 'report'] });
      void queryClient.invalidateQueries({ queryKey: ['analytics', 'custom'] });
    },
  }),
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      refetchOnWindowFocus: false,
      retry: (count, error) =>
        count < 1 && (!(error instanceof ApiError) || error.status === 0 || error.status >= 500),
      retryDelay: 300,
    },
  },
});

export function AppProviders({ children }: { children: ReactNode }) {
  const theme = usePreferences((state) => state.theme);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <Tooltip.Provider delayDuration={250}>
          {children}
          <Toaster theme={theme} richColors position="bottom-right" />
        </Tooltip.Provider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
