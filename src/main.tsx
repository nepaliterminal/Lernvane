import { demoBattle, demoState, demoWorkspaceKey, isDemoLink } from "./demo";
import { demoEditsMaterial, demoReadOnlyMessage } from "./demoGuard";
import { isTrialLink, recordTrialVisit } from "../docs/trial-link.js";
import React, {
  lazy,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { createRoot } from "react-dom/client";
import BrandMark from "./BrandMark";
import { upsertReviewPacket, workspacePackets } from "./reviewPacket";
import {
  ArrowUpRight,
  ArrowRight,
  BookOpen,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coins,
  Compass,
  Flame,
  GraduationCap,
  LayoutDashboard,
  ListChecks,
  Menu,
  MessageCircle,
  MoreHorizontal,
  Plus,
  Search,
  Settings,
  SlidersHorizontal,
  Star,
  Sun,
  Target,
  Timer,
  Trash2,
  TrendingUp,
  X,
  Zap,
  NotebookPen,
  Layers,
  Brain,
  ChartNoAxesCombined,
  Download,
  Upload,
  Lock,
  Play,
  Printer,
  Pause,
  RotateCcw,
  LogOut,
} from "lucide-react";
import {
  State,
  Assignment,
  Attempt,
  Subject,
  Note,
  Card,
  Quiz,
  Question,
  uid,
  today,
  dateIn,
  initialState,
  gradeAverage,
  streak,
  mastery,
} from "./model";
import {
  appendQuizMistakes,
  isCardDue,
  nextCardIndex,
  nextReview,
  recentNotes,
  revisionSchedule,
} from "./learning.js";
import { AI_LIMITS, aiBucket } from "../docs/ai-policy.js";
import { requestCramlyAI } from "../docs/generator.js";
import { AISettings, defaultSettings, priority, studyAI, textAI } from "./ai";
import { studioRequest, type StudioTool } from "./studioAI";
import StudioPrivacyNotice from "./StudioPrivacyNotice";
import { FIREBASE_CONFIG } from "../docs/firebase-config.js";
import { isPro, exportCSV } from "../docs/study-data.js";
import { readStudyFile } from "./studyFile";
import "./styles.css";
import "./workspace-polish.css";
import { FocusIllustration, StudyShortcuts } from "./StudyLaunchpad";
import ClassPacing, { pacingParam } from "./ClassPacing";
import type { StudyLibraryData } from "./study-library/StudyLibrary";
import type { StudyUnit } from "./study-library/units";
import { createToolExitGuard } from "./maxTools";
import { plannerCalendar } from "./plannerCalendar";
import ExamCountdowns from "./ExamCountdowns";
import RecallPractice from "./RecallPractice";
import { importClassicDecks } from "./classicImport";
import { noteSearch } from "./noteSearch";
import { removeNote, undoNoteDeletion, type RemovedNote } from "./noteDeletion";
import { createQuizExitGuard } from "./quizExit";
import { appendNoteFile } from "./noteImport";
import { withSessionIds } from "./session-history.js";
import { invalidBackupSection } from "./backup";
import { moveAssignment, shiftPlannerMonth } from "./planner.js";
import WrittenRecall from "./WrittenRecall";
import PracticeSheet from "./PracticeSheet";
import CardMatch from "./CardMatch";
import ReviewForecast from "./ReviewForecast";
import QuizDebrief from "./QuizDebrief.tsx";
import { resolveQuestionTopic, type MissedQuestion } from "./quizDebrief";
import FocusReader from "./FocusReader";
import FocusRoom from "./FocusRoom";
import LazyMode from "./LazyMode";
import LazyStudyTool, { LazyStudyToolQuizExit } from "./LazyStudyTool";
import { blankSelection, addClozeCard } from "./clozeCard";
import { securityRequest, lockWebsite } from "./security";
import { reportActiveWeek } from "../docs/usage.js";
import { watchPresence } from "../docs/presence.js";
import { billingRequest } from "../docs/billing.js";
import { useBilling } from "./useBilling";
import { proAccessCodeStatus, workspacePlanLabel } from "./workspace-plan.js";
import { countLabel, countNoun } from "./countLabel";
import { attemptLabels, quizOutcome } from "./quizOutcome";
import { replaceWorkspace, saveWorkspace } from "./workspace-storage.js";
import {
  finishTimer,
  idleTimer,
  timerRemaining,
  toggleTimer,
  withoutTimer,
} from "./focus-timer.js";
import { useCrams } from "./useCrams";
import QuizBonus from "./QuizBonus";
import {
  clearPaidResults,
  paidResultsChanged,
  whenPurchasesIdle,
} from "./paidStudy.js";

const Admin = lazy(() => import("./Admin"));
const Markdown = lazy(() => import("./AnswerMarkdown"));
const Crams = lazy(() => import("./Crams"));
const CurriculumCoach = lazy(() => import("./CurriculumCoach"));
const GradeOutlook = lazy(() => import("./GradeOutlook"));
const GradedTestImport = lazy(() => import("./GradedTestImport"));
const loadMaxDesk = () => import("./MaxDesk");
const MaxDesk = lazy(loadMaxDesk);
const MaxBackground = lazy(() =>
  loadMaxDesk().then(({ MaxBackground }) => ({ default: MaxBackground })),
);
const PaidResults = lazy(() => import("./PaidResults"));
const PhotoStudy = lazy(() => import("./PhotoStudy"));
const ProDesk = lazy(() => import("./ProDesk"));
const WithStudyUnits = lazy(() =>
  import("./study-library/StudyLibrary").then(({ WithStudyUnits }) => ({
    default: WithStudyUnits,
  })),
);

function AnswerMarkdown({ children }: { children: string }) {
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
type FormSpec = {
  title: string;
  fields: Field[];
  save: (data: Record<string, string>) => void | Promise<string | void>;
  description?: string;
  submitLabel?: string;
  actions?: { label: string; run: () => void }[];
  cancel?: () => void;
};
type AIUsage = Record<string, number | null>;
type StudyDestination = { noteId?: string; day?: string; unitId?: string; subject: string };
type Context = {
  quizExit: ReturnType<typeof createQuizExitGuard>;
  addNoteFile: (id: string, text: string) => void;
  wallet: ReturnType<typeof useCrams>["wallet"];
  walletAction: ReturnType<typeof useCrams>["act"];
  reward: (
    action: "focus-start" | "focus-finished",
    id: string,
    minutes?: number,
  ) => Promise<boolean>;
  s: State;
  saveLabel: string;
  workspaceKey: string;
  set: (fn: (s: State) => State) => void;
  onFocusElapsed: (deadline: number, time: number) => void;
  pro: boolean;
  max: boolean;
  demo: boolean;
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
const Ctx = createContext<Context>(null!);
const useApp = () => useContext(Ctx);
const nav = [
  ["Overview", LayoutDashboard],
  ["Study Library", BookOpen],
  ["Curriculum coach", GraduationCap],
  ["Class pacing", CalendarDays],
  ["Subjects", BookOpen],
  ["Notes", NotebookPen],
  ["Flashcards", Layers],
  ["Quizzes", Brain],
  ["Planner", CalendarDays],
  ["Focus", Timer],
  ["Mistake bank", ListChecks],
  ["Insights", ChartNoAxesCombined],
  ["AI studio", Brain],
  ["Crams", Coins],
] as const;
const phoneNav = [
  ["Overview", "Home", LayoutDashboard],
  ["Notes", "Notes", NotebookPen],
  ["Flashcards", "Cards", Layers],
  ["Planner", "Planner", CalendarDays],
] as const;
const colors = ["sage", "lavender", "peach", "blue", "yellow"];
function readJSON(key: string, fallback: any) {
  try {
    return JSON.parse(localStorage.getItem(key) || "null") ?? fallback;
  } catch {
    return fallback;
  }
}
function validState(value: any): value is State {
  return (
    !!value &&
    typeof value.name === "string" &&
    [
      "subjects",
      "notes",
      "cards",
      "quizzes",
      "attempts",
      "assignments",
      "grades",
      "mistakes",
      "sessions",
      "plans",
      "guides",
    ].every((k) => Array.isArray(value[k])) &&
    Number.isFinite(value.goal) &&
    value.goal > 0
  );
}
function restore(key: string): State {
  const saved = readJSON(key, null);
  if (validState(saved)) return saved;
  return initialState();
}
function restoreDemo(): State {
  const saved = readJSON(demoWorkspaceKey, null);
  if (validState(saved)) return saved;
  const fresh = demoState();
  try {
    localStorage.setItem(demoWorkspaceKey, JSON.stringify(fresh));
  } catch {
    /* The demo still works in memory when storage is unavailable. */
  }
  return fresh;
}
function legacy() {
  return readJSON("cramly:v1", {});
}
function saveFile(name: string, body: string, type = "text/markdown") {
  const url = URL.createObjectURL(new Blob([body], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function downloadNote(note: Note) {
  saveFile(
    note.title.replace(/[^a-z0-9 -]/gi, "").slice(0, 80) + ".md",
    "# " + note.title + "\n\n" + note.body,
  );
}
function subjectName(s: State, id: string) {
  return s.subjects.find((x) => x.id === id)?.name || "General";
}
function dateLabel(date: string) {
  if (date === today()) return "Today";
  if (date === dateIn(1)) return "Tomorrow";
  return new Date(date + "T12:00:00").toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}
function Empty({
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
function Tag({
  children,
  color = "sage",
}: {
  children: React.ReactNode;
  color?: string;
}) {
  return <span className={"tag " + color}>{children}</span>;
}
function Section({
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
function ProGate({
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
function App() {
  const [account, setAccount] = useState<{ uid: string; name: string } | null>(
    null,
  );
  const [authStatus, setAuthStatus] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [authSDK, setAuthSDK] = useState<any>(null);
  const [demo] = useState(() => isDemoLink());
  const key = demo
    ? demoWorkspaceKey
    : account
      ? "cramly:workspace:" + account.uid
      : "cramly:workspace:guest";
  const workspace = useRef<{ key: string; unsavedBase?: string | null }>({
    key,
  });
  const identity = workspace.current;
  const [quizExit] = useState(createQuizExitGuard);
  const [toolExit] = useState(createToolExitGuard);
  const [s, rawSet] = useState<State>(() =>
    demo ? restoreDemo() : restore("cramly:workspace:guest"),
  );
  const [page, setPage] = useState(
    new URLSearchParams(location.search).has(pacingParam)
      ? "Class pacing"
      : new URLSearchParams(location.search).has("coach")
      ? "Curriculum coach"
      : new URLSearchParams(location.search).has("crams")
      ? "Crams"
      : (new URLSearchParams(location.search).has("plans") || isTrialLink())
        ? "Plans"
        : "Overview",
  );
  const [subjectFilter, setSubject] = useState("all");
  const [destination, setDestination] = useState<StudyDestination>();
  const subject =
    subjectFilter === "all" ? "all" : (destination?.subject ?? subjectFilter);
  const [mobile, setMobile] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const drawer = useRef<HTMLElement>(null);
  const mainShell = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!mobile) return;
    const panel = drawer.current;
    const content = mainShell.current;
    if (!panel || !content) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    content.inert = true;
    (
      panel.querySelector<HTMLElement>(".nav-item.active") ||
      panel.querySelector<HTMLElement>(".menu-close")
    )?.focus();
    const narrow = window.matchMedia("(max-width: 800px)");
    const resize = () => {
      if (!narrow.matches) setMobile(false);
    };
    const keyboard = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setMobile(false);
      } else if (event.key === "Tab") {
        const targets = Array.from(
          panel.querySelectorAll<HTMLElement>(
            'a[href], button:not(:disabled), [tabindex="0"]',
          ),
        ).filter((element) => element.getClientRects().length > 0);
        const first = targets[0];
        const last = targets[targets.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }
    };
    document.addEventListener("keydown", keyboard);
    narrow.addEventListener("change", resize);
    return () => {
      document.removeEventListener("keydown", keyboard);
      narrow.removeEventListener("change", resize);
      content.inert = false;
      document.body.style.overflow = previousOverflow;
      menuButton.current?.focus();
    };
  }, [mobile]);
  const [toast, notify] = useState("");
  const [spec, form] = useState<FormSpec | null>(null);
  const [settings, saveSettings] = useState<AISettings>(() => {
    // The demo generates locally so it never touches a visitor's real AI settings or quota.
    if (demo) return { provider: "offline" };
    const saved = readJSON("cramly:ai", null) ?? legacy().settings;
    return saved?.provider === "offline" ? { provider: "offline" } : defaultSettings;
  });
  const setSettings: typeof saveSettings = demo ? () => {} : saveSettings;
  const [aiUsage, setAIUsage] = useState<{ key: string; remaining: AIUsage }>();
  const [access, setAccess] = useState<any>(() => {
    const saved = readJSON("cramly:access", legacy().access);
    return saved?.remote ? null : saved;
  });
  const [maxCodeGrant, setMaxCodeGrant] = useState<{ uid: string; expiresAt: number } | null>(null);
  const [verifiedRemote, setVerifiedRemote] = useState(false);
  const [sessionTick, setSessionTick] = useState(0);
  const [billingEnabled, setBillingEnabled] = useState(false);
  const [maxCheckout, setMaxCheckout] = useState(false);
  const [cramsEnabled, setCramsEnabled] = useState(false);
  const billingUser =
    account && account.uid === authSDK?.instance.currentUser?.uid
      ? authSDK.instance.currentUser
      : null;
  useEffect(() => {
    if (billingUser && !demo) return watchPresence(billingUser);
  }, [billingUser, demo]);
  const { billing, refresh: refreshBilling } = useBilling(billingEnabled, billingUser);
  const crams = useCrams(cramsEnabled, billingUser);
  const reward = useCallback<Context["reward"]>(
    async (action, id, minutes) => {
      if (!cramsEnabled || !billingUser) return false;
      try {
        await crams.act({ action, id, minutes });
        return true;
      } catch {
        if (identity === workspace.current)
          notify(
            "Your study progress is local. Could not update your crams wallet.",
          );
        return false;
      }
    },
    [cramsEnabled, billingUser, crams.act, identity],
  );
  useEffect(() => {
    let live = true;
    setVerifiedRemote(false);
    setAccess((old: any) => (old?.remote ? null : old));
    async function refreshAccess() {
      try {
        const token = await billingUser?.getIdToken().catch(() => null);
        if (!live) return;
        const response = await fetch("/api/security", {
          cache: "no-store",
          headers: token ? { Authorization: "Bearer " + token } : undefined,
        });
        if (!response.ok) return;
        const result = await response.json();
        if (!live || !result.configured) return;
        setBillingEnabled(!!result.billingEnabled);
        setMaxCheckout(!!result.maxCheckoutEnabled);
        setMaxCodeGrant(account?.uid && result.maxCodeExpiresAt > Date.now()
          ? { uid: account.uid, expiresAt: result.maxCodeExpiresAt } : null);
        setCramsEnabled(!!result.cramsEnabled);
        if (!result.site) {
          // Demo visitors have no account session; keep them in the sample workspace.
          if (demo) return;
          if (result.demo) location.replace("/workspace/?demo");
          else location.reload();
          return;
        }
        if (billingUser) void reportActiveWeek(billingUser);
        if (result.access) {
          setAccess(result.access);
          setVerifiedRemote(true);
          try {
            localStorage.setItem("cramly:access", JSON.stringify(result.access));
          } catch {
            /* The server cookie restores this grant on reload. */
          }
        } else {
          setVerifiedRemote(false);
          setAccess((old: any) => (old?.remote ? null : old));
          try {
            if (readJSON("cramly:access", null)?.remote)
              localStorage.removeItem("cramly:access");
          } catch {
            /* Ignore unavailable storage. */
          }
        }
      } catch {
        /* Plain Vite preview has no protected API. Remote grants stay locked. */
      }
    }
    refreshAccess();
    window.addEventListener("focus", refreshAccess);
    return () => {
      live = false;
      window.removeEventListener("focus", refreshAccess);
    };
  }, [account?.uid, billingUser, sessionTick]);
  const [preview, setPreview] = useState(
    () =>
      sessionStorage.getItem("cramly:pro-preview") === "true" &&
      import.meta.env.VITE_ENABLE_PRO_PREVIEW === "true",
  );
  const [now, setNow] = useState(Date.now());
  // The demo shows the Free plan so visitors cannot use paid tools without an account.
  const maxCodeExpiresAt = !demo && maxCodeGrant && account?.uid === maxCodeGrant.uid &&
    maxCodeGrant.expiresAt > now ? maxCodeGrant.expiresAt : null;
  const max = !demo && (maxCodeExpiresAt !== null || (billing?.plan === "max" && billing.expiresAt > now));
  const pro =
    !demo &&
    ((isPro(access, now) && (!access?.remote || verifiedRemote)) ||
      (billing?.expiresAt ?? 0) > now ||
      max ||
      preview);
  const codeAccess = !demo && isPro(access, now) && (!access?.remote || verifiedRemote);
  const paidPlan = billing && billing.expiresAt > now ? billing.plan : null;
  const billingLoading = billingEnabled && !!billingUser && !billing;
  const planLabel = workspacePlanLabel({
    demo, paidPlan, codeAccess, preview, billingLoading, maxCodeAccess: maxCodeExpiresAt !== null,
    billingError: !!billing?.error,
  });
  const persist = useCallback(
    (next: State) => {
      const outcome = saveWorkspace(identity, next);
      if (outcome === "saved") return true;
      notify(
        outcome === "conflict"
          ? "Could not safely save over the workspace on disk. Export your edits in Settings before reloading."
          : "Storage is full or unavailable. Export a backup in Settings before leaving this page.",
      );
      return false;
    },
    [identity],
  );
  const go = useCallback(
    (next: string, target?: StudyDestination) => {
      if (next !== "Quizzes" && !quizExit.canLeave()) return;
      if (next !== "Max desk" && !toolExit.canLeave()) return;
      setDestination(target);
      setPage(next);
      if (pro || window.matchMedia("(max-width: 800px)").matches) {
        window.scrollTo(0, 0);
      }
    },
    [pro, quizExit, toolExit],
  );
  const set = useCallback(
    (fn: (s: State) => State) =>
      rawSet((old) => {
        if (identity !== workspace.current) return old;
        const next = fn(old);
        if (next === old) return old;
        if (demo && demoEditsMaterial(old, next)) {
          queueMicrotask(() => notify(demoReadOnlyMessage));
          return old;
        }
        persist(next);
        return next;
      }),
    [persist, identity, demo],
  );
  const onFocusElapsed = useCallback(
    (deadline: number, time: number) => {
      if (identity !== workspace.current) return;
      // A suspended tab can wake before it receives newer workspace storage events.
      const saved = "unsavedBase" in identity ? null : readJSON(key, null);
      const current = validState(saved) ? saved : s;
      const next = finishTimer(current, deadline, time);
      rawSet(next);
      if (next === current || !persist(next)) return;
      notify(
        current.focusTimer?.mode === "focus"
          ? `Session complete. ${countLabel(current.focusTimer.duration, "minute")} of progress, saved. Take a short break.`
          : "Break complete. Ready when you are.",
      );
    },
    [key, identity, s, persist],
  );
  useEffect(() => {
    const id = s.pendingFocusReward;
    if (!id || !billingUser || !cramsEnabled) return;
    let live = true;
    let busy = false;
    async function claim() {
      if (busy || !id) return;
      busy = true;
      const claimed = await reward("focus-finished", id);
      busy = false;
      if (live && claimed) {
        set((old) => {
          if (old.pendingFocusReward !== id) return old;
          const { pendingFocusReward, ...next } = old;
          return next;
        });
      }
    }
    void claim();
    window.addEventListener("focus", claim);
    return () => {
      live = false;
      window.removeEventListener("focus", claim);
    };
  }, [billingUser, cramsEnabled, reward, set, s.pendingFocusReward]);
  useEffect(() => {
    document.documentElement.dataset.theme =
      ["light", "dark"].includes(s.theme) ||
      crams.wallet?.themes.includes(s.theme)
        ? s.theme
        : "light";
  }, [s.theme, crams.wallet?.themes]);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    const id = setTimeout(() => notify(""), 7000);
    return () => clearTimeout(id);
  }, [toast]);
  useEffect(() => {
    if (demo) return;
    try {
      localStorage.setItem("cramly:ai", JSON.stringify(settings));
    } catch {
      notify("Could not save AI settings.");
    }
  }, [settings]);
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === key && !("unsavedBase" in identity)) {
        const next = readJSON(key, null);
        if (validState(next)) rawSet(next);
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [key, identity]);
  useEffect(() => {
    let unsub = () => {};
    let live = true;
    if (demo) {
      setAuthStatus("Sign-in is off in the demo workspace.");
      return;
    }
    if (!FIREBASE_CONFIG.apiKey || !FIREBASE_CONFIG.projectId) {
      setAuthStatus(
        "Google sign-in is not configured. You can study as a guest.",
      );
      return;
    }
    (async () => {
      try {
        const [app, auth] = await Promise.all([
          import(
            /* @vite-ignore */ "https://www.gstatic.com/firebasejs/12.5.0/firebase-app.js"
          ),
          import(
            /* @vite-ignore */ "https://www.gstatic.com/firebasejs/12.5.0/firebase-auth.js"
          ),
        ]);
        if (!live) return;
        const instance = auth.getAuth(app.initializeApp(FIREBASE_CONFIG));
        setAuthSDK({ ...auth, instance });
        unsub = auth.onAuthStateChanged(instance, (user: any) => {
          if (!live) return;
          const next = user
            ? { uid: user.uid, name: user.displayName || "friend" }
            : null;
          setAccount(next);
          const nextKey = next
            ? "cramly:workspace:" + next.uid
            : "cramly:workspace:guest";
          if (nextKey === workspace.current.key) return;
          // Invalidate in-flight edits before changing to another private workspace.
          workspace.current = { key: nextKey };
          rawSet(restore(nextKey));
          setSubject("all");
          setDestination(undefined);
          form(null);
          setPage((p) => (["Plans", "Crams", "Curriculum coach", "Class pacing"].includes(p) ? p : "Overview"));
          setMobile(false);
          notify("");
        });
      } catch {
        if (live)
          setAuthStatus(
            "Google sign-in is unavailable here. You can keep studying on this device.",
          );
      }
    })();
    return () => {
      live = false;
      unsub();
    };
  }, []);
  async function signIn() {
    if (demo) {
      if (quizExit.canLeave()) location.assign("/signin?signup");
      return;
    }
    if (!authSDK) {
      notify(
        authStatus || "Google sign-in is still loading. Try again shortly.",
      );
      return;
    }
    if (!quizExit.canLeave()) return;
    setAuthBusy(true);
    try {
      const credential = await authSDK.signInWithPopup(
        authSDK.instance,
        new authSDK.GoogleAuthProvider(),
      );
      try {
        const idToken = await credential.user.getIdToken();
        await securityRequest("site-login", { idToken });
        setSessionTick((n) => n + 1);
        if (authSDK.getAdditionalUserInfo(credential)?.isNewUser) {
          void fetch("/api/usage?event=signups", {
            method: "POST",
            headers: { Authorization: "Bearer " + idToken },
            keepalive: true,
          }).catch(() => {});
        }
      } catch {
        /* Plain Vite preview has no protected API. */
      }
      notify(
        "Signed in. This device’s workspace is ready.",
      );
    } catch {
      notify(
        "Could not sign in. Allow the Google popup and check this domain is authorized in Firebase.",
      );
    } finally {
      setAuthBusy(false);
    }
  }
  const refreshAIUsage = useCallback(async () => {
    try {
      const token = await billingUser?.getIdToken();
      const { remaining } = await requestCramlyAI({ kind: "usage" }, token);
      if (identity === workspace.current) setAIUsage({ key: identity.key, remaining });
    } catch {
      if (identity === workspace.current) setAIUsage(undefined);
    }
  }, [billingUser, identity]);
  useEffect(() => {
    if (!["AI studio", "Curriculum coach"].includes(page) || settings.provider === "offline") return;
    void refreshAIUsage();
    window.addEventListener("focus", refreshAIUsage);
    const timer = window.setInterval(refreshAIUsage, 60_000);
    return () => {
      window.removeEventListener("focus", refreshAIUsage);
      window.clearInterval(timer);
    };
  }, [page, settings.provider, refreshAIUsage, pro, max]);

  function remainingAI(kind: string) {
    if (aiUsage?.key === identity.key) return aiUsage.remaining[aiBucket(kind)];
  }
  async function runAI(kind: string, context: string, message: string) {
    if (demo) throw Error("Create a free account to use Lernvane AI tools.");
    if (!pro && aiBucket(kind) !== "tutor") throw Error("This tool requires Lernvane Pro.");
    try {
      const result = await priority(pro, async () =>
        textAI(kind, context, message, settings,
          settings.provider === "cloud" ? await billingUser?.getIdToken() : undefined),
      );
      if (identity !== workspace.current)
        throw Error("The workspace changed. Run the request again in this workspace.");
      return result;
    } finally {
      if (settings.provider === "cloud") void refreshAIUsage();
    }
  }
  async function makeSet(
    context: string,
    sub: string,
    title: string,
    adaptive = false,
    noteId?: string,
  ): Promise<boolean> {
    if (!context.trim()) throw Error("Add study notes first.");
    try {
      const recent = s.attempts.filter((a) => a.subject === sub).slice(-3);
      const ratio = recent.length
        ? recent.reduce((n, a) => n + a.correct / a.total, 0) / recent.length
        : 0.5;
      const weak = adaptive
        ? mastery(s.attempts.filter((a) => a.subject === sub))
            .filter((t) => t.value < 70)
            .map((t) => t.topic)
        : [];
      const result = await studyAI(
        context,
        settings,
        pro,
        adaptive
          ? ratio < 0.5
            ? "foundational"
            : ratio > 0.8
              ? "advanced"
              : "standard"
          : "standard",
        weak,
        settings.provider === "cloud" ? await billingUser?.getIdToken() : undefined,
      );
      if (identity !== workspace.current) return false;
      const cloud = !["offline", "fallback"].includes(result.source);
      const questions: Question[] = result.quiz.map((q: any) => ({
        id: uid(),
        prompt: q.question,
        options: q.choices,
        answer: q.answerIndex,
        explanation: q.explanation,
        topic: resolveQuestionTopic(
          {
            topic: q.topic,
            prompt: q.question,
            answer: q.choices?.[q.answerIndex],
            explanation: q.explanation,
          },
          title,
        ),
      }));
      const cards: Card[] = result.flashcards.map((c: any) => ({
        id: uid(),
        subject: sub,
        front: c.front,
        back: c.back,
        due: today(),
        interval: 0,
        reviews: 0,
      }));
      const quiz = {
        id: uid(),
        title: adaptive ? "Personalized: " + title : title,
        subject: sub,
        questions,
      };
      const save = (keepQuiz: boolean) => {
        if (identity !== workspace.current) return;
        set((old) => ({
          ...old,
          cards: [
            ...old.cards,
            ...(pro
              ? cards
              : cards.slice(0, Math.max(0, 100 - old.cards.length))),
          ],
          quizzes:
            keepQuiz && questions.length ? [...old.quizzes, quiz] : old.quizzes,
        }));
        go(keepQuiz && questions.length ? "Quizzes" : "Flashcards", {
          subject: sub || "all",
        });
      };
      if (identity !== workspace.current) return false;
      const failed = result.source === "fallback";
      if (questions.length && !failed) {
        save(true);
        notify(
          cloud
            ? "AI study set saved."
            : "Local mode is on in Settings, so a rule-based study set was saved instead of AI output.",
        );
        return true;
      }
      const plural = (n: number, word: string) =>
        n + " " + word + (n === 1 ? "" : "s");
      const keptCards = pro
        ? cards.length
        : Math.min(cards.length, Math.max(0, 100 - s.cards.length));
      const quizReason = questions.length
        ? `The local generator can make ${plural(questions.length, "quiz question")} and ${plural(keptCards, "flashcard")} from this note.`
        : `From this note the local generator can make ${plural(keptCards, "flashcard")} but no quiz: multiple-choice questions need at least two defined terms, such as "Term: definition" or "X is Y" lines.`;
      return await new Promise<boolean>((resolve) => form({
        title: failed
          ? (adaptive ? "Personalized practice" : "AI study set") +
            " could not be made"
          : "Not enough material for a quiz",
        description:
          (failed
            ? "Lernvane AI could not make this set" +
              (result.reason ? ": " + result.reason : ".") +
              " Nothing has been saved yet. "
            : "Local mode is on in Settings, so Lernvane AI was not used. ") +
          quizReason,
        fields: [],
        submitLabel: questions.length
          ? "Keep local set"
          : keptCards
            ? "Keep " + plural(keptCards, "card")
            : "Close",
        save: () => {
          if (keptCards || questions.length) save(true);
          resolve(Boolean(keptCards || questions.length));
        },
        cancel: () => resolve(false),
        actions: [
          ...(failed
            ? [
                {
                  label: "Retry AI",
                  run: () =>
                    resolve(makeSet(context, sub, title, adaptive, noteId)),
                },
              ]
            : []),
          ...(noteId && !questions.length
            ? [
                {
                  label: "Add to note",
                  run: () => {
                    go("Notes", { noteId, subject: "all" });
                    resolve(false);
                  },
                },
              ]
            : []),
        ],
      }));
    } finally {
      if (settings.provider === "cloud") void refreshAIUsage();
    }
  }
  const selected = s.subjects.find((x) => x.id === subject);
  function restorePaidQuiz(quiz: Quiz) {
    const existing = s.quizzes.find((q) => q.id === quiz.id);
    if (existing) {
      go("Quizzes", { subject: existing.subject });
      return;
    }
    function restore(subject: string) {
      set((old) =>
        old.quizzes.some((q) => q.id === quiz.id) ||
        !old.subjects.some((s) => s.id === subject)
          ? old
          : { ...old, quizzes: [...old.quizzes, { ...quiz, subject }] },
      );
      go("Quizzes", { subject });
    }
    if (s.subjects.some((sub) => sub.id === quiz.subject))
      return restore(quiz.subject);
    if (!s.subjects.length) {
      notify("Create a subject first, then reopen this saved quiz from Crams.");
      return;
    }
    form({
      title: "Choose a subject for this saved quiz",
      fields: [
        {
          name: "subject",
          label: "Subject",
          options: s.subjects.map((sub) => ({
            value: sub.id,
            label: sub.name,
          })),
        },
      ],
      save: (data) => restore(data.subject),
    });
  }
  const displayName = account?.name.split(" ")[0] || s.name.trim() || "friend";
  const ctx = {
    quizExit,
    workspaceKey: key,
    addNoteFile: (id: string, text: string) => {
      if (demo) return notify(demoReadOnlyMessage);
      rawSet((current) => {
        if (workspace.current !== identity) return current;
        const result = appendNoteFile(
          current, id, text, today(), Date.now(), persist,
        );
        if (result.message) notify(result.message);
        return result.state;
      });
    },
    wallet: crams.wallet,
    reward,
    walletAction: crams.act,
    s,
    saveLabel:
      "unsavedBase" in identity
        ? "Changes not saved. Back up in Settings before leaving."
        : "Saved on this device",
    set,
    onFocusElapsed,
    pro,
    max,
    demo,
    preview,
    setPreview: (v: boolean) => {
      setPreview(v);
      sessionStorage.setItem("cramly:pro-preview", String(v));
    },
    go,
    subject,
    setSubject,
    notify,
    form: (f: FormSpec) => (demo ? notify(demoReadOnlyMessage) : form(f)),
    settings,
    setSettings,
    remainingAI,
    runAI,
    makeSet,
  };
  function restoreBackup(next: State) {
    if (demo) return notify(demoReadOnlyMessage);
    if (workspace.current !== identity || !confirm("Replace this account’s workspace on this device with the backup?")) return;
    const outcome = replaceWorkspace(workspace, identity, next);
    if (outcome === "stale") return;
    if (outcome !== "saved") {
      notify(outcome === "conflict"
        ? "Backup not restored: another tab changed this workspace. Export your current work before reloading."
        : "Backup not restored: storage is full or unavailable. Your current workspace is unchanged.");
      return;
    }
    rawSet(next);
    setSubject("all");
    setDestination(undefined);
    notify("Backup restored.");
  }
  function updateReviewPackets(update: (current: State) => { state: State } | { error: string }) {
    if (demo) return demoReadOnlyMessage;
    if (workspace.current !== identity) return "This workspace changed. Reopen the packet to continue.";
    const saved = "unsavedBase" in identity ? null : readJSON(key, null);
    const current = validState(saved) ? saved : s;
    const result = update(current);
    if ("error" in result) {
      if (current !== s) rawSet(current);
      return result.error;
    }
    const outcome = saveWorkspace({ ...identity }, result.state);
    if (outcome !== "saved")
      return "Could not save this change to the workspace. Check your storage and try again.";
    delete identity.unsavedBase;
    rawSet(result.state);
    return undefined;
  }
  const maxProps = max && billingUser ? {s, set, restoreBackup, subject, settings, runAI, makeSet, notify, go, toolExit, user: billingUser} : null;
  const views: Record<string, React.ReactNode> = {
    "Max desk": maxProps ? <MaxDesk {...maxProps} /> : <button onClick={() => go("Plans")}>Explore Lernvane Max</button>,
    Overview: (
      <Overview
        openStep={(page, day) => {
          go(page, { subject: "all", day });
        }}
      />
    ),
    "Study Library": (
      <WithStudyUnits>
        {(library) => (
          <LibraryPage
            key={destination?.unitId ?? "catalog"}
            unitId={destination?.unitId}
            library={library}
          />
        )}
      </WithStudyUnits>
    ),
    Subjects: <Subjects />,
    Notes: <Notes initialId={destination?.noteId ?? ""} />,
    Flashcards: <Flashcards />,
    Quizzes: <Quizzes />,
    Planner: <Planner initialDay={destination?.day} />,
    Focus: null,
    "Mistake bank": <Mistakes />,
    Insights: <Insights />,
    "AI studio": <Studio />,
    "Class pacing": <ClassPacing user={billingUser} signIn={signIn} authBusy={authBusy} quizzes={s.quizzes} demoBattle={demo ? demoBattle() : undefined} />,
    "Curriculum coach": <CurriculumCoach key={key} profile={s.curriculum}
      packets={workspacePackets(s.reviewPackets, s.subjects)} subjects={s.subjects} mistakes={s.mistakes}
      phoneUser={billingUser ?? undefined}
      savePacket={packet => updateReviewPackets(old => upsertReviewPacket(old, packet))}
      removePacket={id => updateReviewPackets(old => ({ state: { ...old, reviewPackets: old.reviewPackets?.filter(p => p.id !== id) } }))}
      openSubjects={() => go("Subjects")}
      save={curriculum => { set(old => ({ ...old, curriculum })); notify("Curriculum saved. Your coach will use this context."); }}
      runAI={runAI} allowance={remainingAI("curriculum-coach")} offline={settings.provider === "offline"}
      offlineHint={demo ? "Create a free account to chat with the coach." : undefined}
      sessionTitles={s.plans.filter(p => p.date === today()).map(p => p.title)}
      addSession={title => { set(old => old.plans.some(p => p.title === title && p.date === today()) ? old : ({ ...old, plans: [...old.plans, { id: uid(), subject: "", title, date: today(), minutes: 25, done: false }] })); notify("Study session added to today’s planner."); }}
      openPlanner={() => go("Planner")} />,
    Crams: (
      <>
        <Crams
          crams={crams}
          max={max}
          enabled={cramsEnabled}
          signedIn={!!billingUser}
          signIn={signIn}
          theme={s.theme}
          applyTheme={(theme) => set((old) => ({ ...old, theme }))}
        />
        {billingUser && (
          <PaidResults
            key={billingUser.uid}
            uid={billingUser.uid}
            act={crams.act}
            restoreQuiz={restorePaidQuiz}
          />
        )}
      </>
    ),
    Plans: (
      <Plans
        access={isPro(billing, now) ? billing : access}
        codeExpiresAt={codeAccess ? access.expiresAt : null}
        maxCodeExpiresAt={maxCodeExpiresAt}
        maxCodeToken={() => billingUser?.getIdToken() ?? Promise.reject(Error("Sign in to redeem a Max code."))}
        setMaxCodeExpiresAt={(expiresAt) => {
          if (account?.uid && authSDK?.instance.currentUser?.uid === account.uid) {
            setMaxCodeGrant({ uid: account.uid, expiresAt });
            setSessionTick((tick) => tick + 1);
          }
        }}
        removeCodeAccess={async () => {
          await securityRequest("remove-code-access");
          setAccess(null);
          setVerifiedRemote(false);
          localStorage.removeItem("cramly:access");
          const old = legacy();
          if (old.access) {
            delete old.access;
            localStorage.setItem("cramly:v1", JSON.stringify(old));
          }
          void refreshAIUsage();
        }}
        billingEnabled={billingEnabled}
        maxCheckout={maxCheckout}
        managed={!!billing?.managed}
        billingLoading={billingLoading}
        billingError={billing?.error}
        refreshBilling={refreshBilling}
        cancelScheduled={!!billing?.cancelScheduled}
        cancelBilling={async () => {
          if (!billingUser) throw Error("Sign in to cancel your subscription.");
          await billingRequest("cancel", billingUser);
        }}
        signedIn={!!billingUser}
        startBilling={async (plan) => {
          if (!billingUser) return signIn();
          const { url } = await billingRequest(
            billing?.managed ? "portal" : "checkout",
            billingUser,
            plan,
          );
          if (authSDK.instance.currentUser?.uid === billingUser.uid)
            location.assign(url);
        }}
        setAccess={(value) => {
          setAccess(value);
          setVerifiedRemote(!!value?.remote);
        }}
      />
    ),
    Settings: (
      <Preferences
        uid={account?.uid ?? "guest"}
        restoreBackup={restoreBackup}
        clearWorkspace={async () => {
          const clear = () => {
            if (workspace.current !== identity) return;
            const next = { ...initialState(), name: s.name, theme: s.theme };
            if (account) clearPaidResults(localStorage, account.uid);
            localStorage.setItem(key, JSON.stringify(next));
            workspace.current = { key };
            rawSet(next);
            paidResultsChanged();
            notify("A fresh page. Add a subject to begin.");
          };
          try {
            if (account) await whenPurchasesIdle(account.uid, clear);
            else clear();
          } catch (e) {
            notify(
              e instanceof Error
                ? e.message
                : "Could not clear local storage. Please try again.",
            );
          }
        }}
      />
    ),
  };
  const workspaceView = (
    <Ctx.Provider key={key} value={ctx}>
      {maxProps && (
        <LazyStudyTool fallback={null}>
          <MaxBackground {...maxProps} />
        </LazyStudyTool>
      )}
      <a className="skip-link" href="#main">
        Skip to study workspace
      </a>
      <div className={max ? "app-shell pro-workspace max-workspace" : pro ? "app-shell pro-workspace" : "app-shell"}>
        <aside
          ref={drawer}
          id="workspace-navigation"
          className={mobile ? "sidebar open" : "sidebar"}
          role={mobile ? "dialog" : undefined}
          aria-modal={mobile ? true : undefined}
          aria-label="Workspace navigation"
          aria-labelledby={mobile ? "mobile-tools-title" : undefined}
        >
          <a
            href="#"
            className="brand"
            onClick={(e) => {
              e.preventDefault();
              go("Overview");
              setMobile(false);
            }}
          >
            <BrandMark />
            Lernvane<span className="brand-dot">.</span>
            {pro && <span className="pro-brand-seal">{max ? "Max" : "Pro"}</span>}
          </a>
          <div className="mobile-tools-heading">
            <h2 id="mobile-tools-title">Study tools</h2>
          </div>
          <button className="menu-close" onClick={() => setMobile(false)}>
            <X size={18} /> Close menu
          </button>
          <div className="workspace-label">WORKSPACE</div>
          <nav aria-label="Study tools">
            {max && <button className={"nav-item" + (page === "Max desk" ? " active" : "")}
              aria-current={page === "Max desk" ? "page" : undefined}
              onClick={() => {go("Max desk"); setMobile(false);}}><Star size={19}/>Max desk</button>}
            {nav.map(([label, Icon]) => (
              <React.Fragment key={label}>
                {label === "Study Library" && (
                  <p className="nav-group-label">Learn & practice</p>
                )}
                {label === "Planner" && (
                  <p className="nav-group-label">Plan & reflect</p>
                )}
                {label === "AI studio" && (
                  <p className="nav-group-label">Explore</p>
                )}
                <button
                  className={page === label ? "nav-item active" : "nav-item"}
                  aria-current={page === label ? "page" : undefined}
                  onClick={() => {
                    go(label);
                    setMobile(false);
                  }}
                >
                  <Icon size={19} />
                  {label}
                  {label === "Crams" && crams.wallet && (
                    <span className="cram-nav-balance">
                      {crams.wallet.balance.toLocaleString()}
                    </span>
                  )}
                </button>
              </React.Fragment>
            ))}
          </nav>
          <div className="sidebar-bottom">
            <div className="upgrade-card">
              <span className="tiny-caps">{max ? "Lernvane Max" : "Lernvane Pro"}</span>
              <h3>
                {pro ? "Your study desk" : "Practice for your next exam."}
              </h3>
              <p>
                {pro
                  ? "Your next study step and a week of focus, at a glance."
                  : "Adaptive quizzes and study plans. $5.99/mo."}
              </p>
              <button
                onClick={() => {
                  go(max ? "Max desk" : pro ? "Overview" : "Plans");
                  setMobile(false);
                }}
              >
                {pro ? "Open study desk" : "Compare plans"}
              </button>
            </div>
            <button
              className={"nav-item " + (page === "Settings" ? "active" : "")}
              onClick={() => {
                go("Settings");
                setMobile(false);
              }}
            >
              <Settings size={18} />
              Settings
            </button>
            <div className="profile">
              <div className="avatar">{displayName[0].toUpperCase()}</div>
              <div>
                <strong>{account ? displayName : demo ? s.name + " · sample" : "Your workspace"}</strong>
                <span>{planLabel}</span>
              </div>
              <button
                className="icon-button"
                aria-label={account ? "Sign out" : demo ? "Create a Lernvane account" : "Sign in with Google"}
                disabled={authBusy}
                onClick={
                  account
                    ? async () => {
                        if (!quizExit.canLeave() || !toolExit.canLeave()) return;
                        try {
                          const response = await fetch("/api/security", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "logout" }) });
                          if (!response.ok) throw Error("Could not end session.");
                          try {
                            if (readJSON("cramly:access", null)?.remote)
                              localStorage.removeItem("cramly:access");
                          } catch {
                            /* Ignore unavailable storage. */
                          }
                          await authSDK.signOut(authSDK.instance);
                          location.reload();
                          notify("Signed out.");
                        } catch {
                          notify("Could not sign out.");
                        }
                      }
                    : signIn
                }
              >
                {account ? <LogOut size={16} /> : <ArrowUpRight size={16} />}
              </button>
            </div>
          </div>
        </aside>
        {mobile && (
          <button
            className="backdrop"
            aria-label="Close menu"
            tabIndex={-1}
            onClick={() => setMobile(false)}
          />
        )}
        <div
          className={"main-shell" + (page === "Overview" ? " is-home" : "")}
          ref={mainShell}
        >
          {demo && (
            <div className="demo-banner" role="region" aria-label="Demo workspace">
              <p>
                <strong>Demo workspace.</strong> View-only sample data for {s.name}, a tenth
                grader, on the Free plan. Practice quizzes and flashcards here; create an
                account to add your own material and use Pro, Lernvane AI and cloud tools.
              </p>
              <div className="demo-banner-actions">
                <button onClick={() => go("Class pacing")}>Try Quiz Battle</button>
                <button
                  onClick={() => {
                    if (!quizExit.canLeave() || !toolExit.canLeave()) return;
                    const fresh = demoState();
                    workspace.current = { key };
                    if (saveWorkspace(workspace.current, fresh) !== "saved")
                      notify("Storage is unavailable. The demo resets when you reload.");
                    rawSet(fresh);
                    setSubject("all");
                    setDestination(undefined);
                    setPage("Overview");
                    notify("Demo reset to the original sample workspace.");
                  }}
                >
                  <RotateCcw size={15} aria-hidden="true" /> Reset demo
                </button>
                <a
                  className="primary"
                  href="/signin?signup"
                  onClick={(event) => {
                    if (!quizExit.canLeave() || !toolExit.canLeave())
                      event.preventDefault();
                  }}
                >
                  Create free account
                </a>
              </div>
            </div>
          )}
          <header className="topbar">
            <div className="row">
              <button
                className="icon-button menu-button"
                aria-label="Open menu"
                aria-expanded={mobile}
                aria-controls="workspace-navigation"
                onClick={() => setMobile(true)}
              >
                <Menu size={22} />
              </button>
              <button
                className="mobile-brand"
                aria-label="Lernvane home"
                onClick={() => go("Overview")}
              >
                <BrandMark size={24} />
                Lernvane<span>.</span>
              </button>
              <span className="crumb">
                My workspace <span>/</span> <strong>{page}</strong>
              </span>
            </div>
            <div className="top-actions">
              <span className="date-top">
                {new Date().toLocaleDateString(undefined, {
                  weekday: "short",
                  month: "short",
                  day: "numeric",
                })}
              </span>
              <button
                className="icon-button"
                aria-label="Toggle theme"
                onClick={() =>
                  set((old) => ({
                    ...old,
                    theme: old.theme === "dark" ? "light" : "dark",
                  }))
                }
              >
                <Sun size={19} />
              </button>
              <button className="plan-pill" onClick={() => go("Plans")}>
                {pro && <Compass size={15} aria-hidden="true" />}
                {planLabel}
              </button>
            </div>
          </header>
          <main id="main" tabIndex={-1}>
            <div className="page-heading">
              <div>
                <p className="eyebrow">
                  {page === "Overview"
                    ? "Today’s study plan"
                    : "Lernvane workspace"}
                </p>
                <h1>
                  {page === "Overview" ? (
                    <>
                      Good{" "}
                      {new Date().getHours() < 12
                        ? "morning"
                        : new Date().getHours() < 18
                          ? "afternoon"
                          : "evening"}
                      , {displayName}
                    </>
                  ) : page === "AI studio" ? (
                    "AI studio"
                  ) : (
                    page
                  )}
                </h1>
                <p className="subtitle">
                  {
                    (
                      {
                        Overview:
                          "Your study goal, upcoming work and cards due for review.",
                        "Study Library": "Browse lessons and practice by grade and subject.",
                        "Curriculum coach": "Study with your school’s curriculum, one week at a time.",
                        "Class pacing":
                          "See this week’s topic and race your classmates in Quiz Battle.",
                        Subjects:
                          "Organize your notes, cards and quizzes by subject.",
                        Notes:
                          "Write class notes or turn them into a study set.",
                        Flashcards:
                          "Review the cards due today or build a new deck.",
                        Quizzes:
                          "Find what’s sticking, and what needs another look.",
                        Planner:
                          "Track assignments and plan your next study session.",
                        Focus: "Set a timer and record your study time.",
                        Insights:
                          "Understand how you learn. Decide what comes next.",
                        "AI studio":
                          "Ask a question, review a draft or work from your notes.",
                        "Mistake bank":
                          "Revisit missed questions and check your understanding.",
                        Plans: "Compare Free, Pro and Max study tools.",
                        "Max desk": "Open your Max tools and early-access releases.",
                        Crams:
                          "Earn by studying, spend on your workspace or top up.",
                        Settings:
                          "Manage your study preferences, AI settings and data.",
                      } as Record<string, string>
                    )[page]
                  }
                </p>
              </div>
              {[
                "Notes",
                "Flashcards",
                "Quizzes",
                "Planner",
                "Insights",
                "Max desk",
              ].includes(page) ||
              (pro && page === "Mistake bank") ? (
                <label className="subject-filter">
                  <SlidersHorizontal size={15} />
                  <select
                    aria-label="Filter by subject"
                    value={subject}
                    onChange={(e) => {
                      setDestination(undefined);
                      setSubject(e.target.value);
                    }}
                  >
                    <option value="all">All subjects</option>
                    {s.subjects.map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.name}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}
            </div>
            {preview && !max && (
              <div className="notice">
                You’re trying Pro tools for free in this preview. This is not a
                paid subscription.
              </div>
            )}
            {selected && <p className="filter-note">Showing {selected.name}</p>}
            {(s.notes.some((n) => ["n1", "n2"].includes(n.id)) ||
              s.cards.some((c) => ["c1", "c2", "c3"].includes(c.id)) ||
              s.assignments.some((a) => ["a1", "a2", "a3"].includes(a.id))) && (
              <div className="sample-note">
                <BookOpen size={14} />
                <span>
                  Sample notes, cards and tasks are included to help you
                  explore. Replace them with your own, or clear the workspace in
                  Settings.
                </span>
              </div>
            )}
            <LazyStudyTool key={page}>
              {page !== "Focus" && (views[page] || views.Overview)}
            </LazyStudyTool>
            <div hidden={page !== "Focus"}>
              <Focus key={key} />
            </div>
          </main>
          <footer>
            Lernvane study workspace.
            <span>{ctx.saveLabel}</span>
          </footer>
          <nav className="mobile-nav" aria-label="Main navigation">
            {phoneNav.map(([destination, label, Icon]) => (
              <button
                key={destination}
                className={page === destination ? "active" : ""}
                aria-current={page === destination ? "page" : undefined}
                onClick={() => go(destination)}
              >
                <Icon size={22} aria-hidden="true" />
                <span>{label}</span>
              </button>
            ))}
            <button
              ref={menuButton}
              className={
                phoneNav.some(([destination]) => destination === page)
                  ? ""
                  : "active"
              }
              aria-label="More study tools"
              aria-expanded={mobile}
              aria-controls="workspace-navigation"
              aria-current={
                phoneNav.some(([destination]) => destination === page)
                  ? undefined
                  : "page"
              }
              onClick={() => setMobile(true)}
            >
              <MoreHorizontal size={22} aria-hidden="true" />
              <span>More</span>
            </button>
          </nav>
        </div>
      </div>
      {toast && (
        <div className="toast workspace-toast" role="status">
          {toast}
          <button aria-label="Dismiss notification" onClick={() => notify("")}>
            <X size={16} />
          </button>
        </div>
      )}
      {spec && <FormDialog spec={spec} close={() => form(null)} />}
    </Ctx.Provider>
  );
  return (
    <LazyStudyToolQuizExit.Provider value={quizExit}>
      {workspaceView}
    </LazyStudyToolQuizExit.Provider>
  );
}
function FormDialog({ spec, close }: { spec: FormSpec; close: () => void }) {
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
function subjectField(s: State, value?: string): Field {
  return {
    name: "subject",
    label: "Subject",
    value: value || s.subjects[0]?.id,
    options: s.subjects.map((x) => ({ value: x.id, label: x.name })),
  };
}
function Overview({
  openStep,
}: {
  openStep: (page: string, day?: string) => void;
}) {
  const { s, set, go, form, pro, wallet } = useApp();
  const minutes = s.sessions
    .filter((x) => x.date === today())
    .reduce((n, x) => n + x.minutes, 0);
  const tasks = s.assignments
    .filter((x) => !x.done)
    .sort((a, b) => a.due.localeCompare(b.due));
  const due = s.cards.filter((x) => isCardDue(x.due, today())).length;
  const streakDays = wallet?.streak ?? streak(s.sessions);
  const progress = Math.min(100, (minutes / s.goal) * 100);
  const recent = recentNotes(s.notes);
  return (
    <>
      <LazyMode s={s} set={set} go={go} today={today()} />
      <LazyStudyTool>
        {s.libraryUnit ? (
          <WithStudyUnits>
            {({ findStudyUnit }) => <LibraryResume unit={findStudyUnit(s.libraryUnit)} />}
          </WithStudyUnits>
        ) : <LibraryResume />}
      </LazyStudyTool>
      {pro && (
        <LazyStudyTool>
          <ProDesk state={s} open={openStep} />
        </LazyStudyTool>
      )}
      <MobileHome minutes={minutes} due={due} tasks={tasks} recent={recent} />
      <div className="overview-layout desktop-overview">
        <div className="overview-main">
          {!pro && (
            <section className="welcome-card">
              <div>
                <span className="tiny-caps">
                  <span className="focus-kicker-dot" aria-hidden="true" />
                  A little intention goes a long way
                </span>
                <h2>
                  A little focus.
                  <br />
                  <em>A lot of progress.</em>
                </h2>
                <p>
                  Clear the noise. Choose one subject, settle in, and take the
                  next small step toward your daily goal.
                </p>
                <button className="primary" onClick={() => go("Focus")}>
                  <Play size={16} aria-hidden="true" />
                  Start a focus session
                  <ArrowRight size={16} aria-hidden="true" />
                </button>
              </div>
              <FocusIllustration />
            </section>
          )}
          <div className="stat-grid">
            <div className="stat">
              <span className="stat-icon sage">
                <Clock size={18} />
              </span>
              <p>Study time today</p>
              <strong>
                {minutes}
                <small> min</small>
              </strong>
              <span>
                {Math.max(0, s.goal - minutes)} min to your daily goal
              </span>
            </div>
            <div className="stat">
              <span className="stat-icon peach">
                <Flame size={18} />
              </span>
              <p>{wallet ? "Crams streak" : "Current streak"}</p>
              <strong>
                {streakDays}
                <small> {streakDays === 1 ? "day" : "days"}</small>
              </strong>
              <span>Consecutive study days</span>
            </div>
            <div className="stat">
              <span className="stat-icon lavender">
                <Layers size={18} />
              </span>
              <p>Cards to review</p>
              <strong>
                {due}
                <small> {due === 1 ? "card" : "cards"}</small>
              </strong>
              <button className="text-link" onClick={() => go("Flashcards")}>
                Keep them fresh <ArrowUpRight size={13} />
              </button>
            </div>
          </div>
          <StudyShortcuts go={go} />
          <Section
            title="Your subjects"
            action={
              <button className="text-link" onClick={() => go("Subjects")}>
                View all <ArrowRight size={14} />
              </button>
            }
          >
            <div className="subject-grid">
              {s.subjects.slice(0, 3).map((x, i) => (
                <button
                  className={"subject-card " + x.color}
                  key={x.id}
                  onClick={() => go("Subjects")}
                >
                  <span className="subject-symbol">
                    {[<BookOpen />, <GraduationCap />, <NotebookPen />][i % 3]}
                  </span>
                  <h3>{x.name}</h3>
                  <p>
                    {countLabel(s.notes.filter((n) => n.subject === x.id).length, "note")} ·{" "}
                    {countLabel(s.cards.filter((c) => c.subject === x.id).length, "flashcard")}
                  </p>
                  <span className="subject-card-bottom">
                    {x.exam ? "Exam " + dateLabel(x.exam) : "Review your cards"}
                    <ArrowUpRight size={16} />
                  </span>
                </button>
              ))}
            </div>
            {!s.subjects.length && (
              <div className="workspace-empty">
                <span className="workspace-empty-icon">
                  <BookOpen size={24} aria-hidden="true" />
                </span>
                <h3>A home for everything you’re learning.</h3>
                <p>
                  Add your first subject. Notes, flashcards, and quizzes come next.
                </p>
                <button onClick={() => go("Subjects")}>
                  <Plus size={16} aria-hidden="true" /> Add a subject
                </button>
              </div>
            )}
          </Section>
          <Section
            title="Pick up where you left off"
            action={
              <button className="text-link" onClick={() => go("Notes")}>
                All notes <ArrowRight size={14} />
              </button>
            }
          >
            <RecentNotes notes={recent} />
            {!s.notes.length && (
              <button className="first-note" onClick={() => go("Notes")}>
                <span className="note-icon">
                  <NotebookPen size={20} aria-hidden="true" />
                </span>
                <span>
                  <strong>Start with a blank page</strong>
                  <small>Your class notes, ready for the next study session.</small>
                </span>
                <Plus size={18} aria-hidden="true" />
              </button>
            )}
          </Section>
        </div>
        <div className="overview-aside">
          <Section title="Daily study goal" action={<Target size={19} />}>
            <div
              className="goal-circle"
              style={{ "--progress": progress + "%" } as React.CSSProperties}
            >
              <svg viewBox="0 0 120 120">
                <circle cx="60" cy="60" r="51" className="ring-track" />
                <circle
                  cx="60"
                  cy="60"
                  r="51"
                  className="ring-value"
                  strokeDasharray={`${progress * 3.205} 320.5`}
                />
              </svg>
              <div>
                <strong>
                  {Math.round(progress)}
                  <small>%</small>
                </strong>
                <span>of your daily goal</span>
              </div>
            </div>
            <p className="goal-copy">
              {minutes} of {countLabel(s.goal, "minute")} completed.
            </p>
            <button
              className="wide"
              onClick={() =>
                form({
                  title: "Set your daily intention",
                  fields: [
                    {
                      name: "goal",
                      label: "Study minutes per day",
                      type: "number",
                      value: s.goal,
                      min: 1,
                      max: 1440,
                    },
                  ],
                  save: (d) => set((old) => ({ ...old, goal: Number(d.goal) })),
                })
              }
            >
              Adjust daily goal <ArrowUpRight size={14} />
            </button>
          </Section>
          <Section
            title="On your list"
            action={
              <button
                className="icon-button"
                aria-label="Open planner"
                onClick={() => go("Planner")}
              >
                <Plus size={18} />
              </button>
            }
          >
            <div className="task-list">
              {tasks.slice(0, 3).map((x) => (
                <div className="task" key={x.id}>
                  <button
                    className="check-box"
                    aria-label={"Complete " + x.title}
                    onClick={() =>
                      set((old) => ({
                        ...old,
                        assignments: old.assignments.map((a) =>
                          a.id === x.id ? { ...a, done: true } : a,
                        ),
                      }))
                    }
                  />
                  <div>
                    <strong>{x.title}</strong>
                    <p>
                      {subjectName(s, x.subject)} ·{" "}
                      <span className={x.due < today() ? "danger" : ""}>
                        {dateLabel(x.due)}
                      </span>
                    </p>
                  </div>
                </div>
              ))}
              {!tasks.length && (
                <p className="muted">All clear. Take a well-earned breath.</p>
              )}
            </div>
            <button className="text-link" onClick={() => go("Planner")}>
              Open your planner <ArrowRight size={14} />
            </button>
          </Section>
          <div className="quote">
            <Star size={20} />
            <p>
              “You don’t have to be great to start. You have to start to be
              great.”
            </p>
            <span>A LITTLE REMINDER FOR TODAY</span>
          </div>
        </div>
      </div>
    </>
  );
}

function LibraryResume({ unit }: { unit?: StudyUnit }) {
  const { go } = useApp();
  return (
    <section className="library-resume" aria-label="Study Library">
      <span className="library-resume-icon">
        <BookOpen size={20} aria-hidden="true" />
      </span>
      <div>
        <strong>
          {unit
            ? "A little more learning, right where you left off."
            : "Your next discovery starts here."}
        </strong>
        <p>
          {unit
            ? `Grade ${unit.grade} · ${unit.subject} · ${unit.title}`
            : "Explore the Study Library, one lesson at a time."}
        </p>
      </div>
      <button
        className="text-link"
        onClick={() => go("Study Library", { subject: "all", unitId: unit?.id })}
      >
        {unit ? "Resume lesson" : "Browse lessons"}
        <ArrowRight size={16} aria-hidden="true" />
      </button>
    </section>
  );
}
function RecentNotes({ notes }: { notes: Note[] }) {
  const { s, go } = useApp();
  return notes.map((n) => (
    <button
      className="note-row"
      key={n.id}
      onClick={() => go("Notes", { noteId: n.id, subject: "all" })}
    >
      <span className="note-icon">
        <NotebookPen size={20} />
      </span>
      <div>
        <strong>{n.title}</strong>
        <p>
          {subjectName(s, n.subject)} <span>·</span> Updated{" "}
          {dateLabel(n.updated)}
        </p>
      </div>
      <ArrowUpRight size={17} />
    </button>
  ));
}
function MobileHome({
  minutes,
  due,
  tasks,
  recent,
}: {
  minutes: number;
  due: number;
  tasks: State["assignments"];
  recent: Note[];
}) {
  const { s, set, go, form } = useApp();
  return (
    <div className="mobile-home">
      <section className="phone-goal" aria-labelledby="phone-goal-title">
        <div className="phone-section-head">
          <h2 id="phone-goal-title">Today’s study goal</h2>
          <button
            className="text-link"
            onClick={() =>
              form({
                title: "Set your daily goal",
                fields: [
                  {
                    name: "goal",
                    label: "Study minutes per day",
                    type: "number",
                    value: s.goal,
                    min: 1,
                    max: 1440,
                  },
                ],
                save: (data) =>
                  set((old) => ({ ...old, goal: Number(data.goal) })),
              })
            }
          >
            Edit goal
          </button>
        </div>
        <p className="phone-goal-total">
          <strong>{minutes}</strong>
          <span> / {s.goal} min</span>
        </p>
        <progress
          aria-label="Daily study goal"
          value={Math.min(minutes, s.goal)}
          max={s.goal}
        />
        <p>
          {minutes >= s.goal
            ? "Daily goal reached."
            : `${countLabel(s.goal - minutes, "minute")} to go.`}
        </p>
        <button className="primary wide" onClick={() => go("Focus")}>
          <Play size={18} aria-hidden="true" />
          Start a focus session
        </button>
      </section>
      <nav className="phone-shortcuts" aria-label="Study shortcuts">
        <button onClick={() => go("Notes")}>
          <NotebookPen size={21} aria-hidden="true" />
          <span>Write a note</span>
        </button>
        <button onClick={() => go("Flashcards")}>
          <Layers size={21} aria-hidden="true" />
          <span>
            {due
              ? `Review ${due} ${due === 1 ? "card" : "cards"}`
              : "Flashcards"}
          </span>
        </button>
        <button onClick={() => go("Quizzes")}>
          <Brain size={21} aria-hidden="true" />
          <span>Practice a quiz</span>
        </button>
        <button onClick={() => go("AI studio")}>
          <MessageCircle size={21} aria-hidden="true" />
          <span>Ask AI tutor</span>
        </button>
      </nav>
      {recent.length > 0 && (
        <section className="phone-section" aria-labelledby="phone-recent-title">
          <div className="phone-section-head">
            <h2 id="phone-recent-title">Recent notes</h2>
          </div>
          <RecentNotes notes={recent} />
        </section>
      )}
      <section className="phone-section" aria-labelledby="phone-work-title">
        <div className="phone-section-head">
          <h2 id="phone-work-title">Up next</h2>
          <button className="text-link" onClick={() => go("Planner")}>
            Planner <ChevronRight size={16} aria-hidden="true" />
          </button>
        </div>
        {tasks.length ? (
          tasks.slice(0, 3).map((task) => (
            <div className="phone-task" key={task.id}>
              <button
                className="icon-button"
                aria-label={`Complete ${task.title}`}
                onClick={() =>
                  set((old) => ({
                    ...old,
                    assignments: old.assignments.map((item) =>
                      item.id === task.id ? { ...item, done: true } : item,
                    ),
                  }))
                }
              >
                <span className="phone-check" aria-hidden="true" />
              </button>
              <div>
                <strong>{task.title}</strong>
                <p>
                  {subjectName(s, task.subject)} ·{" "}
                  <span className={task.due < today() ? "danger" : ""}>
                    {dateLabel(task.due)}
                  </span>
                </p>
              </div>
            </div>
          ))
        ) : (
          <p className="phone-empty">
            No assignments waiting. Add your next deadline in Planner.
          </p>
        )}
      </section>
      <section className="phone-section" aria-labelledby="phone-subjects-title">
        <div className="phone-section-head">
          <h2 id="phone-subjects-title">Your subjects</h2>
          <button className="text-link" onClick={() => go("Subjects")}>
            View all <ChevronRight size={16} aria-hidden="true" />
          </button>
        </div>
        {s.subjects.length ? (
          s.subjects.slice(0, 3).map((subject) => (
            <button
              className="phone-subject"
              key={subject.id}
              onClick={() => go("Subjects")}
            >
              <span className={"phone-subject-icon " + subject.color}>
                <BookOpen size={20} aria-hidden="true" />
              </span>
              <span>
                <strong>{subject.name}</strong>
                <small>
                  {countLabel(s.notes.filter((note) => note.subject === subject.id).length, "note")} ·{" "}
                  {countLabel(s.cards.filter((card) => card.subject === subject.id).length, "card")}
                </small>
              </span>
              <ChevronRight size={18} aria-hidden="true" />
            </button>
          ))
        ) : (
          <button className="wide" onClick={() => go("Subjects")}>
            <Plus size={18} aria-hidden="true" />
            Add your first subject
          </button>
        )}
      </section>
    </div>
  );
}
function confirmEdit(notify: (m: string) => void, message: string) {
  if (isDemoLink()) {
    notify(demoReadOnlyMessage);
    return false;
  }
  return confirm(message);
}
function Subjects() {
  const { s, set, pro, form, notify, demo } = useApp();
  function edit(sub?: Subject) {
    if (demo) return notify(demoReadOnlyMessage);
    if (!sub && !pro && s.subjects.length >= 5) {
      notify(
        "Free includes up to 5 subjects. Explore Pro for unlimited subjects.",
      );
      return;
    }
    form({
      title: sub ? "Edit subject" : "A new subject",
      fields: [
        { name: "name", label: "Subject name", value: sub?.name },
        {
          name: "color",
          label: "Color",
          value: sub?.color || colors[s.subjects.length % colors.length],
          options: colors.map((x) => ({ value: x, label: x })),
        },
        {
          name: "exam",
          label: "Exam date (optional)",
          type: "date",
          required: false,
          value: sub?.exam,
        },
      ],
      save: (d) =>
        set((old) => ({
          ...old,
          subjects: sub
            ? old.subjects.map((x) => (x.id === sub.id ? { ...x, ...d } : x))
            : [
                ...old.subjects,
                { id: uid(), name: d.name, color: d.color, exam: d.exam },
              ],
        })),
    });
  }
  return (
    <>
      <div className="toolbar">
        <p className="muted">
          {countLabel(s.subjects.length, "subject")} ·{" "}
          {pro ? "unlimited with Pro" : "5 allowed on Free"}
        </p>
        <button className="primary" onClick={() => edit()}>
          <Plus size={16} />
          New subject
        </button>
      </div>
      <div className="subject-grid large">
        {s.subjects.map((x) => (
          <article className={"subject-card " + x.color} key={x.id}>
            <BookOpen size={24} />
            <h2>{x.name}</h2>
            <p>
              {countLabel(s.notes.filter((n) => n.subject === x.id).length, "note")} ·{" "}
              {countLabel(s.cards.filter((n) => n.subject === x.id).length, "card")} ·{" "}
              {countLabel(s.quizzes.filter((n) => n.subject === x.id).length, "quiz", "quizzes")}
            </p>
            <p>{x.exam ? "Exam: " + dateLabel(x.exam) : "No exam scheduled"}</p>
            <div className="row">
              <button onClick={() => edit(x)}>Edit subject</button>
              <button
                className="icon-button"
                aria-label={"Delete " + x.name}
                onClick={() => {
                  if (
                    confirmEdit(
                      notify,
                      "Delete " +
                        x.name +
                        " and its notes, cards, quizzes, grades, assignments, review packets and progress?",
                    )
                  )
                    set((old) => ({
                      ...old,
                      subjects: old.subjects.filter((a) => a.id !== x.id),
                      reviewPackets: old.reviewPackets?.filter((p) => p.subject !== x.id),
                      notes: old.notes.filter((a) => a.subject !== x.id),
                      cards: old.cards.filter((a) => a.subject !== x.id),
                      quizzes: old.quizzes.filter((a) => a.subject !== x.id),
                      attempts: old.attempts.filter((a) => a.subject !== x.id),
                      grades: old.grades.filter((a) => a.subject !== x.id),
                      assignments: old.assignments.filter(
                        (a) => a.subject !== x.id,
                      ),
                      mistakes: old.mistakes.filter((a) => a.subject !== x.id),
                      plans: old.plans.filter((a) => a.subject !== x.id),
                      guides: old.guides.filter((a) => a.subject !== x.id),
                    }));
                }}
              >
                <Trash2 size={16} />
              </button>
            </div>
          </article>
        ))}
      </div>
      {!s.subjects.length && (
        <Empty
          title="What are you learning?"
          description="Create your first subject to begin."
        />
      )}
    </>
  );
}
function ClozeFromNote({
  editor,
  subjectId,
}: {
  editor: React.RefObject<HTMLTextAreaElement>;
  subjectId: string;
}) {
  const { set, notify, s } = useApp();
  const [draft, setDraft] = useState<ReturnType<typeof blankSelection>>(null);
  function prepare() {
    const el = editor.current;
    if (!el) return;
    const selection = blankSelection(
      el.value,
      el.selectionStart,
      el.selectionEnd,
    );
    if (!selection) {
      notify(
        "Select the words to hide, leaving some context on the same line of your note.",
      );
      el.focus();
      return;
    }
    setDraft(selection);
  }
  return (
    <>
      <button
        onClick={prepare}
        title="Select the words to hide in your note first"
      >
        Make fill-in card
      </button>
      {draft && (
        <FormDialog
          close={() => setDraft(null)}
          spec={{
            title: "Make a fill-in-the-blank card",
            description:
              "Check the question and answer before adding this card to " +
              subjectName(s, subjectId) +
              ". Your note stays unchanged.",
            fields: [
              {
                name: "front",
                label: "Question",
                type: "textarea",
                value: draft.front,
              },
              {
                name: "back",
                label: "Answer",
                type: "textarea",
                value: draft.back,
              },
            ],
            save: (d) =>
              new Promise<string | void>((resolve) => {
                const card = {
                  id: uid(),
                  subject: subjectId,
                  front: d.front.trim(),
                  back: d.back.trim(),
                  due: today(),
                  interval: 0,
                  reviews: 0,
                };
                set((old) => {
                  const result = addClozeCard(old, card);
                  resolve(result.error);
                  return result.state;
                });
              }),
          }}
        />
      )}
    </>
  );
}
function Notes({ initialId }: { initialId: string }) {
  const {
    addNoteFile,
    s,
    saveLabel,
    set,
    subject,
    setSubject,
    form,
    pro,
    notify,
    makeSet,
    runAI,
    settings,
  } = useApp();
  const [selected, select] = useState(initialId);
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState("");
  const [editing, setEditing] = useState(false);
  const [removed, setRemoved] = useState<RemovedNote | null>(null);
  const bodyEditor = useRef<HTMLTextAreaElement>(null);
  const { matches: notes, note } = noteSearch(s.notes, subject, search, selected, editing);
  async function deleteNote() {
    if (
      !note ||
      !confirmEdit(notify, "Delete this note? You can undo your last deletion until you leave Notes.")
    ) return;
    const deleted = await new Promise<RemovedNote | null>((resolve) => {
      set((current) => {
        const result = removeNote(current, note.id);
        resolve(result.removed);
        return result.state;
      });
    });
    if (deleted) setRemoved(deleted);
  }
  async function undoDelete() {
    if (!removed) return;
    const error = await new Promise<string | null>((resolve) => {
      set((current) => {
        const result = undoNoteDeletion(current, removed);
        resolve(result.error);
        return result.state;
      });
    });
    setRemoved(null);
    if (error) return notify(error);
    if (subject !== "all" && subject !== removed.note.subject) setSubject("all");
    select(removed.note.id);
    setSearch("");
    setEditing(false);
  }
  function edit(field: "title" | "body", value: string) {
    if (!note) return;
    select(note.id);
    setEditing(true);
    set((old) => ({
      ...old,
      notes: old.notes.map((n) =>
        n.id === note.id
          ? { ...n, [field]: value, updated: today(), editedAt: Date.now() }
          : n,
      ),
    }));
  }
  function create() {
    const needsSubject = !s.subjects.length;
    form({
      title: "A fresh page",
      description: needsSubject
        ? "Name your first subject here, or keep General study. Both are saved together."
        : undefined,
      fields: [
        { name: "title", label: "Note title" },
        needsSubject
          ? {
              name: "firstSubject",
              label: "First subject",
              value: "General study",
            }
          : subjectField(s, subject === "all" ? undefined : subject),
      ],
      save: async (d) => {
        const title = d.title.trim();
        if (!title) return "Give your note a title.";
        const name = d.firstSubject?.trim() || "General study";
        const firstSubject = {
          id: uid(),
          name,
          color: colors[0],
          exam: "",
        };
        const id = uid();
        const error = await new Promise<string | void>((resolve) => {
          set((old) => {
            const existing = old.subjects.find((x) =>
              needsSubject
                ? x.name.toLowerCase() === name.toLowerCase()
                : x.id === d.subject,
            );
            if (!existing && !needsSubject) {
              resolve(
                "This subject was removed. Reopen New note to choose another.",
              );
              return old;
            }
            if (!existing && !pro && old.subjects.length >= 5) {
              resolve(
                "Free includes 5 subjects. Enter the name of an existing subject.",
              );
              return old;
            }
            const home = existing ?? firstSubject;
            resolve();
            return {
              ...old,
              subjects: existing ? old.subjects : [...old.subjects, home],
              notes: [
                ...old.notes,
                {
                  id,
                  title,
                  subject: home.id,
                  body: "",
                  updated: today(),
                  editedAt: Date.now(),
                },
              ],
            };
          });
        });
        if (error) return error;
        if (subject !== "all" && subject !== d.subject) setSubject("all");
        setSearch("");
        select(id);
      },
    });
  }
  async function ai(kind: string) {
    if (!note?.body.trim()) {
      notify("Write or upload some notes first.");
      return;
    }
    if (kind !== "quiz" && !pro) {
      notify("This tool is in Pro.");
      return;
    }
    setBusy(kind);
    try {
      if (kind === "quiz")
        await makeSet(note.body, note.subject, note.title, false, note.id);
      else {
        const result = await runAI(kind, note.body, "");
        const guide = {
          id: uid(),
          subject: note.subject,
          title:
            (kind === "summary" ? "Summary: " : "Study guide: ") + note.title,
          body: result,
          updated: today(),
        };
        set((old) => ({ ...old, guides: [...old.guides, guide] }));
        notify("Saved to Study guides in AI studio.");
      }
    } catch (e) {
      notify((e as Error).message);
    } finally {
      setBusy("");
    }
  }
  async function upload(file?: File) {
    if (!file) return;
    if (!note) {
      notify("Create a note first.");
      return;
    }
    setBusy("upload");
    try {
      if (/\.pdf$/i.test(file.name) && !pro) throw Error("PDF and textbook upload requires Pro.");
      const body = await readStudyFile(file);
      addNoteFile(note.id, body);
    } catch (e) {
      notify((e as Error).message);
    } finally {
      setBusy("");
    }
  }
  return (
    <>
      <div className="toolbar">
        <label className="search">
          <Search size={17} />
          <input
            aria-label="Search notes"
            placeholder="Find a thought…"
            value={search}
            onChange={(e) => {
              setEditing(false);
              setSearch(e.target.value);
            }}
          />
        </label>
        <button className="primary" onClick={create}>
          <Plus size={16} />
          New note
        </button>
      </div>
      {removed && (
        <div className="notice row wrap">
          <span role="status">Note deleted.</span>
          <button onClick={undoDelete}>Undo delete</button>
          <button onClick={() => setRemoved(null)}>Dismiss</button>
        </div>
      )}
      <div className="notes-layout">
        <div className="note-list">
          {notes.map((n) => (
            <button
              key={n.id}
              className={
                note?.id === n.id ? "note-list-item selected" : "note-list-item"
              }
              onClick={() => select(n.id)}
            >
              <Tag color={s.subjects.find((x) => x.id === n.subject)?.color}>
                {subjectName(s, n.subject)}
              </Tag>
              <h3>{n.title}</h3>
              <p>
                {n.body.slice(0, 90) ||
                  "A fresh page, ready for your thoughts."}
              </p>
              <small>{dateLabel(n.updated)}</small>
            </button>
          ))}
          {!notes.length && <p className="muted">No notes found.</p>}
        </div>
        {note ? (
          <section className="note-editor panel">
            <div className="section-head">
              <Tag color={s.subjects.find((x) => x.id === note.subject)?.color}>
                {subjectName(s, note.subject)}
              </Tag>
              <span className="muted small" role="status">
                {saveLabel}
              </span>
            </div>
            <input
              className="note-title"
              aria-label="Note title"
              value={note.title}
              onChange={(e) => edit("title", e.target.value)}
            />
            {pro && (
              <LazyStudyTool key={note.id}>
                <PhotoStudy
                  key={note.id}
                  provider={settings.provider === "offline" ? null : settingsLabel(settings)}
                  generate={(text) => makeSet(text, note.subject, note.title)}
                />
              </LazyStudyTool>
            )}
            <textarea
              ref={bodyEditor}
              className="note-body"
              aria-label="Note content"
              placeholder="Start with what you know. The rest will follow."
              value={note.body}
              onChange={(e) => edit("body", e.target.value)}
            />
            <div className="note-tools">
              {pro && <FocusReader key={note.id} note={note} />}
              {pro && <ClozeFromNote key={"cloze:" + note.id} editor={bodyEditor} subjectId={note.subject} />}
              <label className="button">
                <Upload size={15} />
                {busy === "upload" ? "Reading…" : "Import file"}
                <input
                  type="file"
                  hidden
                  accept=".txt,.md,.pdf"
                  disabled={!!busy}
                  onChange={(e) => {
                    upload(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
              </label>
              <button disabled={!!busy} onClick={() => ai("quiz")}>
                <Layers size={15} />
                {busy === "quiz" ? "Creating…" : "Make study set"}
              </button>
              <button disabled={!!busy} onClick={() => ai("summary")}>
                {!pro && <Lock size={13} />}Summarize
              </button>
              <button disabled={!!busy} onClick={() => ai("guide")}>
                {!pro && <Lock size={13} />}Study guide
              </button>
              <button
                className="icon-button"
                aria-label="Export note"
                onClick={() =>
                  pro
                    ? downloadNote(note)
                    : notify("Exporting notes requires Pro.")
                }
              >
                <Download size={16} />
              </button>
              <button
                className="icon-button danger"
                aria-label="Delete note"
                onClick={deleteNote}
              >
                <Trash2 size={16} />
              </button>
            </div>
            <p className="muted small">
              {note.body.length.toLocaleString()} {countNoun(note.body.length, "character")} ·{" "}
              {settings.provider === "offline"
                ? "Local generation keeps your notes on this device."
                : "Lernvane AI can send up to 60,000 characters to an external AI service."}
            </p>
          </section>
        ) : (
          <Empty
            title="A space for your ideas"
            description="Create a note or change your search to get started."
            action={<button onClick={create}>New note</button>}
          />
        )}
      </div>
    </>
  );
}
function settingsLabel(settings: AISettings) {
  return settings.provider === "offline" ? "Local" : "Lernvane AI";
}
function TypingIndicator({ label = "Lernvane is typing" }: { label?: string }) {
  return (
    <div
      className="chat-message assistant typing-indicator"
      role="status"
      aria-label={label}
    >
      <strong aria-hidden="true">Lernvane</strong>
      <span className="typing-dots" aria-hidden="true">
        <span />
        <span />
        <span />
      </span>
    </div>
  );
}
function Studio() {
  const {
    s,
    set,
    subject,
    pro,
    max,
    notify,
    runAI,
    makeSet,
    remainingAI,
    settings,
    demo,
  } = useApp();
  const [tool, setTool] = useState<StudioTool>("tutor");
  const [noteId, setNoteId] = useState("");
  const [message, setMessage] = useState("");
  const [hintMode, setHintMode] = useState(false);
  const [output, setOutput] = useState("");
  const [writingError, setWritingError] = useState<{ tool: string; message: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [chat, setChat] = useState<{ role: string; text: string }[]>([]);
  const chatLog = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (chatLog.current)
      chatLog.current.scrollTop = chatLog.current.scrollHeight;
  }, [busy, chat, tool]);
  const notes = s.notes.filter(
    (n) => subject === "all" || n.subject === subject,
  );
  const note = notes.find((n) => n.id === noteId) || notes[0];
  const weak = mastery(s.attempts)
    .filter((t) => t.value < 70)
    .map((t) => t.topic);
  const tools = [
    ["tutor", "AI tutor", MessageCircle],
    ["guide", "Study guides", BookOpen],
    ["summary", "Summarize notes", NotebookPen],
    ["essay", "Essay reviewer", GraduationCap],
    ["practice", "Personalized practice", Brain],
  ] as const;
  async function run() {
    if (busy) return;
    if (!pro && tool !== "tutor") {
      notify("This tool requires Pro.");
      return;
    }
    if (["guide", "summary", "practice"].includes(tool) && !note?.body.trim()) {
      notify("Select a note with study material first.");
      return;
    }
    if (["tutor", "essay"].includes(tool) && !message.trim()) {
      notify(
        tool === "essay"
          ? "Paste your essay to review."
          : "Ask a question to begin.",
      );
      return;
    }
    setBusy(true);
    setOutput("");
    setWritingError(null);
    try {
      if (tool === "practice") {
        await makeSet(note!.body, note!.subject, note!.title, true, note!.id);
      } else {
        const request = studioRequest(
          tool, note?.body || "", message, chat, hintMode, pro ? weak : [],
        );
        const answer = await runAI(
          request.kind, request.context, request.message,
        );
        if (tool === "tutor") {
          setChat((c) => [
            ...c,
            { role: "You", text: message },
            { role: "Lernvane", text: answer },
          ]);
          setMessage("");
        } else {
          setOutput(answer);
          if (tool === "guide" || tool === "summary")
            set((old) => ({
              ...old,
              guides: [
                ...old.guides,
                {
                  id: uid(),
                  subject: note!.subject,
                  title:
                    (tool === "summary" ? "Summary: " : "Study guide: ") +
                    note!.title,
                  body: answer,
                  updated: today(),
                },
              ],
            }));
        }
      }
    } catch (e) {
      if (tool === "guide" || tool === "essay")
        setWritingError({ tool, message: (e as Error).message });
      else notify((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const allowance = settings.provider === "cloud"
    ? remainingAI(tool === "practice" ? "quiz" : tool)
    : undefined;
  return (
    <>
      <div className="studio-tools">
        {tools.map(([id, label, Icon]) => (
          <button
            key={id}
            className={tool === id ? "selected" : ""}
            onClick={() => {
              setTool(id);
              setOutput("");
            }}
          >
            <Icon size={19} />
            {label}
            {id !== "tutor" && !pro && <Lock size={13} />}
          </button>
        ))}
      </div>
      <div className="studio-layout">
        <Section
          title={tools.find((t) => t[0] === tool)?.[1] || "AI tutor"}
          action={
            <Tag color="lavender">
              {pro
                ? "Advanced tools"
                : `${AI_LIMITS.free.tutor} messages / day`}
            </Tag>
          }
        >
          {tool === "tutor" || pro ? (
            <>
              <label className="field">
                Study context
                <select
                  value={note?.id || ""}
                  onChange={(e) => setNoteId(e.target.value)}
                >
                  <option value="" disabled>
                    Choose a note
                  </option>
                  {notes.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.title}
                    </option>
                  ))}
                </select>
              </label>
              {!demo && settings.provider === "cloud" ? (
                <StudioPrivacyNotice />
              ) : (
                <p className="muted small">
                  {demo
                    ? "Create a free account to use Lernvane AI tools."
                    : "Turn on Lernvane AI in Settings to use this tool."}
                </p>
              )}
              {tool === "tutor" && (
                <div className="chat-log" aria-live="polite" ref={chatLog}>
                  {!chat.length && !busy && (
                    <div className="tutor-welcome">
                      <span className="tutor-icon">
                        <MessageCircle size={25} />
                      </span>
                      <h2>What do you want to understand?</h2>
                      <p>
                        Ask for a clearer explanation, a worked example, or a
                        hint to help you get unstuck.
                      </p>
                      <div className="row wrap center">
                        {[
                          "Explain the key ideas simply",
                          "Test my understanding",
                          "Walk me through an example",
                        ].map((t) => (
                          <button key={t} onClick={() => setMessage(t)}>
                            {t}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  {chat.map((c, i) => (
                    <div
                      key={i}
                      className={
                        "chat-message " +
                        (c.role === "You" ? "user" : "assistant")
                      }
                    >
                      <strong>{c.role}</strong>
                      {c.role === "You" ? (
                        <p>{c.text}</p>
                      ) : (
                        <AnswerMarkdown>{c.text}</AnswerMarkdown>
                      )}
                    </div>
                  ))}
                  {busy && <TypingIndicator />}
                </div>
              )}
              {tool === "practice" && (
                <div className="answer-block">
                  <h3>Practice that meets you where you are.</h3>
                  <p>
                    Your recent scores set foundational, standard or advanced
                    difficulty. Topics under 70% receive extra attention.
                  </p>
                  <p>
                    {weak.length
                      ? "Topics to revisit: " + weak.join(", ")
                      : "Complete a quiz to identify weak topics, or start with standard practice."}
                  </p>
                </div>
              )}
              {(tool === "tutor" || tool === "essay") && (
                <label className="field">
                  {tool === "essay"
                    ? "Your essay"
                    : "What are you working through?"}
                  <textarea
                    rows={tool === "essay" ? 12 : 3}
                    value={message}
                    maxLength={12000}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder={
                      tool === "essay"
                        ? "Paste your draft here…"
                        : "Ask about a concept or paste a question…"
                    }
                  />
                </label>
              )}
              {tool === "tutor" && (
                <label className="row studio-hint-mode">
                  <input
                    type="checkbox"
                    checked={hintMode}
                    disabled={busy}
                    onChange={(e) => setHintMode(e.target.checked)}
                  />
                  Hint mode
                </label>
              )}
              <div className="toolbar">
                <span className="muted small">
                  {allowance === null ? "No fixed daily cap" : allowance !== undefined
                    ? `${countLabel(allowance, tool === "tutor" ? "message" : "request")} left today`
                    : ""}
                </span>
                <button className="primary" disabled={busy} onClick={run}>
                  <MessageCircle size={16} />
                  {tool === "tutor"
                    ? "Send message"
                    : tool === "practice"
                      ? "Create practice"
                      : tool === "essay"
                        ? "Review essay"
                        : tool === "summary"
                          ? "Summarize note"
                          : "Create study guide"}
                </button>
              </div>
              {output && (
                <div className="ai-output" aria-live="polite">
                  <AnswerMarkdown>{output}</AnswerMarkdown>
                </div>
              )}
              {writingError?.tool === tool && (
                <p className="notice small" role="alert">{writingError.message}</p>
              )}
              {busy && tool !== "tutor" && (
                <TypingIndicator label="Lernvane is preparing your response" />
              )}
            </>
          ) : (
            <ProGate title="Study guides and review tools with Pro">
              <span />
            </ProGate>
          )}
        </Section>
        <div>
          <Section title="Using AI with your notes">
            <div className="tip">
              <NotebookPen size={20} />
              <p>
                <strong>Start with your own notes.</strong> The best answers
                begin with your class material.
              </p>
            </div>
            <div className="tip">
              <MessageCircle size={20} />
              <p>
                <strong>Ask a follow-up.</strong> Tell your tutor what’s still
                unclear.
              </p>
            </div>
            <div className="tip">
              <Check size={20} />
              <p>
                <strong>Stay curious.</strong> AI can be wrong. Your sources
                come first.
              </p>
            </div>
          </Section>
          <div className="notice small">
            {max ? "Max has no fixed daily AI cap. Shared capacity and burst limits apply."
              : pro ? "Pro: 10 study sets, 30 tutor messages, and 5 writing requests per day."
              : "Free: 3 study sets and 10 tutor messages per day. Guests share one Free allowance."}
            {" "}Daily allowances reset at midnight UTC. Local generation uses no allowance.
          </div>
        </div>
      </div>
      <Section
        title="Your study guides"
        action={<Tag color="lavender">Pro</Tag>}
      >
        <ProGate>
          {s.guides
            .filter((g) => subject === "all" || g.subject === subject)
            .map((g) => (
              <details className="guide" key={g.id}>
                <summary>
                  {g.title}
                  <span>
                    {subjectName(s, g.subject)} · {dateLabel(g.updated)}
                  </span>
                </summary>
                <div className="ai-output">
                  <AnswerMarkdown>{g.body}</AnswerMarkdown>
                </div>
                <div className="row">
                  <button onClick={() => downloadNote(g)}>
                    <Download size={15} />
                    Export guide
                  </button>
                  <button
                    className="icon-button"
                    aria-label={"Delete " + g.title}
                    onClick={() =>
                      set((old) => ({
                        ...old,
                        guides: old.guides.filter((x) => x.id !== g.id),
                      }))
                    }
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </details>
            ))}
          {!s.guides.length && (
            <p className="muted">
              Your generated guides and summaries will be saved here.
            </p>
          )}
        </ProGate>
      </Section>
    </>
  );
}
const freeFeatures = [
  "Dashboard and study overview",
  "Up to 5 subjects",
  "Notes editor",
  "Basic flashcards (up to 100)",
  "Manual quiz creation",
  "3 AI study sets per day",
  `Basic AI tutor (${AI_LIMITS.free.tutor} messages/day)`,
  "Pomodoro timer",
  "Daily study goals and streaks",
  "Calendar, planner and assignments",
  "Grade calculator and progress tracking",
  "Light and dark themes",
  "Mistake bank",
  "Graded test photo import with targeted practice",
];
const proFeatures = [
  "Unlimited subjects and flashcards",
  "10 AI study sets per day",
  `Advanced AI tutor (${AI_LIMITS.pro.tutor} messages/day)`,
  "PDF and textbook uploads",
  "Worksheet photos to flashcards and quizzes",
  "5 AI summaries, guides, and essay reviews combined per day",
  "Personalized practice questions",
  "Adaptive quiz difficulty",
  "Advanced spaced repetition",
  "Recall rounds for missed questions",
  "Exam simulator",
  "Detailed learning analytics",
  "Topic mastery and knowledge maps",
  "Grade predictions",
  "Automatic revision scheduling",
  "Custom study plans",
  "Export notes, guides and flashcards",
  "Priority in-browser AI queue",
];
function Plans({
  access,
  setAccess,
  billingEnabled,
  maxCheckout,
  managed,
  billingLoading,
  billingError,
  refreshBilling,
  signedIn,
  startBilling,
  cancelBilling,
  cancelScheduled,
  codeExpiresAt,
  maxCodeExpiresAt,
  maxCodeToken,
  setMaxCodeExpiresAt,
  removeCodeAccess,
}: {
  access: any;
  setAccess: (v: any) => void;
  billingEnabled: boolean;
  maxCheckout: boolean;
  managed: boolean;
  signedIn: boolean;
  billingLoading: boolean;
  billingError?: string;
  refreshBilling: () => void;
  startBilling: (plan: "max" | "pro") => Promise<void>;
  cancelBilling: () => Promise<void>;
  cancelScheduled: boolean;
  codeExpiresAt: number | null;
  maxCodeExpiresAt: number | null;
  maxCodeToken: () => Promise<string>;
  setMaxCodeExpiresAt: (expiresAt: number) => void;
  removeCodeAccess: () => Promise<void>;
}) {
  const { pro, max, preview, setPreview, notify, go } = useApp();
  const codeStatus = proAccessCodeStatus({ codeExpiresAt, managed, billingLoading, billingError });
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (isTrialLink()) recordTrialVisit(); }, []);
  async function bill(plan: "max" | "pro") {
    setBusy(true);
    try { await startBilling(plan); }
    catch (e) { notify((e as Error).message); }
    finally { setBusy(false); }
  }
  const [canceled, setCanceled] = useState(false);
  async function cancel() {
    setBusy(true);
    try {
      await cancelBilling();
      setCanceled(true);
    } catch (error) {
      notify((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function removeAccess() {
    setBusy(true);
    try {
      await removeCodeAccess();
      notify("Access-code Pro removed from this browser.");
    } catch (error) {
      notify((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function unlock(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const isMaxCode = code.trim().startsWith("LERNVANE-MAX-");
      if (!isMaxCode && isPro(access))
        throw Error("Pro is already active. Keep your code for renewal.");
      if (!isMaxCode && !/^(?:LERNVANE|CRAMLY)-PRO-/.test(code.trim()))
        throw Error("Enter a Pro or Max unlock code from the site owner.");
      const result = await securityRequest("redeem", { code: code.trim() }, isMaxCode ? await maxCodeToken() : undefined);
      setCode("");
      if (result.plan === "max") {
        setMaxCodeExpiresAt(result.expiresAt);
        notify(`Max unlocked for ${countLabel(result.days, "day")} on your Lernvane account.`);
        return;
      }
      setAccess(result.access);
      try {
        localStorage.setItem("cramly:access", JSON.stringify(result.access));
      } catch {
        /* The server cookie restores this grant on reload. */
      }
      notify(`Pro unlocked for ${countLabel(result.days, "day")} on this browser.`);
    } catch (e) {
      notify((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      {isTrialLink() && <section id="pricing" className="panel"><h2>Try Pro or Max free for 7 days</h2><p>Choose your first subscription below. Card required. Cancel in Plans before the trial ends to avoid a charge.</p></section>}
      {billingError && (
        <Section title="Subscription status unavailable">
          <p role="status">{billingError}</p>
          <button type="button" onClick={refreshBilling}>Retry subscription check</button>
        </Section>
      )}
      {managed && (
        <Section title="Your subscription">
          {cancelScheduled || canceled ? (
            <p role="status">Auto-renewal is off. Your subscription ends at the end of this billing period.</p>
          ) : (
            <>
              <p>Cancel anytime and keep access through the end of this billing period.</p>
              <button
                type="button"
                className="cancel-subscription"
                onClick={cancel}
                disabled={busy || billingLoading}
              >
                Cancel subscription
              </button>
            </>
          )}
        </Section>
      )}
      {codeExpiresAt !== null && (
        <Section title="Pro access code">
          <p>This code unlocks Pro in this browser only. It is separate from a Stripe subscription.</p>
          <button
            type="button"
            className="cancel-subscription"
            disabled={busy}
            onClick={removeAccess}
          >
            Remove Pro access
          </button>
        </Section>
      )}
      <div className="pricing-intro">
        <span className="tiny-caps">Free · Pro · Max</span>
        <h2>
          Your study tools,
          <br />
          <em>at your own pace.</em>
        </h2>
        <p>Start with the essentials, add guided practice, or study without daily AI caps.</p>
      </div>
      <div className="pricing-grid max-plans">
        <section className="pricing-card">
          <Tag>Free forever</Tag>
          <h2>Free</h2>
          <div className="price">
            $0<span>/ forever</span>
          </div>
          <p>Everything needed to study and stay organized.</p>
          <button
            type="button"
            className="wide"
            onClick={() => {
              if (preview) setPreview(false);
              go("Overview");
            }}
          >
            {preview ? "End Pro preview" : "Open workspace"}
          </button>
          <ul>
            {freeFeatures.map((f) => (
              <li key={f}>
                <Check size={15} />
                {f}
              </li>
            ))}
          </ul>
        </section>
        <section className="pricing-card pro-price">
          <Tag color="peach">A more personal way to learn</Tag>
          <h2>Lernvane Pro</h2>
          {codeStatus && <p className="small">Stripe Pro subscription pricing</p>}
          <div className="price">
            $5.99<span>/ month</span>
          </div>
          <p>
            Upgrade for a higher daily AI allowance, even if you’ve used all your
            Free credits today.
          </p>
          <button
            className="primary wide"
            disabled={
              !billingEnabled || busy || billingLoading || !!billingError || (!managed && pro)
            }
            onClick={() => bill("pro")}
          >
            {managed
              ? "Manage subscription"
              : pro
                ? preview && !codeStatus
                  ? "Trying Pro tools"
                  : "Pro active"
                : !billingEnabled
                  ? "Subscriptions coming soon"
                  : billingLoading
                    ? "Checking subscription…"
                    : billingError ? "Subscription status unavailable" : signedIn
                      ? "Subscribe with Stripe"
                      : "Sign in to subscribe"}
          </button>
          {codeStatus ? (
            <>
              <p className="muted small">{codeStatus}</p>
              {billingEnabled && isTrialLink() && (
                <p className="muted small">New Stripe Pro subscriptions start with 7 days free, then $5.99/month. Card required.</p>
              )}
            </>
          ) : (
            <p className="muted small">
              {billingError ||
                (billingEnabled
                  ? (isTrialLink() ? "First subscription: 7 days free, then $5.99/month. Card required. Cancel in Plans before the trial ends to avoid a charge." : "$5.99 billed monthly starting at checkout. Cancel in Plans.")
                  : "You can still activate Pro with a code from the site owner.")}
            </p>
          )}
          <strong>Everything in Free, plus:</strong>
          <ul>
            {proFeatures.map((f) => (
              <li key={f}>
                <Check size={15} />
                {f}
              </li>
            ))}
          </ul>
        </section>
        <section className="pricing-card max-price">
          <span className="tiny-caps">Black &amp; gold edition</span>
          <h2>Lernvane Max</h2>
          <div className="price">$11.99<span>/ month</span></div>
          <p>Keep asking, keep practicing. Your tutor and quizzes have no daily Lernvane cap.</p>
          <button className="primary wide" onClick={() => bill("max")}
            disabled={busy || billingLoading || !!billingError || !billingEnabled || (!maxCheckout && !max) || (!managed && maxCodeExpiresAt !== null)}>
            {!managed && maxCodeExpiresAt !== null ? "Max active via access code" : !billingEnabled || (!maxCheckout && !max) ? "Max checkout unavailable" : billingLoading ? "Checking subscription…" : billingError ? "Subscription status unavailable" : managed ? max ? "Manage Max subscription" : "Change plan in Stripe" : signedIn ? "Subscribe to Max" : "Sign in for Max"}
          </button>
          <p className="small">{isTrialLink() ? "First subscription: 7 days free, then $11.99/month. Card required. Cancel in Plans before the trial ends to avoid a charge." : "$11.99 billed monthly starting at checkout. Cancel in Plans."}</p>
          <strong>Everything in Pro, plus:</strong>
          <ul>{["No fixed daily AI cap", "Double crams on study rewards", "Black and gold Max desk and badge", "Early access to new Max tools", "Priority support from the Lernvane owner"].map(f => <li key={f}><Check size={15}/>{f}</li>)}</ul>
        </section>
      </div>
      <div className="grid-two">
        <Section title="Already have an access code?">
          <form onSubmit={unlock}>
            <label className="field">
              Your Lernvane code
              <input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="LERNVANE-…"
                autoComplete="off"
                autoCapitalize="characters"
                required
              />
            </label>
            <button className="primary" disabled={busy}>
              {busy ? "Checking…" : "Redeem access code"}
            </button>
          </form>
          {maxCodeExpiresAt !== null && (
            <p className="muted">Max access code active on this account until {new Date(maxCodeExpiresAt).toLocaleString()}.</p>
          )}
          {codeExpiresAt !== null && (
            <p className="muted">
              Active until {new Date(codeExpiresAt).toLocaleDateString()} on
              this browser.
            </p>
          )}
        </Section>
        <Section title="A note about this version">
          <p className="muted">
            Your workspace is stored in this browser. Stripe subscriptions follow your Lernvane account across devices. A Pro access code only unlocks the browser where you redeem it. Shared AI capacity and burst limits apply to every plan.
          </p>
          <p className="muted small">
            You can redeem the same code in another browser before its activation deadline. Max codes can only be redeemed once and follow the account that redeems them. The Pro preview is local to this browser.
          </p>
          {import.meta.env.VITE_ENABLE_PRO_PREVIEW === "true" && (
            <button
              onClick={() => {
                setPreview(!preview);
                notify(
                  preview
                    ? "Back to Free. Extra content is retained."
                    : "Pro preview enabled. No purchase or payment required.",
                );
              }}
            >
              {preview ? "End Pro preview" : "Try Pro tools in this preview"}
              <ArrowRight size={16} />
            </button>
          )}
          <p className="muted small">
            Cloud tools depend on provider availability and their own limits.
            Priority applies to this browser’s queue, not the provider’s
            infrastructure.
          </p>
        </Section>
      </div>
    </>
  );
}
function Preferences({
  uid,
  clearWorkspace,
  restoreBackup,
}: {
  uid: string;
  clearWorkspace: () => void;
  restoreBackup: (next: State) => void;
}) {
  const { s, set, settings, setSettings, form, notify, pro, demo } = useApp();
  async function importLegacy() {
    const decks = legacy().decks;
    if (!Array.isArray(decks) || !decks.length) {
      notify("No saved classic decks found on this browser.");
      return;
    }
    const date = today();
    const message = await new Promise<string>((resolve) => {
      set((current) => {
        const result = importClassicDecks(current, decks, pro, date);
        resolve(result.message);
        return result.state;
      });
    });
    notify(message);
  }
  async function importBackup(file?: File) {
    if (!file) return;
    try {
      if (file.size > 20 * 1024 * 1024)
        throw Error("Choose a backup under 20 MB.");
      const parsed = JSON.parse(await file.text());
      if (!validState(parsed))
        throw Error("This is not a Lernvane workspace backup.");
      const invalid = invalidBackupSection(parsed);
      if (invalid)
        throw Error(
          `Cannot restore this backup: invalid ${invalid}. Your workspace is unchanged.`,
        );
      if (!pro && (parsed.subjects.length > 5 || parsed.cards.length > 100))
        throw Error(
          "This backup exceeds Free limits. Unlock Pro to restore it.",
        );
      restoreBackup(withoutTimer(parsed));
    } catch (e) {
      notify((e as Error).message);
    }
  }
  return (
    <div className="settings-layout">
      <Section title="Make yourself at home">
        <button onClick={() => lockWebsite().catch((e) => notify(e.message))}>
          <Lock size={15} />
          Lock website
        </button>
        <label className="field">
          What should we call you?
          <input
            value={s.name}
            maxLength={40}
            onChange={(e) => set((old) => ({ ...old, name: e.target.value }))}
          />
        </label>
        <label className="field">
          Your daily study intention (minutes)
          <input
            type="number"
            min="1"
            max="1440"
            value={s.goal}
            onChange={(e) =>
              set((old) => ({
                ...old,
                goal: Math.max(1, Math.min(1440, Number(e.target.value))),
              }))
            }
          />
        </label>
        <div className="field">
          Appearance
          <div className="segmented">
            <button
              className={s.theme === "light" ? "selected" : ""}
              onClick={() => set((old) => ({ ...old, theme: "light" }))}
            >
              Light
            </button>
            <button
              className={s.theme === "dark" ? "selected" : ""}
              onClick={() => set((old) => ({ ...old, theme: "dark" }))}
            >
              Dark
            </button>
          </div>
        </div>
        <p className="muted small">
          The starter workspace includes sample Biology, Mathematics and
          Literature content. Delete or replace it as you make Lernvane your own.
        </p>
      </Section>
      <Section title="AI, on your terms">
        <label className="field">
          <input
            type="checkbox"
            checked={settings.provider === "offline"}
            disabled={demo}
            onChange={(event) =>
              setSettings({ provider: event.target.checked ? "offline" : "cloud" })
            }
          />
          Generate study sets locally
        </label>
        <p className="muted">
          Lernvane AI sends submitted material to an external AI service.
          Local generation uses rules and keeps your notes on this device.
          Tutoring and other AI tools require Lernvane AI.
          {demo && " The demo always generates locally; create a free account to use Lernvane AI."}
        </p>
      </Section>
      <Section title="Your work stays yours">
        <p className="muted">
          Workspaces are saved on this device, separately for each Google
          account. Export a file backup before clearing browser data. Max
          members can also save and restore private cloud backups in the Max workspace.
        </p>
        <div className="row wrap">
          <button
            onClick={() =>
              saveFile(
                "lernvane-backup-" + today() + ".json",
                JSON.stringify(withoutTimer(withSessionIds(s, uid)), null, 2),
                "application/json",
              )
            }
          >
            <Download size={15} />
            Backup workspace
          </button>
          <label className="button">
            <Upload size={15} />
            Restore backup
            <input
              hidden
              type="file"
              accept=".json"
              onChange={(e) => {
                importBackup(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
          <button onClick={importLegacy}>Import classic decks</button>
        </div>
        <p className="muted small">
          A full data backup is free. Formatted note, guide and card exports are
          Pro tools. Backups do not include saved paid results, API keys, or Pro
          access codes.
        </p>
        <a href="/index.html">Open classic Lernvane</a>
      </Section>
      <Section title="Add Lernvane to your iPhone">
        <ol className="install-steps">
          <li>Open Lernvane in Safari.</li>
          <li>Tap Share, then “Add to Home Screen”.</li>
          <li>Tap Add. Your study space is one tap away.</li>
        </ol>
        <p className="muted small">
          An internet connection is needed to load Lernvane and use cloud tools.
          Offline installation is not supported.
        </p>
      </Section>
      <Section title="A fresh start">
        <p className="muted">
          Remove this workspace’s content and start empty. Your account, API
          settings and access code are unchanged.
        </p>
        <button
          className="danger"
          onClick={() => {
            if (
              confirmEdit(
                notify,
                "Delete all local content for this workspace, including saved paid results? Your crams balance will not change.",
              )
            ) {
              clearWorkspace();
            }
          }}
        >
          Clear this workspace
        </button>
      </Section>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  location.pathname.replace(/\/$/, "") === "/admin" ? (
    <LazyStudyTool>
      <Admin />
    </LazyStudyTool>
  ) : <App />,
);
function Flashcards() {
  const { s, set, subject, pro, form, notify } = useApp();
  const [flipped, flip] = useState(false);
  const [index, setIndex] = useState(0);
  const [all, setAll] = useState(false);
  const [written, setWritten] = useState(false);
  const [sheet, setSheet] = useState(false);
  const sheetTrigger = useRef<HTMLButtonElement>(null);
  const cards = s.cards.filter(
    (c) =>
      (subject === "all" || c.subject === subject) &&
      (all || isCardDue(c.due, today())),
  );
  const card = cards[index % Math.max(1, cards.length)];
  useEffect(() => {
    setIndex(0);
    flip(false);
  }, [subject, all]);
  function create(c?: Card) {
    if (!s.subjects.length) {
      notify("Add a subject first.");
      return;
    }
    if (!c && !pro && s.cards.length >= 100) {
      notify("Free includes up to 100 flashcards.");
      return;
    }
    form({
      title: c ? "Edit flashcard" : "A new flashcard",
      fields: [
        subjectField(
          s,
          c?.subject || (subject === "all" ? undefined : subject),
        ),
        {
          name: "front",
          label: "Question or front",
          type: "textarea",
          value: c?.front,
        },
        {
          name: "back",
          label: "Answer or back",
          type: "textarea",
          value: c?.back,
        },
      ],
      save: (d) =>
        set((old) => ({
          ...old,
          cards: c
            ? old.cards.map((x) => (x.id === c.id ? { ...x, ...d } : x))
            : [
                ...old.cards,
                {
                  id: uid(),
                  subject: d.subject,
                  front: d.front,
                  back: d.back,
                  due: today(),
                  interval: 0,
                  reviews: 0,
                },
              ],
        })),
    });
  }
  function rate(rating: string) {
    if (!card) return;
    const interval = nextReview(card.interval, rating, pro);
    set((old) => ({
      ...old,
      cards: old.cards.map((x) =>
        x.id === card.id
          ? { ...x, interval, due: dateIn(interval), reviews: x.reviews + 1 }
          : x,
      ),
    }));
    setIndex(nextCardIndex(index, cards.length, all || interval === 0));
    flip(false);
  }
  const sheetOpen = pro && sheet;
  const ratings = card && (
    <div className="rating-row">
      {["again", "hard", "good", "easy"].map((r) => (
        <button
          key={r}
          className={r === "good" ? "primary" : ""}
          onClick={() => rate(r)}
        >
          {r[0].toUpperCase() + r.slice(1)}
          <small>
            {nextReview(card.interval, r, pro) === 0
              ? "Today"
              : nextReview(card.interval, r, pro) + "d"}
          </small>
        </button>
      ))}
    </div>
  );
  return (
    <>
      {sheetOpen && (
        <PracticeSheet
          key={subject}
          cards={cards}
          scope={
            (subject === "all" ? "All subjects" : subjectName(s, subject)) +
            " · " +
            (all ? "All cards" : "Due now")
          }
          close={() => {
            setSheet(false);
            requestAnimationFrame(() => sheetTrigger.current?.focus());
          }}
        />
      )}
      <div className="toolbar" style={sheetOpen ? { display: "none" } : undefined}>
        <div className="segmented">
          <button
            className={!all ? "selected" : ""}
            onClick={() => setAll(false)}
          >
            Due now
          </button>
          <button
            className={all ? "selected" : ""}
            onClick={() => setAll(true)}
          >
            All cards
          </button>
        </div>
        <div className="row">
          <button
            onClick={() =>
              pro
                ? saveFile(
                    "lernvane-cards.csv",
                    exportCSV(
                      s.cards.filter(
                        (c) => subject === "all" || c.subject === subject,
                      ),
                    ),
                    "text/csv",
                  )
                : notify("CSV export is a Pro feature.")
            }
          >
            <Download size={15} />
            Export
          </button>
          <button className="primary" onClick={() => create()}>
            <Plus size={16} />
            New card
          </button>
        </div>
      </div>
      <div className="study-center" hidden={sheetOpen}>
        {pro && (
          <ReviewForecast
            cards={s.cards}
            subject={subject}
            scope={subject === "all" ? "All subjects" : subjectName(s, subject)}
          />
        )}
        <div className="study-top">
          <Tag>
            {all && card
              ? `Card ${(index % cards.length) + 1} of ${cards.length}`
              : `${cards.length} ${all ? "cards" : "due for review"}`}
          </Tag>
          <span className="muted">
            {pro ? "Advanced spaced repetition" : "Basic daily review"}
          </span>
        </div>
        {card ? (
          <>
            {pro && (
              <button
                className="written-toggle"
                aria-pressed={written}
                onClick={() => {
                  setWritten(!written);
                  flip(false);
                }}
              >
                <NotebookPen size={16} aria-hidden="true" /> Pro · Written recall
                {written && <Check size={16} aria-hidden="true" />}
              </button>
            )}
            {pro && (
              <button
                className="sheet-entry"
                ref={sheetTrigger}
                onClick={() => setSheet(true)}
              >
                <Printer size={16} aria-hidden="true" /> Practice sheet
              </button>
            )}
            {pro && <CardMatch key={subject + ":" + all} cards={cards} />}
            {pro && written ? (
              <WrittenRecall
                key={JSON.stringify([
                  subject,
                  all,
                  card.id,
                  card.front,
                  card.back,
                  card.reviews,
                ])}
                card={card}
                subject={subjectName(s, card.subject)}
                ratings={ratings}
              />
            ) : (
              <>
                <button
                  className={"flashcard " + (flipped ? "flipped" : "")}
                  onClick={() => flip(!flipped)}
                  aria-label={
                    flipped
                      ? `Answer: ${card.back}. Show question`
                      : `Question: ${card.front}. Reveal answer`
                  }
                >
                  <span className="tiny-caps">
                    {subjectName(s, card.subject)} ·{" "}
                    {flipped ? "THE ANSWER" : "A LITTLE RETRIEVAL PRACTICE"}
                  </span>
                  <h2>{flipped ? card.back : card.front}</h2>
                  <p>
                    {flipped
                      ? "How well did you remember?"
                      : "Think it through, then tap to reveal."}
                  </p>
                  <RotateCcw size={18} />
                </button>
                {flipped ? (
                  ratings
                ) : (
                  <button className="primary wide" onClick={() => flip(true)}>
                    Reveal answer
                  </button>
                )}
              </>
            )}
            <div className="toolbar">
              <button
                onClick={() => {
                  setIndex((i) => (i + cards.length - 1) % cards.length);
                  flip(false);
                }}
              >
                <ChevronLeft size={16} />
                Previous
              </button>
              <button onClick={() => create(card)}>Edit card</button>
              <button
                onClick={() => {
                  setIndex((i) => (i + 1) % cards.length);
                  flip(false);
                }}
              >
                Next
                <ChevronRight size={16} />
              </button>
            </div>
            <button
              className="text-link danger"
              onClick={() => {
                if (confirmEdit(notify, "Delete this card?"))
                  set((old) => ({
                    ...old,
                    cards: old.cards.filter((x) => x.id !== card.id),
                  }));
              }}
            >
              Delete this card
            </button>
          </>
        ) : (
          <Empty
            title={all ? "Your next lightbulb moment" : "All caught up"}
            description={
              all
                ? "Add a flashcard, or make a study set from your notes."
                : "No cards are due. Come back tomorrow, or review all cards."
            }
            action={
              <button onClick={() => (all ? create() : setAll(true))}>
                {all ? "New card" : "Browse all cards"}
              </button>
            }
          />
        )}
      </div>
    </>
  );
}
function LibraryPage({ unitId, library }: { unitId?: string; library: StudyLibraryData }) {
  const { s, set, go, quizExit } = useApp();
  const { findStudyUnit, StudyLibrary } = library;
  const unit = findStudyUnit(unitId);
  const [mode, setMode] = useState<"lesson" | "practice" | "follow-up" | "result">("lesson");
  const [result, setResult] = useState<{ correct: number; total: number; practiceAgain: boolean; completedPractice?: boolean }>();
  function open(id: string) {
    set((old) => ({ ...old, libraryUnit: id }));
    go("Study Library", { subject: "all", unitId: id });
  }

  if (!unit) return <StudyLibrary attempts={s.attempts} initialGrade={findStudyUnit(s.libraryUnit)?.grade ?? 5} open={open} />;

  const currentUnit = unit;
  const notepad = (
    <details className="library-notepad">
      <summary>Lesson notepad</summary>
      <label className="field">Your working notes
        <textarea rows={5} value={s.libraryNotes?.[unit.id] ?? ""} onChange={event => {
          const value = event.target.value;
          set(old => ({ ...old, libraryNotes: { ...old.libraryNotes, [currentUnit.id]: value } }));
        }} />
      </label>
      <small>Saved with this lesson in your workspace.</small>
    </details>
  );
  const quiz: Quiz = {
    id: currentUnit.id,
    title: currentUnit.title,
    subject: s.subjects.find((subject) =>
      subject.name.toLowerCase() === currentUnit.subject.toLowerCase(),
    )?.id ?? "",
    questions: mode === "follow-up" ? [currentUnit.followUp] : currentUnit.questions,
  };
  if (mode === "practice" || mode === "follow-up") {
    return (
      <>
      <QuizRunner
        key={mode}
        quiz={quiz}
        exam={false}
        minutes={0}
        reference={mode === "practice" && unit.subject === "ELA" ? unit.example : undefined}
        cancel={() => {
          if (quizExit.canLeave()) setMode(mode === "follow-up" ? "result" : "lesson");
        }}
        finish={(answers) => {
          if (mode === "follow-up") {
            setResult({ correct: Number(answers[0] === currentUnit.followUp.answer), total: 1, practiceAgain: false });
          } else {
            const { attempt, wrong } = quizOutcome(quiz, answers, currentUnit);
            set((old) => ({
              ...old,
              attempts: [...old.attempts, attempt],
              mistakes: appendQuizMistakes(old.mistakes, wrong),
            }));
            setResult({ correct: attempt.correct, total: attempt.total, practiceAgain: wrong.length > 0, completedPractice: true });
          }
          setMode("result");
        }}
      />
      {notepad}</>
    );
  }
  return (
    <>
      <div className="toolbar">
        <button onClick={() => go("Study Library")}>Back to library</button>
      </div>
      <Section title={unit.title}>
        <p className="eyebrow">Grade {unit.grade} · {unit.subject}</p>
        {mode === "result" && result ? (
          <>
            <h3>Score: {result.correct}/{result.total}</h3>
            {result.practiceAgain && <p>Missed questions are saved to your Mistake bank.</p>}
            {result.completedPractice && <button className="primary" onClick={() => setMode("follow-up")}>Try the follow-up question</button>}
            <button onClick={() => setMode("lesson")}>Review lesson</button>
          </>
        ) : (
          <>
            <p>{unit.lesson}</p>
            <h3>{unit.exampleTitle}</h3>
            <p>{unit.example}</p>
            <button className="primary" onClick={() => setMode("practice")}>Start practice</button>
          </>
        )}
      </Section>
      {notepad}
    </>
  );
}

function Quizzes() {
  const { s, set, subject, pro, form, notify, go, wallet, walletAction, quizExit } =
    useApp();
  const [active, setActive] = useState<{
    quiz: Quiz;
    exam: boolean;
    minutes: number;
  } | null>(null);
  const [result, setResult] = useState<
    (Attempt & { bonusId?: string; missed?: MissedQuestion[] }) | null
  >(null);
  const [adaptive, setAdaptive] = useState(false);
  const quizzes = s.quizzes.filter(
    (x) => subject === "all" || x.subject === subject,
  );
  function questionForm(quiz?: Quiz) {
    if (!s.subjects.length) {
      notify("Create a subject first.");
      return;
    }
    form({
      title: quiz ? "Add a question" : "Create a manual quiz",
      fields: [
        ...(!quiz
          ? [
              { name: "title", label: "Quiz title" },
              subjectField(s, subject === "all" ? undefined : subject),
            ]
          : []),
        { name: "prompt", label: "Question", type: "textarea" },
        ...["a", "b", "c", "d"].map((x, i) => ({
          name: x,
          label: "Option " + (i + 1),
        })),
        {
          name: "answer",
          label: "Correct answer",
          options: [0, 1, 2, 3].map((i) => ({
            value: String(i),
            label: "Option " + (i + 1),
          })),
        },
        { name: "explanation", label: "Explanation", type: "textarea" },
        { name: "topic", label: "Topic" },
      ],
      save: (d) => {
        const q: Question = {
          id: uid(),
          prompt: d.prompt,
          options: [d.a, d.b, d.c, d.d],
          answer: Number(d.answer),
          explanation: d.explanation,
          topic: d.topic,
        };
        set((old) => ({
          ...old,
          quizzes: quiz
            ? old.quizzes.map((x) =>
                x.id === quiz.id ? { ...x, questions: [...x.questions, q] } : x,
              )
            : [
                ...old.quizzes,
                {
                  id: uid(),
                  title: d.title,
                  subject: d.subject,
                  questions: [q],
                },
              ],
        }));
      },
    });
  }
  function start(quiz: Quiz, exam = false, minutes = 10) {
    const norm = (t: string) => t.trim().toLowerCase();
    const rateForTopic = (topic: string) => {
      const target = norm(topic);
      if (!target) return null;
      let right = 0;
      let total = 0;
      for (const a of s.attempts) {
        for (const t of a.topics) {
          if (norm(t.topic) === target) {
            total++;
            if (t.correct) right++;
          }
        }
      }
      return total ? Math.round((right / total) * 100) : null;
    };
    const rateFor = (q: Question) => {
      const resolved = resolveQuestionTopic(
        {
          topic: q.topic,
          prompt: q.prompt,
          answer: q.options[q.answer],
          explanation: q.explanation,
        },
        quiz.title,
      );
      return rateForTopic(resolved) ?? rateForTopic(q.topic) ?? 50;
    };
    const questions =
      adaptive && pro
        ? [...quiz.questions].sort((a, b) => rateFor(a) - rateFor(b))
        : quiz.questions;
    setResult(null);
    setActive({ quiz: { ...quiz, questions }, exam, minutes });
  }
  function complete(quiz: Quiz, answers: (number | null)[]) {
    const { attempt, wrong, missed } = quizOutcome(quiz, answers);
    set((old) => ({
      ...old,
      attempts: [...old.attempts, attempt],
      mistakes: appendQuizMistakes(old.mistakes, wrong),
    }));
    setResult({
      ...attempt,
      missed,
      bonusId:
        answers.length && answers.every((answer) => answer !== null)
          ? quiz.id
          : undefined,
    });
    setActive(null);
  }
  if (active)
    return (
      <QuizRunner
        key={active.quiz.id + String(active.exam)}
        {...active}
        finish={(answers) => complete(active.quiz, answers)}
        cancel={() => {
          if (quizExit.canLeave()) setActive(null);
        }}
      />
    );
  const bonus = wallet && result?.bonusId ? (
    <QuizBonus key={result.bonusId} id={result.bonusId} act={walletAction} />
  ) : null;
  if (pro && result && (subject === "all" || subject === result.subject)) {
    const resultQuiz = s.quizzes.find((q) => q.id === result.quiz);
    return (
      <QuizDebrief
        attempt={result}
        bonus={bonus}
        title={resultQuiz?.title ?? "Quiz result"}
        missed={result.missed}
        questions={resultQuiz?.questions}
        plans={s.plans}
        add={(plan) =>
          set((old) =>
            old.plans.some((p) => p.id === plan.id)
              ? old
              : { ...old, plans: [...old.plans, plan] },
          )
        }
        openPlanner={(plan) =>
          go("Planner", { day: plan.date, subject: plan.subject })
        }
        close={() => setResult(null)}
      />
    );
  }
  const latest = new Map(s.attempts.map((a) => [a.quiz, a]));
  return (
    <>
      <div className="toolbar">
        <div className="row">
          <button onClick={() => go("Class pacing")}>Quiz Battle</button>
          <button
            onClick={() =>
              pro
                ? setAdaptive(!adaptive)
                : notify("Adaptive practice is in Pro.")
            }
          >
            <Zap size={15} />
            {adaptive && pro ? "Weak topics first" : "Adaptive order"}
            {!pro && <Lock size={12} />}
          </button>
          <button
            onClick={() => {
              if (!pro) {
                notify("The exam simulator is a Pro feature.");
                return;
              }
              if (!quizzes.length) {
                notify("Create a quiz first.");
                return;
              }
              form({
                title: "Set up your exam",
                fields: [
                  {
                    name: "quiz",
                    label: "Question bank",
                    options: quizzes.map((q) => ({
                      value: q.id,
                      label:
                        q.title + " · " + countLabel(q.questions.length, "question"),
                    })),
                  },
                  {
                    name: "minutes",
                    label: "Time limit in minutes",
                    type: "number",
                    value: 10,
                    min: 1,
                    max: 180,
                  },
                ],
                save: (d) =>
                  start(
                    quizzes.find((x) => x.id === d.quiz)!,
                    true,
                    Number(d.minutes),
                  ),
              });
            }}
          >
            <Clock size={15} />
            Exam simulator{!pro && <Lock size={12} />}
          </button>
        </div>
        <button className="primary" onClick={() => questionForm()}>
          <Plus size={16} />
          Create quiz
        </button>
      </div>
      {!pro && result && (
        <div className="result-banner">
          <GraduationCap size={30} />
          <div>
            <h2>
              {result.correct} / {result.total} ·{" "}
              {Math.round((result.correct / result.total) * 100)}%
            </h2>
            <p>
              Progress, not perfection. Missed questions are saved in your
              mistake bank.
            </p>
            {bonus}
          </div>
          <button
            className="icon-button"
            aria-label="Dismiss results"
            onClick={() => setResult(null)}
          >
            <X size={18} />
          </button>
        </div>
      )}
      <div className="grid-two">
        {quizzes.map((q) => (
          <Section
            key={q.id}
            title={q.title}
            action={
              <Tag color={s.subjects.find((x) => x.id === q.subject)?.color}>
                {subjectName(s, q.subject)}
              </Tag>
            }
          >
            <p className="muted">
              {countLabel(q.questions.length, "question")} ·{" "}
              {countLabel(s.attempts.filter((a) => a.quiz === q.id).length, "attempt")}
            </p>
            <div className="quiz-topics">
              {[...new Set(q.questions.map((x) => x.topic))]
                .slice(0, 3)
                .map((t) => (
                  <span key={t}>{t}</span>
                ))}
            </div>
            <div className="row">
              <button className="primary" onClick={() => start(q)}>
                Start practice <ArrowRight size={16} />
              </button>
              <button onClick={() => questionForm(q)}>Add question</button>
              <button
                className="icon-button"
                aria-label={"Delete " + q.title}
                onClick={() => {
                  if (
                    confirmEdit(notify, "Delete this quiz? Previous results will remain.")
                  )
                    set((old) => ({
                      ...old,
                      quizzes: old.quizzes.filter((x) => x.id !== q.id),
                    }));
                }}
              >
                <Trash2 size={15} />
              </button>
            </div>
            {pro && latest.has(q.id) && (
              <button
                className="text-link"
                onClick={() => setResult(latest.get(q.id)!)}
              >
                View latest debrief{" "}
                <ArrowUpRight size={14} aria-hidden="true" />
              </button>
            )}
          </Section>
        ))}
      </div>
      {!quizzes.length && (
        <Empty
          title="See what’s sticking"
          description="Create a manual quiz or make a study set from your notes."
        />
      )}
      <p className="muted small">
        Adaptive order brings your lowest-scoring topics first. AI studio
        adjusts generated practice difficulty to your recent scores.
      </p>
    </>
  );
}
function QuizRunner({
  quiz,
  exam,
  minutes,
  finish,
  cancel,
  reference,
}: {
  quiz: Quiz;
  exam: boolean;
  minutes: number;
  finish: (a: (number | null)[]) => void;
  cancel: () => void;
  reference?: string;
}) {
  const [i, setI] = useState(0);
  const [answers, setAnswers] = useState<(number | null)[]>(() =>
    quiz.questions.map(() => null),
  );
  const [checked, check] = useState(false);
  const { quizExit } = useApp();
  const hasProgress = exam || answers.some((answer) => answer !== null);
  useEffect(() => {
    if (hasProgress) return quizExit.protect();
  }, [quizExit, hasProgress]);
  const [seconds, setSeconds] = useState(minutes * 60);
  const deadline = useRef(Date.now() + minutes * 60000);
  const done = useRef(false);
  const latest = useRef(answers);
  latest.current = answers;
  const finishRef = useRef(finish);
  finishRef.current = finish;
  function end() {
    if (done.current) return;
    done.current = true;
    finishRef.current(latest.current);
  }
  useEffect(() => {
    if (!exam) return;
    const id = setInterval(() => {
      const left = Math.max(
        0,
        Math.ceil((deadline.current - Date.now()) / 1000),
      );
      setSeconds(left);
      if (left === 0) end();
    }, 250);
    return () => clearInterval(id);
  }, [exam]);
  const q = quiz.questions[i];
  if (!q) return null;
  return (
    <div className="study-center">
      <div className="toolbar">
        <button onClick={cancel}>
          <ChevronLeft size={16} />
          Leave quiz
        </button>
        <Tag>
          {exam ? "Exam · " : ""}
          {i + 1} / {quiz.questions.length}
        </Tag>
        {exam && (
          <strong aria-live="off">
            {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
          </strong>
        )}
      </div>
      <div className="progress-track">
        <div style={{ width: ((i + 1) / quiz.questions.length) * 100 + "%" }} />
      </div>
      <section className="quiz-run panel">
        <p className="eyebrow">{q.topic}</p>
        {reference && (
          <details open>
            <summary>Reading passage</summary>
            <p>{reference}</p>
          </details>
        )}
        <h2>{q.prompt}</h2>
        <div className="choices">
          {q.options.map((o, n) => (
            <button
              key={n}
              className={
                "choice " +
                (answers[i] === n ? "chosen " : "") +
                (checked && n === q.answer
                  ? "correct "
                  : checked && answers[i] === n
                    ? "incorrect"
                    : "")
              }
              disabled={checked}
              aria-pressed={answers[i] === n}
              onClick={() =>
                setAnswers((a) => a.map((v, j) => (j === i ? n : v)))
              }
            >
              <span>{String.fromCharCode(65 + n)}</span>
              {o}
              {checked && n === q.answer && <Check size={18} />}
            </button>
          ))}
        </div>
        {checked && (
          <div className="feedback">
            <strong>
              {answers[i] === q.answer
                ? "That’s it. Nicely done."
                : "A chance to learn something new."}
            </strong>
            <p>
              {q.explanation ||
                "The correct answer is " + q.options[q.answer] + "."}
            </p>
          </div>
        )}
        <button
          className="primary wide"
          disabled={answers[i] === null}
          onClick={() => {
            if (!exam && !checked) {
              check(true);
              return;
            }
            if (i === quiz.questions.length - 1) end();
            else {
              setI(i + 1);
              check(false);
            }
          }}
        >
          {!exam && !checked
            ? "Check answer"
            : i === quiz.questions.length - 1
              ? "Finish quiz"
              : "Next question"}
          <ArrowRight size={16} />
        </button>
      </section>
    </div>
  );
}
function Planner({ initialDay = today() }: { initialDay?: string }) {
  const { s, set, subject, pro, form, notify, go } = useApp();
  const [day, choose] = useState(initialDay);
  const month = new Date(day + "T12:00:00");
  month.setDate(1);
  const events = s.assignments.filter(
    (a) => subject === "all" || a.subject === subject,
  );
  const plans = s.plans.filter(
    (a) => subject === "all" || a.subject === subject,
  );
  const first = month.getDay();
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  function reschedule(assignment: Assignment) {
    form({
      title: "Reschedule assignment",
      description: assignment.title,
      fields: [
        { name: "due", label: "Due date", type: "date", value: assignment.due },
      ],
      save: async ({ due }) => {
        const error = await new Promise<string | void>((resolve) => {
          set((old) => {
            const assignments = moveAssignment(
              old.assignments,
              assignment,
              due,
            );
            if (typeof assignments === "string") {
              resolve(assignments);
              return old;
            }
            resolve();
            return assignments === old.assignments
              ? old
              : { ...old, assignments };
          });
        });
        if (error) return error;
        choose(due);
      },
    });
  }
  function add(plan = false, exam?: Subject) {
    if (!s.subjects.length) {
      notify("Create a subject first.");
      return;
    }
    form({
      title: exam
        ? "Plan revision for " + exam.name
        : plan
          ? "Plan a study session"
          : "Add to your planner",
      description: exam
        ? "Choose a date from today through the subject exam on " +
          exam.exam +
          "."
        : undefined,
      fields: [
        {
          name: "title",
          label: plan ? "Session intention" : "Assignment or event",
          value: exam ? exam.name + " exam revision" : undefined,
        },
        ...(exam
          ? []
          : [subjectField(s, subject === "all" ? undefined : subject)]),
        {
          name: "date",
          label: "Date",
          type: "date",
          value: exam ? today() : day,
          min: exam ? today() : undefined,
          max: exam?.exam,
        },
        ...(plan
          ? [
              {
                name: "minutes",
                label: "Minutes",
                type: "number",
                value: 25,
                min: 1,
                max: 480,
              },
            ]
          : [
              {
                name: "type",
                label: "Type",
                options: ["Assignment", "Exam", "Revision", "Event"].map(
                  (x) => ({ value: x, label: x }),
                ),
              },
            ]),
      ],
      save: async (d) => {
        if (exam && (d.date < today() || d.date > exam.exam))
          return "Choose a revision date from today through the exam.";
        set((old) =>
          plan
            ? {
                ...old,
                plans: [
                  ...old.plans,
                  {
                    id: uid(),
                    title: d.title,
                    subject: exam?.id ?? d.subject,
                    date: d.date,
                    minutes: Number(d.minutes),
                    done: false,
                  },
                ],
              }
            : {
                ...old,
                assignments: [
                  ...old.assignments,
                  {
                    id: uid(),
                    title: d.title,
                    subject: d.subject,
                    due: d.date,
                    type: d.type,
                    done: false,
                  },
                ],
              },
        );
        choose(d.date);
      },
    });
  }
  return (
    <>
      <div className="toolbar">
        <p className="muted">A plan is a kindness to your future self.</p>
        <button className="primary" onClick={() => add()}>
          <Plus size={16} />
          New assignment
        </button>
      </div>
      {pro && (
        <ExamCountdowns
          subjects={s.subjects.filter(
            (x) => subject === "all" || x.id === subject,
          )}
          plans={plans}
          today={today()}
          plan={(exam) => add(true, exam)}
          openSubjects={() => go("Subjects")}
        />
      )}
      <div className="planner-layout">
        <Section
          title={month.toLocaleDateString(undefined, {
            month: "long",
            year: "numeric",
          })}
          action={
            <div className="row">
              <button
                className="icon-button"
                aria-label="Previous month"
                onClick={() =>
                  choose((current) => shiftPlannerMonth(current, -1))
                }
              >
                <ChevronLeft size={18} />
              </button>
              <button onClick={() => choose(today())}>Today</button>
              <button
                className="icon-button"
                aria-label="Next month"
                onClick={() =>
                  choose((current) => shiftPlannerMonth(current, 1))
                }
              >
                <ChevronRight size={18} />
              </button>
            </div>
          }
        >
          <div className="calendar-grid">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
              <div className="weekday" key={d}>
                {d}
              </div>
            ))}
            {Array.from({ length: first }, (_, i) => (
              <div key={"blank" + i} />
            ))}
            {Array.from({ length: days }, (_, i) => {
              const date = [
                month.getFullYear(),
                String(month.getMonth() + 1).padStart(2, "0"),
                String(i + 1).padStart(2, "0"),
              ].join("-");
              const items = [
                ...events.filter((e) => e.due === date),
                ...plans.filter((e) => e.date === date),
              ];
              return (
                <button
                  key={date}
                  className={
                    "calendar-day " +
                    (date === day ? "selected " : "") +
                    (date === today() ? "today" : "")
                  }
                  onClick={() => choose(date)}
                  aria-pressed={date === day}
                  aria-label={date + ", " + countLabel(items.length, "event")}
                >
                  <strong>{i + 1}</strong>
                  <span>
                    {items.slice(0, 2).map((x) => (
                      <i key={x.id}>{x.title}</i>
                    ))}
                    {items.length > 2 && (
                      <small>+{items.length - 2} more</small>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </Section>
        <Section
          title={dateLabel(day)}
          action={
            <button
              className="icon-button"
              aria-label="Add event on selected day"
              onClick={() => add()}
            >
              <Plus size={17} />
            </button>
          }
        >
          {events
            .filter((a) => a.due === day)
            .map((a) => (
              <div className={"task " + (a.done ? "completed" : "")} key={a.id}>
                <button
                  className={"check-box " + (a.done ? "checked" : "")}
                  aria-label={(a.done ? "Reopen " : "Complete ") + a.title}
                  onClick={() =>
                    set((old) => ({
                      ...old,
                      assignments: old.assignments.map((x) =>
                        x.id === a.id ? { ...x, done: !x.done } : x,
                      ),
                    }))
                  }
                >
                  {a.done && <Check size={13} />}
                </button>
                <div>
                  <Tag
                    color={s.subjects.find((x) => x.id === a.subject)?.color}
                  >
                    {a.type}
                  </Tag>
                  <strong>{a.title}</strong>
                  <p>{subjectName(s, a.subject)}</p>
                  <button
                    className="text-link"
                    aria-label={"Reschedule " + a.title}
                    onClick={() => reschedule(a)}
                  >
                    Reschedule
                  </button>
                </div>
                <button
                  className="icon-button"
                  aria-label={"Delete " + a.title}
                  onClick={() =>
                    set((old) => ({
                      ...old,
                      assignments: old.assignments.filter((x) => x.id !== a.id),
                    }))
                  }
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          {plans
            .filter((p) => p.date === day)
            .map((p) => (
              <div className={"task " + (p.done ? "completed" : "")} key={p.id}>
                <button
                  className={"check-box " + (p.done ? "checked" : "")}
                  aria-label={(p.done ? "Reopen " : "Complete ") + p.title}
                  onClick={() =>
                    set((old) => ({
                      ...old,
                      plans: old.plans.map((x) =>
                        x.id === p.id ? { ...x, done: !x.done } : x,
                      ),
                    }))
                  }
                >
                  {p.done && <Check size={13} />}
                </button>
                <div>
                  <strong>{p.title}</strong>
                  <p>
                    {p.minutes} min · {subjectName(s, p.subject)}
                  </p>
                </div>
                <button
                  className="icon-button"
                  aria-label={"Delete " + p.title}
                  onClick={() =>
                    set((old) => ({
                      ...old,
                      plans: old.plans.filter((x) => x.id !== p.id),
                    }))
                  }
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          {!events.some((a) => a.due === day) &&
            !plans.some((p) => p.date === day) && (
              <p className="muted">Some room to breathe. Nothing scheduled.</p>
            )}
        </Section>
      </div>
      <Section
        title="A study plan that grows with you"
        action={<Tag color="lavender">Pro</Tag>}
      >
        <ProGate title="Plan your revision with Pro">
          <p className="muted">
            Build your own sessions, or schedule spaced revision based on your
            quiz performance and exam dates.
          </p>
          <div className="row wrap">
            <button onClick={() => add(true)}>
              <Plus size={16} />
              Custom study session
            </button>
            <button
              onClick={() => {
                const generated = revisionSchedule(
                  s.subjects.filter(
                    (x) => subject === "all" || x.id === subject,
                  ),
                  s.attempts,
                ).map((p: any) => ({ ...p, id: uid() }));
                set((old) => ({
                  ...old,
                  plans: [
                    ...old.plans,
                    ...generated.filter(
                      (p: any) =>
                        !old.plans.some(
                          (x) =>
                            x.subject === p.subject &&
                            x.date === p.date &&
                            x.title === p.title,
                        ),
                    ),
                  ],
                }));
                notify(
                  "Revision sessions added to your calendar. Weaker subjects receive shorter review intervals.",
                );
              }}
            >
              <CalendarDays size={16} />
              Schedule revision automatically
            </button>
          </div>
          <p className="muted">
            Export unfinished assignments and sessions from today onward. The
            file uses your subject filter and imports as all-day events. Later
            changes won’t sync.
          </p>
          <button
            onClick={() => {
              const calendar = plannerCalendar(
                events,
                plans,
                s.subjects,
                today(),
              );
              if (!calendar)
                return notify(
                  "No unfinished items from today onward for this subject selection.",
                );
              saveFile(
                "lernvane-planner.ics",
                calendar,
                "text/calendar;charset=utf-8",
              );
            }}
          >
            <Download size={16} />
            Export upcoming calendar (.ics)
          </button>
          <div className="plan-list">
            {plans
              .filter((p) => !p.done)
              .sort((a, b) => a.date.localeCompare(b.date))
              .slice(0, 12)
              .map((p) => (
                <div className="plan-row" key={p.id}>
                  <CalendarDays size={17} />
                  <strong>{p.title}</strong>
                  <span>
                    {dateLabel(p.date)} · {p.minutes} min
                  </span>
                </div>
              ))}
          </div>
        </ProGate>
      </Section>
      <Section title="Upcoming assignments">
        <div className="assignment-table">
          {events
            .filter((a) => !a.done)
            .sort((a, b) => a.due.localeCompare(b.due))
            .map((a) => (
              <div key={a.id}>
                <strong>{a.title}</strong>
                <span>{subjectName(s, a.subject)}</span>
                <span className={a.due < today() ? "danger" : ""}>
                  {dateLabel(a.due)}
                </span>
                <button
                  onClick={() =>
                    set((old) => ({
                      ...old,
                      assignments: old.assignments.map((x) =>
                        x.id === a.id ? { ...x, done: true } : x,
                      ),
                    }))
                  }
                >
                  Complete
                </button>
              </div>
            ))}
        </div>
        {!events.some((a) => !a.done) && (
          <p className="muted">You’re all caught up.</p>
        )}
      </Section>
    </>
  );
}
function Focus() {
  const { s, set, onFocusElapsed, reward, pro, saveLabel, workspaceKey } =
    useApp();
  const pendingStart = useRef<string | null>(null);
  const [starting, setStarting] = useState(false);
  const timer: NonNullable<State["focusTimer"]> = s.focusTimer ?? idleTimer();
  const { mode, duration, deadline } = timer;
  const [now, setNow] = useState(Date.now);
  const seconds = Math.ceil(timerRemaining(timer, now) / 1000);
  const completedToday = s.sessions.filter((x) => x.date === today()).length;
  const [sub, setSub] = useState(s.subjects[0]?.id || "");
  useEffect(() => {
    if (deadline === null) return;
    let finished = false;
    const tick = () => {
      const time = Date.now();
      setNow(time);
      if (time >= deadline && !finished) {
        finished = true;
        onFocusElapsed(deadline, time);
      }
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [deadline, onFocusElapsed]);
  function reset(nextMode: "focus" | "break" = mode, nextDuration = duration) {
    pendingStart.current = null;
    set((old) => ({ ...old, focusTimer: idleTimer(nextMode, nextDuration) }));
  }
  async function toggle() {
    if (starting) return;
    let rewardId = timer.rewardId;
    if (deadline === null && mode === "focus" &&
        (timer.remainingMs === 0 || timer.remainingMs === duration * 60_000) && !rewardId) {
      const id = uid();
      pendingStart.current = id;
      setStarting(true);
      // Starting a new server timer replaces the previous one. Claim that one first.
      const ready = !s.pendingFocusReward || await reward("focus-finished", s.pendingFocusReward);
      if (pendingStart.current === id && ready && await reward("focus-start", id, duration)) rewardId = id;
      setStarting(false);
      if (pendingStart.current !== id) return;
      pendingStart.current = null;
    }
    const time = Date.now();
    setNow(time);
    set((old) => old.focusTimer !== s.focusTimer ? old : ({
      ...old,
      focusTimer: toggleTimer(rewardId ? { ...timer, rewardId } : timer, time),
    }));
  }
  const timerControl = (
    <button className="primary" disabled={starting} onClick={toggle}>
      {deadline ? <Pause size={18} /> : <Play size={18} />}{" "}
      {starting ? "Starting…" : deadline
        ? "Pause"
        : timer.remainingMs > 0 && timer.remainingMs < duration * 60_000
          ? "Resume"
          : "Start " + (mode === "focus" ? "focusing" : "break")}
    </button>
  );
  return (
    <div className="focus-layout">
      <section className="focus-card">
        <div className="segmented">
          <button
            className={mode === "focus" ? "selected" : ""}
            onClick={() => reset("focus", 25)}
          >
            Time to focus
          </button>
          <button
            className={mode === "break" ? "selected" : ""}
            onClick={() => reset("break", 5)}
          >
            Take a break
          </button>
        </div>
        <p className="eyebrow">
          {mode === "focus"
            ? "MAKE A LITTLE SPACE FOR ONE THING"
            : "REST IS PART OF THE PROCESS"}
        </p>
        <div className="timer-display" role="timer">
          {String(Math.floor(seconds / 60)).padStart(2, "0")}
          <span>:</span>
          {String(seconds % 60).padStart(2, "0")}
        </div>
        <p className="muted">
          {mode === "focus"
            ? "Just you and the next small step."
            : "Step away. Stretch. Let your mind wander."}
        </p>
        <div className="timer-actions">
          <button
            className="icon-button"
            aria-label="Reset timer"
            onClick={() => reset()}
          >
            <RotateCcw size={20} />
          </button>
          {timerControl}
        </div>
        {pro && <FocusRoom mode={mode} duration={duration} seconds={seconds} running={deadline !== null} owner={workspaceKey}
          subject={s.subjects.find((item) => item.id === sub)?.name} saveLabel={saveLabel} control={timerControl} />}
        <div className="row center">
          {(mode === "focus" ? [15, 25, 50] : [5, 10, 15]).map((n) => (
            <button
              key={n}
              className={duration === n ? "selected" : ""}
              onClick={() => reset(mode, n)}
            >
              {n} min
            </button>
          ))}
        </div>
        <label className="field">
          I’m working on
          <select value={sub} onChange={(e) => setSub(e.target.value)}>
            <option value="">General study</option>
            {s.subjects.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
        </label>
        <p className="muted small">
          You can close Lernvane. Reopen this workspace on the same device to pick
          up your timer or see your completed session.
        </p>
      </section>
      <div>
        <Section title="Today, one session at a time">
          <div className="big-number">
            {completedToday}
            <span>{countNoun(completedToday, "focus session")} completed</span>
          </div>
          <div className="progress-track">
            <div
              style={{
                width:
                  Math.min(
                    100,
                    (s.sessions
                      .filter((x) => x.date === today())
                      .reduce((n, x) => n + x.minutes, 0) /
                      s.goal) *
                      100,
                  ) + "%",
              }}
            />
          </div>
          <p className="muted">Daily intention: {countLabel(s.goal, "minute")}</p>
        </Section>
        <div className="quote">
          <BookOpen size={22} />
          <p>
            Put your phone on silent. Get some water. Start before you feel
            ready.
          </p>
          <span>YOU’VE ALREADY TAKEN THE FIRST STEP.</span>
        </div>
      </div>
    </div>
  );
}
function Mistakes() {
  const { s, set, subject, form, pro, settings, makeSet, notify, go } =
    useApp();
  const [resolved, showResolved] = useState(false);
  const [unit, setUnit] = useState("");
  const listed = s.mistakes.filter(
    (m) =>
      (subject === "all" || m.subject === subject) && m.resolved === resolved,
  );
  const units = [
    ...new Set(listed.map((m) => m.unit).filter(Boolean)),
  ] as string[];
  const mistakes = units.includes(unit)
    ? listed.filter((m) => m.unit === unit)
    : listed;
  const importer = (
    <GradedTestImport
      subjects={s.subjects}
      defaultSubject={subject}
      curriculum={s.curriculum}
      aiOn={settings.provider !== "offline"}
      file={(found) => {
        const added =
          appendQuizMistakes(s.mistakes, found).length - s.mistakes.length;
        set((old) => ({
          ...old,
          mistakes: appendQuizMistakes(old.mistakes, found),
        }));
        showResolved(false);
        notify(
          added
            ? `${added} ${added === 1 ? "mistake" : "mistakes"} filed in your Mistake bank.`
            : "These mistakes are already in your Mistake bank.",
        );
        return added;
      }}
      addQuiz={(quiz) => {
        set((old) => ({ ...old, quizzes: [...old.quizzes, quiz] }));
        notify("Fix-it quiz saved. Start it from Quizzes.");
        go("Quizzes", { subject: quiz.subject });
      }}
      addCards={(cards) => {
        const added = pro
          ? cards
          : cards.slice(0, Math.max(0, 100 - s.cards.length));
        if (!added.length) {
          notify("Free includes up to 100 flashcards.");
          return false;
        }
        set((old) => ({ ...old, cards: [...old.cards, ...added] }));
        notify(
          added.length < cards.length
            ? `${added.length} of ${countLabel(cards.length, "flashcard")} added. Free includes up to 100.`
            : `${countLabel(added.length, "flashcard")} added and due today.`,
        );
        return true;
      }}
      aiPractice={(notes, sub, title) => makeSet(notes, sub, title, true)}
    />
  );
  const bank = (
    <>
      <div className="toolbar">
        <div className="segmented">
          <button
            className={!resolved ? "selected" : ""}
            onClick={() => showResolved(false)}
          >
            To revisit
          </button>
          <button
            className={resolved ? "selected" : ""}
            onClick={() => showResolved(true)}
          >
            Understood
          </button>
        </div>
        <button
          className="primary"
          disabled={!s.subjects.length}
          onClick={() =>
            form({
              title: "Something to revisit",
              fields: [
                subjectField(s, subject === "all" ? undefined : subject),
                {
                  name: "question",
                  label: "Question or concept",
                  type: "textarea",
                },
                { name: "answer", label: "Correct answer", type: "textarea" },
                {
                  name: "explanation",
                  label: "What I learned",
                  type: "textarea",
                  required: false,
                },
              ],
              save: (d) =>
                set((old) => ({
                  ...old,
                  mistakes: [
                    ...old.mistakes,
                    {
                      id: uid(),
                      subject: d.subject,
                      question: d.question,
                      answer: d.answer,
                      explanation: d.explanation,
                      resolved: false,
                    },
                  ],
                })),
            })
          }
        >
          <Plus size={16} />
          Add a learning moment
        </button>
      </div>
      {units.length > 0 && (
        <div
          className="unit-filter"
          role="group"
          aria-label="Filter by curriculum unit"
        >
          <button
            className={!units.includes(unit) ? "selected" : ""}
            aria-pressed={!units.includes(unit)}
            onClick={() => setUnit("")}
          >
            All units
          </button>
          {units.map((u) => (
            <button
              key={u}
              className={unit === u ? "selected" : ""}
              aria-pressed={unit === u}
              onClick={() => setUnit(u)}
            >
              {u} · {listed.filter((m) => m.unit === u).length}
            </button>
          ))}
        </div>
      )}
      <div className="grid-two">
        {mistakes.map((m) => (
          <Section
            key={m.id}
            title={m.question}
            action={<Tag>{subjectName(s, m.subject)}</Tag>}
          >
            {(m.unit || m.source) && (
              <div className="mistake-meta">
                {m.unit && <Tag color="lavender">{m.unit}</Tag>}
                {m.source && <Tag color="peach">From {m.source}</Tag>}
              </div>
            )}
            <div className="answer-block">
              <span className="tiny-caps">THE IDEA TO TAKE WITH YOU</span>
              <p>{m.answer}</p>
            </div>
            <p className="muted">{m.explanation}</p>
            <div className="row">
              <button
                onClick={() =>
                  set((old) => ({
                    ...old,
                    mistakes: old.mistakes.map((x) =>
                      x.id === m.id ? { ...x, resolved: !x.resolved } : x,
                    ),
                  }))
                }
              >
                <Check size={16} />
                {resolved ? "Revisit again" : "I understand this now"}
              </button>
              <button
                className="icon-button"
                aria-label="Delete learning moment"
                onClick={() =>
                  set((old) => ({
                    ...old,
                    mistakes: old.mistakes.filter((x) => x.id !== m.id),
                  }))
                }
              >
                <Trash2 size={16} />
              </button>
            </div>
          </Section>
        ))}
      </div>
      {!mistakes.length && (
        <Empty
          title={
            resolved
              ? "Understanding takes practice"
              : "A fresh page, not a perfect score"
          }
          description={
            resolved
              ? "Mark a learning moment as understood when you’re ready."
              : "Missed quiz questions land here automatically. Import a graded test or add one yourself."
          }
        />
      )}
    </>
  );
  const practice = pro && !resolved ? (
    <RecallPractice
      key={subject}
      items={mistakes}
      quizzes={s.quizzes}
      subjectName={(id) => subjectName(s, id)}
      resolve={(id) =>
        set((old) => ({
          ...old,
          mistakes: old.mistakes.map((m) =>
            m.id === id ? { ...m, resolved: true } : m,
          ),
        }))
      }
    >
      {bank}
    </RecallPractice>
  ) : (
    bank
  );
  return (
    <>
      {importer}
      {practice}
    </>
  );
}
function Insights() {
  const { s, set, subject, pro, form } = useApp();
  const [target, setTarget] = useState(85);
  const [finalWeight, setFinalWeight] = useState("30");
  const attempts = s.attempts.filter(
    (a) => subject === "all" || a.subject === subject,
  );
  const grades = s.grades.filter(
    (a) => subject === "all" || a.subject === subject,
  );
  const topics = mastery(attempts);
  const total = attempts.reduce((n, a) => n + a.total, 0);
  const right = attempts.reduce((n, a) => n + a.correct, 0);
  const last7 = Array.from({ length: 7 }, (_, i) => dateIn(i - 6));
  const daily = last7.map((d) =>
    s.sessions.filter((x) => x.date === d).reduce((n, x) => n + x.minutes, 0),
  );
  const max = Math.max(s.goal, ...daily, 1);
  const avg = gradeAverage(grades);
  return (
    <>
      <div className="stat-grid">
        <div className="stat">
          <span className="stat-icon sage">
            <TrendingUp size={18} />
          </span>
          <p>Quiz accuracy</p>
          <strong>
            {total ? Math.round((right / total) * 100) + "%" : "—"}
          </strong>
          <span>{countLabel(attempts.length, "quiz", "quizzes")} completed</span>
        </div>
        <div className="stat">
          <span className="stat-icon lavender">
            <Clock size={18} />
          </span>
          <p>This week’s focus</p>
          <strong>
            {daily.reduce((a, b) => a + b, 0)}
            <small> min</small>
          </strong>
          <span>Across all subjects</span>
        </div>
        <div className="stat">
          <span className="stat-icon peach">
            <Target size={18} />
          </span>
          <p>Grade average</p>
          <strong>{grades.length ? avg.toFixed(1) + "%" : "—"}</strong>
          <span>Weighted across selected grades</span>
        </div>
      </div>
      <Section
        title="Study minutes this week"
        action={<span className="muted small">Last 7 days · all subjects</span>}
      >
        <div
          className="bar-chart"
          role="img"
          aria-label={"Study minutes over last seven days: " + daily.join(", ")}
        >
          {last7.map((d, i) => (
            <div className="bar-column" key={d}>
              <strong>
                {daily[i]}
                <small>m</small>
              </strong>
              <div className="bar-space">
                <div
                  style={{ height: Math.max(2, (daily[i] / max) * 100) + "%" }}
                  className={d === today() ? "today" : ""}
                />
              </div>
              <span>
                {new Date(d + "T12:00:00").toLocaleDateString(undefined, {
                  weekday: "short",
                })}
              </span>
            </div>
          ))}
        </div>
      </Section>
      <Section
        title="Grade calculator"
        action={
          <button
            onClick={() =>
              form({
                title: "Add a grade",
                description:
                  "Weights can be percentages or relative weights. For final-grade scenarios, use percentages of the course total.",
                fields: [
                  subjectField(s, subject === "all" ? undefined : subject),
                  { name: "title", label: "Assessment name" },
                  {
                    name: "score",
                    label: "Score (%)",
                    type: "number",
                    min: 0,
                    max: 100,
                  },
                  {
                    name: "weight",
                    label: "Weight (%)",
                    type: "number",
                    min: 0.1,
                    max: 100,
                  },
                ],
                save: (d) =>
                  set((old) => ({
                    ...old,
                    grades: [
                      ...old.grades,
                      {
                        id: uid(),
                        subject: d.subject,
                        title: d.title,
                        score: Number(d.score),
                        weight: Number(d.weight),
                      },
                    ],
                  })),
              })
            }
            disabled={!s.subjects.length}
          >
            <Plus size={15} />
            Add grade
          </button>
        }
      >
        <div className="grade-list">
          {grades.map((g) => (
            <div className="grade-row" key={g.id}>
              <div>
                <strong>{g.title}</strong>
                <p>{subjectName(s, g.subject)}</p>
              </div>
              <span>{g.weight}% weight</span>
              <strong>{g.score}%</strong>
              <button
                className="icon-button"
                aria-label={"Delete " + g.title}
                onClick={() =>
                  set((old) => ({
                    ...old,
                    grades: old.grades.filter((x) => x.id !== g.id),
                  }))
                }
              >
                <Trash2 size={15} />
              </button>
            </div>
          ))}
        </div>
        {!grades.length && (
          <p className="muted">
            Add your assessments to calculate a weighted average.
          </p>
        )}
      </Section>
      <div className="grid-two">
        <Section title="Topic mastery" action={<Tag color="lavender">Pro</Tag>}>
          <ProGate title="Find your next lightbulb moment">
            {topics.length ? (
              topics.map((t) => (
                <div className="mastery-row" key={t.topic}>
                  <div>
                    <strong>{t.topic}</strong>
                    <span>
                      {t.value}% · {countLabel(t.total, "answer")}
                    </span>
                  </div>
                  <div className="progress-track">
                    <div style={{ width: t.value + "%" }} />
                  </div>
                </div>
              ))
            ) : (
              <p className="muted">
                Complete a quiz to discover which topics need a little more
                attention.
              </p>
            )}
          </ProGate>
        </Section>
        <Section
          title="Grade predictions"
          action={<Tag color="lavender">Pro</Tag>}
        >
          <ProGate title="See what’s possible">
            {subject === "all" ? (
              <p className="muted">
                Select one subject above for a meaningful course-grade
                prediction.
              </p>
            ) : (
              <>
                <label className="field">
                  Target course grade: {target}%
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={target}
                    onChange={(e) => setTarget(Number(e.target.value))}
                  />
                </label>
                <label className="field">
                  Remaining assessment weight (%)
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="any"
                    value={finalWeight}
                    onChange={(e) => setFinalWeight(e.target.value)}
                  />
                </label>
                <GradeOutlook
                  key={subject}
                  grades={grades}
                  target={target}
                  remaining={Number(finalWeight)}
                  average={avg}
                />
              </>
            )}
          </ProGate>
        </Section>
      </div>
      <Section
        title="Your knowledge map"
        action={<Tag color="lavender">Pro</Tag>}
      >
        <ProGate title="Connect the dots">
          <div className="knowledge-map">
            {s.subjects
              .filter((x) => subject === "all" || x.id === subject)
              .map((x) => {
                const qs = s.quizzes
                  .filter((q) => q.subject === x.id)
                  .flatMap((q) => q.questions);
                const ts = [...new Set(qs.map((q) => q.topic))];
                return (
                  <div className="knowledge-branch" key={x.id}>
                    <div className={"knowledge-root " + x.color}>
                      <BookOpen size={18} />
                      {x.name}
                    </div>
                    <div className="knowledge-leaves">
                      {ts.length ? (
                        ts.map((t) => (
                          <div key={t}>
                            <span className="map-connector" />
                            <span>{t}</span>
                            <Tag>
                              {topics.find((a) => a.topic === t)?.value ?? "—"}%
                            </Tag>
                          </div>
                        ))
                      ) : (
                        <p className="muted">
                          Add quiz topics to grow this branch.
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
          </div>
        </ProGate>
      </Section>
      <Section
        title="Learning history"
        action={<Tag color="lavender">Pro</Tag>}
      >
        <ProGate title="Understand your learning, in detail">
          <div className="grade-list">
            {attempts.length > 0 && (
              <LazyStudyTool>
                <WithStudyUnits>
                  {({ findStudyUnit }) => attempts
                    .slice(-15)
                    .reverse()
                    .map((a) => {
                      const { title, subject } = attemptLabels(
                        a,
                        s.quizzes.find((q) => q.id === a.quiz)?.title,
                        subjectName(s, a.subject),
                        findStudyUnit(a.quiz),
                      );
                      return (
                        <div className="grade-row" key={a.id}>
                          <strong>{title}</strong>
                          <span>
                            {subject} · {dateLabel(a.date)}
                          </span>
                          <strong>
                            {a.correct}/{a.total} ·{" "}
                            {Math.round((a.correct / a.total) * 100)}%
                          </strong>
                        </div>
                      );
                    })}
                </WithStudyUnits>
              </LazyStudyTool>
            )}
          </div>
          {!attempts.length && (
            <p className="muted">Your quiz results will appear here.</p>
          )}
        </ProGate>
      </Section>
    </>
  );
}
