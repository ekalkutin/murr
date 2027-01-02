import React from 'react';

type Props = {
  fallback: React.ReactNode;
  children: React.ReactNode;
};

type State = {
  hasFailed: boolean;
};

/** Keeps the rest of the page when a part of it cannot be rendered. */
export class RenderBoundary extends React.Component<Props, State> {
  override state: State = { hasFailed: false };

  static getDerivedStateFromError(): State {
    return { hasFailed: true };
  }

  override render(): React.ReactNode {
    const { fallback, children } = this.props;
    return this.state.hasFailed ? fallback : children;
  }
}
