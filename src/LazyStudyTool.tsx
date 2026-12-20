import {
  Component,
  createContext,
  Suspense,
  type ContextType,
  type ReactNode,
} from "react";
import type { createQuizExitGuard } from "./quizExit";

type Props = { children: ReactNode; fallback?: ReactNode };

export const LazyStudyToolQuizExit = createContext<ReturnType<
  typeof createQuizExitGuard
> | null>(null);

export default class LazyStudyTool extends Component<
  Props,
  { failed: boolean }
> {
  static contextType = LazyStudyToolQuizExit;
  declare context: ContextType<typeof LazyStudyToolQuizExit>;
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (this.state.failed) {
      return (
        <div className="notice" role="alert">
          <p>Couldn’t load this study tool.</p>
          <button
            onClick={() => {
              if (this.context) this.context.requestLeave(() => window.location.reload());
              else window.location.reload();
            }}
          >
            Reload page
          </button>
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
