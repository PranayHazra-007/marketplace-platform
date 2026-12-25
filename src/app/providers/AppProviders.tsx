import * as Tooltip from '@radix-ui/react-tooltip';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEffect, type ReactNode } from 'react';
import { Toaster } from 'sonner';
import { ErrorBoundary } from '@/components/feedback/ErrorBoundary';
import { ApiError } from '@/services/api/client';
import { usePreferences } from '@/stores/preferences';

const queryClient = new QueryClient({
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
