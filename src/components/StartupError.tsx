import { Component, ReactNode } from 'react';

import { paintStartupFailure } from '@/startupGuard';

/**
 * A render crash used to unmount the tree and leave Disney's page blank.
 * The panel is painted on the document so it is still there if React bails.
 */
export default class StartupErrorBoundary extends Component<{
  children: ReactNode;
}> {
  state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  componentDidCatch(error: unknown): void {
    paintStartupFailure(error);
  }

  render(): ReactNode {
    if (this.state.failed) return null;
    return this.props.children;
  }
}
