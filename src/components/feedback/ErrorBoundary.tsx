import { Component, type ReactNode } from 'react';
import { record } from '@/shared/audit/log';
import { ErrorState } from './States';

export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error) {
    // Name and path only: messages and stacks can carry record data.
    record({ type: 'Page error', category: 'system', module: 'Application', action: 'render', outcome: 'Failed', severity: 'Error', description: `${error.name} on ${window.location.pathname}` });
  }

  render() {
    if (this.state.failed)
      return (
        <main className="standalone-feedback">
          <ErrorState
            message="An unexpected problem interrupted the application."
            onRetry={() => window.location.reload()}
          />
        </main>
      );
    return this.props.children;
  }
}
