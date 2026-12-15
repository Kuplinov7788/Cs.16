'use client';

import { Component, type ReactNode } from 'react';

interface CanvasErrorBoundaryProps {
  readonly children: ReactNode;
  readonly onError: (message: string) => void;
}

interface CanvasErrorBoundaryState {
  readonly failed: boolean;
}

/**
 * Catches render errors of the 3D canvas (e.g. WebGL unavailable: R3F rethrows them to the nearest
 * boundary) so the game shows its own error overlay instead of Next's generic error page (BR-012).
 */
export class CanvasErrorBoundary extends Component<CanvasErrorBoundaryProps, CanvasErrorBoundaryState> {
  override state: CanvasErrorBoundaryState = { failed: false };

  static getDerivedStateFromError(): CanvasErrorBoundaryState {
    return { failed: true };
  }

  override componentDidCatch(error: unknown): void {
    this.props.onError(error instanceof Error ? error.message : String(error));
  }

  override render(): ReactNode {
    return this.state.failed ? null : this.props.children;
  }
}
