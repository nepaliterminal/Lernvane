import { Component, Suspense, type ReactNode } from "react";

type Props = { children: ReactNode; fallback?: ReactNode };

export default class LazyStudyTool extends Component<
  Props,
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (this.state.failed) {
      return (
        <div className="notice" role="alert">
          <p>Couldn’t load this study tool.</p>
          <button onClick={() => window.location.reload()}>Reload page</button>
        </div>
      );
    }
    const {
      children,
      fallback = (
        <p className="muted" role="status">
          Loading study tool…
        </p>
      ),
    } = this.props;
    return <Suspense fallback={fallback}>{children}</Suspense>;
  }
}
