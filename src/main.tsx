import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from '@/app/App';
import { env } from '@/config/env';
import { ErrorState } from '@/components/feedback/States';
import { usePreferences } from '@/stores/preferences';
import '@/styles/index.css';

document.documentElement.dataset.theme = usePreferences.getState().theme;

const root = createRoot(document.getElementById('root')!);

async function start() {
  if (import.meta.env.DEV && env.mockApi) {
    const { worker } = await import('@/mocks/browser');
    await worker.start({ quiet: true, onUnhandledRequest: 'bypass' });
  }
  root.render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}

void start().catch((error: unknown) => {
  root.render(
    <main className="standalone-feedback">
      <ErrorState
        message={
          window.location.pathname.startsWith('/admin/') && error instanceof Error
            ? error.message
            : 'The service could not start. Please try again.'
        }
        onRetry={() => window.location.reload()}
      />
    </main>,
  );
});
