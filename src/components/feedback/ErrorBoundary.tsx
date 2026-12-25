import { Component, type ReactNode } from 'react';
import { ErrorState } from './States';

export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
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
