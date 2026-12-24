import React from 'react';
import { Button } from '../ui/controls';

interface Props {
  /** Another value (another section, for example) means a fresh start. */
  resetKey?: string | undefined;
  /** Reads everything again before going on. */
  onContinue?: (() => Promise<void>) | undefined;
  children: React.ReactNode;
}

/** If a screen breaks there is a way out of it, instead of a blank window with a customer waiting. */
export class ErrorBoundary extends React.Component<Props, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  override componentDidUpdate(prev: Props): void {
    if (this.state.failed && prev.resetKey !== this.props.resetKey)
      this.setState({ failed: false });
  }

  private async goOn(): Promise<void> {
    await this.props.onContinue?.();
    this.setState({ failed: false });
  }

  override render(): React.ReactNode {
    if (!this.state.failed) return this.props.children;
    return (
      <div
        role="alert"
        className="flex h-full min-h-80 flex-col items-center justify-center gap-3 p-6 text-center text-ink"
      >
        <h1 className="text-2xl font-extrabold">Esta pantalla se trabó</h1>
        <p className="max-w-md text-ink-muted">
          Las ventas y los productos están guardados. Toca el botón para seguir donde estabas.
        </p>
        <Button variant="primary" size="lg" onClick={() => void this.goOn()}>
          Seguir
        </Button>
      </div>
    );
  }
}
