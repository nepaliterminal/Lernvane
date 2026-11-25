import type { AISettings } from "./ai";
import type { State } from "./model";

export type MaxToolProps = {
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
  ) => Promise<void>;
  notify: (message: string) => void;
  go: (page: string) => void;
  user: { uid: string; getIdToken: () => Promise<string> };
};
