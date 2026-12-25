import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';

interface ErrorBoundaryProps {
  children: ReactNode;
  title: string;
  description: string;
  /** Draw the children again instead of reloading. For a self-contained panel. */
  retryInPlace?: boolean;
  /** Try drawing again when this changes, so moving to another page recovers. */
  resetKey?: string;
}

/**
 * Contains a rendering error to the part of the screen it happened in.
 *
 * Without one, React unmounts the whole app and leaves a blank page. This is a
 * class because React has no hook for catching render errors.
 */
class ErrorBoundary extends Component<ErrorBoundaryProps, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidUpdate(previous: ErrorBoundaryProps) {
    if (this.state.failed && previous.resetKey !== this.props.resetKey) this.setState({ failed: false });
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(error, info.componentStack);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    const { title, description, retryInPlace } = this.props;
    return (
      <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-4">
        <div>
          <p className="font-medium">{title}</p>
          <p className="text-sm text-muted-foreground">{description}</p>
        </div>
        <Button
          variant="outline"
          onClick={() => (retryInPlace ? this.setState({ failed: false }) : window.location.reload())}
        >
          {retryInPlace ? 'Try again' : 'Reload'}
        </Button>
      </div>
    );
  }
}

export default ErrorBoundary;
