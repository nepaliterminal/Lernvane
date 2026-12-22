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
  { failed: boolean; chunkError: boolean }
> {
  static contextType = LazyStudyToolQuizExit;
  declare context: ContextType<typeof LazyStudyToolQuizExit>;
  state = { failed: false, chunkError: false };

  static getDerivedStateFromError(error: unknown) {
    const msg = error instanceof Error ? error.message : String(error ?? "");
    const chunkError =
      /Failed to fetch dynamically imported module|Loading chunk|Importing a module script failed/i.test(
        msg,
      );
    return { failed: true, chunkError };
  }

  componentDidCatch(error: unknown) {
    const msg = error instanceof Error ? error.message : String(error ?? "");
    const isChunk =
      /Failed to fetch dynamically imported module|Loading chunk|Importing a module script failed/i.test(
        msg,
      );
    if (!isChunk) return;
    // Bounded single auto-retry for stale deployment chunks to avoid reload loops.
    try {
      const key = "lernvane:chunk-retry:" + location.pathname;
      if (!sessionStorage.getItem(key)) {
        sessionStorage.setItem(key, String(Date.now()));
        if (this.context) this.context.requestLeave(() => window.location.reload());
        else window.location.reload();
      }
    } catch {
      /* sessionStorage unavailable — leave manual fallback visible */
    }
  }

  render() {
    if (this.state.failed) {
      return (
        <div className="notice" role="alert">
          <p>Couldn’t load this study tool.</p>
          {this.state.chunkError && (
            <small className="muted">
              A newer version may be available — try again or reload without losing saved work.
            </small>
          )}
          <button
            onClick={() => {
              if (this.context)
                this.context.requestLeave(() => window.location.reload());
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
