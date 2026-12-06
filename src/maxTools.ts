import type { AISettings } from "./ai";
import type { State } from "./model";

export function createToolExitGuard() {
  let message = "";
  return {
    protect(reason: string) {
      message = reason;
      const warn = (event: BeforeUnloadEvent) => {
        event.preventDefault();
        event.returnValue = true;
      };
      window.addEventListener("beforeunload", warn);
      return () => {
        message = "";
        window.removeEventListener("beforeunload", warn);
      };
    },
    canLeave: () => !message || window.confirm(message),
  };
}

export type MaxToolProps = {
  toolExit: ReturnType<typeof createToolExitGuard>;
  s: State;
  set: (update: (previous: State) => State) => void;
  restoreBackup: (next: State) => void;
  subject: string;
  settings: AISettings;
  runAI: (kind: string, context: string, message: string) => Promise<string>;
  makeSet: (
    context: string,
    subject: string,
    title: string,
    adaptive?: boolean,
  ) => Promise<boolean>;
  notify: (message: string) => void;
  go: (page: string) => void;
  user: { uid: string; getIdToken: () => Promise<string> };
};
