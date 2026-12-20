import { isDemoLink } from "./demo";
import { demoReadOnlyMessage } from "./demoGuard";
import React, {
  lazy,
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { BookOpen, X, Lock } from "lucide-react";
import { State, today, dateIn } from "./model";
import { AISettings } from "./ai";
import { createQuizExitGuard } from "./quizExit";
import LazyStudyTool from "./LazyStudyTool";
import { useCrams } from "./useCrams";
import { type DeskTarget } from "./sunset/StudyDesk";

const Markdown = lazy(() => import("./AnswerMarkdown"));

export const loadLibrary = () => import("./study-library/StudyLibrary");

export const WithStudyUnits = lazy(() =>
  loadLibrary().then(({ WithStudyUnits }) => ({
    default: WithStudyUnits,
  })),
);

export function AnswerMarkdown({ children }: { children: string }) {
  return (
    <LazyStudyTool>
      <Markdown>{children}</Markdown>
    </LazyStudyTool>
  );
}

type Field = {
  name: string;
  label: string;
  type?: string;
  value?: string | number;
  options?: { value: string; label: string }[];
  required?: boolean;
  min?: number | string;
  max?: number | string;
};

export type FormSpec = {
  title: string;
  fields: Field[];
  save: (data: Record<string, string>) => void | Promise<string | void>;
  description?: string;
  submitLabel?: string;
  actions?: { label: string; run: () => void }[];
  cancel?: () => void;
};

export type AIUsage = Record<string, number | null>;

type StudyDestination = DeskTarget & { day?: string; unitId?: string };

type Context = {
  quizExit: ReturnType<typeof createQuizExitGuard>;
  addNoteFile: (id: string, text: string) => void;
  wallet: ReturnType<typeof useCrams>["wallet"];
  walletAction: ReturnType<typeof useCrams>["act"];
  s: State;
  saveLabel: string;
  workspaceKey: string;
  set: (fn: (s: State) => State) => void;
  pro: boolean;
  max: boolean;
  demo: boolean;
  signedIn: boolean;
  preview: boolean;
  setPreview: (v: boolean) => void;
  go: (p: string, destination?: StudyDestination) => void;
  subject: string;
  setSubject: (id: string) => void;
  notify: (m: string) => void;
  form: (f: FormSpec) => void;
  settings: AISettings;
  setSettings: (s: AISettings) => void;
  remainingAI: (kind: string) => number | null | undefined;
  runAI: (kind: string, context: string, message: string) => Promise<string>;
  makeSet: (
    context: string,
    subject: string,
    title: string,
    adaptive?: boolean,
    noteId?: string,
  ) => Promise<boolean>;
};

export const Ctx = createContext<Context>(null!);

export const useApp = () => useContext(Ctx);

export const colors = ["sage", "lavender", "peach", "blue", "yellow"];

export function subjectName(s: State, id: string) {
  return s.subjects.find((x) => x.id === id)?.name || "General";
}

export function dateLabel(date: string) {
  if (date === today()) return "Today";
  if (date === dateIn(1)) return "Tomorrow";
  return new Date(date + "T12:00:00").toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

export function Empty({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="empty">
      <BookOpen size={30} />
      <h3>{title}</h3>
      <p>{description}</p>
      {action}
    </div>
  );
}

export function Tag({
  children,
  color = "sage",
}: {
  children: React.ReactNode;
  color?: string;
}) {
  return <span className={"tag " + color}>{children}</span>;
}

export function Section({
  title,
  action,
  children,
  className = "",
}: {
  title: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={"panel " + className}>
      <div className="section-head">
        <h2>{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function ProGate({
  children,
  title = "More study tools with Pro",
}: {
  children: React.ReactNode;
  title?: string;
}) {
  const { pro, go } = useApp();
  return pro ? (
    <>{children}</>
  ) : (
    <div className="pro-gate">
      <Lock size={26} />
      <h3>{title}</h3>
      <p>
        Lernvane Pro includes personalized practice, detailed insights and study
        planning.
      </p>
      <button className="primary" onClick={() => go("Plans")}>
        Compare plans
      </button>
    </div>
  );
}

export function FormDialog({
  spec,
  close,
}: {
  spec: FormSpec;
  close: () => void;
}) {
  const [error, setError] = useState("");
  const dismiss = () => {
    spec.cancel?.();
    close();
  };
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const opener = document.activeElement;
    const dialog = ref.current;
    dialog?.showModal();
    return () => {
      dialog?.close();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className="dialog"
      onCancel={dismiss}
      aria-labelledby="form-dialog-title"
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const message = await spec.save(
            Object.fromEntries(new FormData(e.currentTarget)) as Record<
              string,
              string
            >,
          );
          if (message) setError(message);
          else close();
        }}
      >
        <div className="section-head">
          <h2 id="form-dialog-title">{spec.title}</h2>
          <button
            type="button"
            className="icon-button"
            aria-label="Close dialog"
            onClick={dismiss}
          >
            <X size={20} />
          </button>
        </div>
        {spec.description && <p className="muted">{spec.description}</p>}
        {spec.fields.map((f) => (
          <label key={f.name} className="field" htmlFor={"field-" + f.name}>
            {f.label}
            {f.options ? (
              <select
                id={"field-" + f.name}
                name={f.name}
                defaultValue={f.value}
                required={f.required !== false}
              >
                {f.options.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            ) : f.type === "textarea" ? (
              <textarea
                id={"field-" + f.name}
                name={f.name}
                defaultValue={f.value}
                rows={5}
                required={f.required !== false}
              />
            ) : (
              <input
                id={"field-" + f.name}
                name={f.name}
                type={f.type || "text"}
                step={f.type === "number" ? "any" : undefined}
                defaultValue={f.value}
                min={f.min}
                max={f.max}
                required={f.required !== false}
              />
            )}
          </label>
        ))}
        {error && <p role="alert">{error}</p>}
        <div className="dialog-actions">
          <button type="button" onClick={dismiss}>
            Cancel
          </button>
          {spec.actions?.map((action) => (
            <button
              key={action.label}
              type="button"
              onClick={() => {
                close();
                action.run();
              }}
            >
              {action.label}
            </button>
          ))}
          <button className="primary" type="submit">
            {spec.submitLabel || "Save"}
          </button>
        </div>
      </form>
    </dialog>
  );
}

export function subjectField(s: State, value?: string): Field {
  return {
    name: "subject",
    label: "Subject",
    value: value || s.subjects[0]?.id,
    options: s.subjects.map((x) => ({ value: x.id, label: x.name })),
  };
}

export function confirmEdit(notify: (m: string) => void, message: string) {
  if (isDemoLink()) {
    notify(demoReadOnlyMessage);
    return false;
  }
  return confirm(message);
}

export function settingsLabel(settings: AISettings) {
  return settings.provider === "offline" ? "Local" : "Lernvane AI";
}
