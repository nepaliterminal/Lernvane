import { demoBattle, demoState, demoWorkspaceKey, isDemoLink } from "./demo";
import { demoEditsMaterial, demoReadOnlyMessage } from "./demoGuard";
import React, { lazy, useCallback, useEffect, useRef, useState } from "react";
import BrandMark from "./BrandMark";
import { upsertReviewPacket, workspacePackets } from "./reviewPacket";
import {
  ArrowUpRight,
  BookOpen,
  Compass,
  Menu,
  MoreHorizontal,
  Settings,
  SlidersHorizontal,
  Star,
  Sun,
  X,
  Brain,
  RotateCcw,
  LogOut,
} from "lucide-react";
import {
  State,
  Card,
  Quiz,
  Question,
  uid,
  today,
  initialState,
  mastery,
} from "./model";
import { aiBucket } from "../docs/ai-policy.js";
import { requestCramlyAI } from "../docs/generator.js";
import { AISettings, defaultSettings, priority, studyAI, textAI } from "./ai";
import { FIREBASE_CONFIG } from "../docs/firebase-config.js";
import { isPro } from "../docs/study-data.js";
import ClassPacing from "./ClassPacing";
import { createToolExitGuard } from "./maxTools";
import {
  nav,
  phoneNav,
  useWorkspaceNavigation,
  initialView,
} from "./Navigation";
import { createQuizExitGuard } from "./quizExit";
import { appendNoteFile } from "./noteImport";
import { resolveQuestionTopic } from "./quizDebrief";
import LazyStudyTool, { LazyStudyToolQuizExit } from "./LazyStudyTool";
import { securityRequest } from "./security";
import { reportActiveWeek } from "../docs/usage.js";
import { watchPresence } from "../docs/presence.js";
import { billingRequest } from "../docs/billing.js";
import { useBilling } from "./useBilling";
import { workspacePlanLabel } from "./workspace-plan.js";
import { countLabel } from "./countLabel";
import { replaceWorkspace, saveWorkspace } from "./workspace-storage.js";
import { finishTimer } from "./focus-timer.js";
import { FocusTimerProvider, type FocusReward } from "./FocusTimer";
import { useCrams } from "./useCrams";
import {
  clearPaidResults,
  paidResultsChanged,
  whenPurchasesIdle,
} from "./paidStudy.js";
import { Skyline } from "./sunset/Skyline";
import {
  loadLibrary,
  WithStudyUnits,
  type FormSpec,
  type AIUsage,
  Ctx,
  FormDialog,
} from "./WorkspaceUI";
import { readJSON, validState, legacy } from "./workspaceFiles";
import { Overview } from "./Overview";
import { Subjects } from "./Subjects";
import { Notes } from "./Notes";
import { Studio } from "./Studio";
import { Plans } from "./Plans";
import { Preferences } from "./Settings";
import { Flashcards } from "./Flashcards";
import { LibraryPage, Quizzes } from "./Quizzes";
import { Planner } from "./StudyPlanner";
import { Focus } from "./Focus";
import { Mistakes, Insights } from "./StudyResults";

const ReviewPackets = lazy(() => import("./ReviewPackets"));

const Crams = lazy(() => import("./Crams"));

const CurriculumCoach = lazy(() => import("./CurriculumCoach"));

const loadMaxDesk = () => import("./MaxDesk");

const MaxDesk = lazy(loadMaxDesk);

const MaxBackground = lazy(() =>
  loadMaxDesk().then(({ MaxBackground }) => ({ default: MaxBackground })),
);

const PaidResults = lazy(() => import("./PaidResults"));

function restore(key: string): State {
  const saved = readJSON(key, null);
  if (validState(saved)) {
    // The sunset link opens this appearance without writing to browser storage on login.
    return new URLSearchParams(location.search).has("sunset")
      ? { ...saved, theme: "dark" }
      : saved;
  }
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

export function App() {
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
  const [spec, form] = useState<FormSpec | null>(null);
  const [quizExit] = useState(() =>
    createQuizExitGuard((leave, stay) => {
      form({
        title: "Leave this quiz?",
        description: "Your answers will be lost if you leave now.",
        fields: [],
        submitLabel: "Leave quiz",
        save: leave,
        cancel: stay,
      });
    }),
  );
  const [toolExit] = useState(createToolExitGuard);
  const [s, rawSet] = useState<State>(() =>
    demo ? restoreDemo() : restore("cramly:workspace:guest"),
  );
  const { page, go, destination, setDestination, resetView } =
    useWorkspaceNavigation(quizExit, toolExit);
  const [folder, selectFolder] = useState("");
  const [subjectFilter, setSubject] = useState("all");
  const subject = destination?.subject ?? subjectFilter;
  const [bannerOpen, setBannerOpen] = useState(true);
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

  const [settings, saveSettings] = useState<AISettings>(() => {
    // The demo generates locally so it never touches a visitor's real AI settings or quota.
    if (demo) return { provider: "offline" };
    const saved = readJSON("cramly:ai", null) ?? legacy().settings;
    return saved?.provider === "offline"
      ? { provider: "offline" }
      : defaultSettings;
  });
  const setSettings: typeof saveSettings = demo ? () => {} : saveSettings;
  const [aiUsage, setAIUsage] = useState<{ key: string; remaining: AIUsage }>();
  const [access, setAccess] = useState<any>(() => {
    const saved = readJSON("cramly:access", legacy().access);
    return saved?.remote ? null : saved;
  });
  const [maxCodeGrant, setMaxCodeGrant] = useState<{
    uid: string;
    expiresAt: number;
  } | null>(null);
  const [verifiedRemote, setVerifiedRemote] = useState(false);
  const [sessionTick, setSessionTick] = useState(0);
  const [billingEnabled, setBillingEnabled] = useState(false);
  const [maxCheckout, setMaxCheckout] = useState(false);
  const [cramsEnabled, setCramsEnabled] = useState(false);
  const [authReady, setAuthReady] = useState(demo);
  const billingUser =
    account && account.uid === authSDK?.instance.currentUser?.uid
      ? authSDK.instance.currentUser
      : null;
  useEffect(() => {
    if (billingUser && !demo) return watchPresence(billingUser);
  }, [billingUser, demo]);
  const { billing, refresh: refreshBilling } = useBilling(
    billingEnabled,
    billingUser,
  );
  const crams = useCrams(cramsEnabled, billingUser);
  const reward = useCallback<FocusReward>(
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
    if (!authReady) return;
    let live = true;
    let checking = false;
    setVerifiedRemote(false);
    setAccess((old: any) => (old?.remote ? null : old));
    async function refreshAccess() {
      if (checking) return;
      checking = true;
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
        setMaxCodeGrant(
          account?.uid && result.maxCodeExpiresAt > Date.now()
            ? { uid: account.uid, expiresAt: result.maxCodeExpiresAt }
            : null,
        );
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
            localStorage.setItem(
              "cramly:access",
              JSON.stringify(result.access),
            );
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
      } finally {
        checking = false;
      }
    }
    refreshAccess();
    window.addEventListener("focus", refreshAccess);
    return () => {
      live = false;
      window.removeEventListener("focus", refreshAccess);
    };
  }, [account?.uid, billingUser, sessionTick, authReady, demo]);
  const [preview, setPreview] = useState(
    () =>
      sessionStorage.getItem("cramly:pro-preview") === "true" &&
      import.meta.env.VITE_ENABLE_PRO_PREVIEW === "true",
  );
  const [now, setNow] = useState(Date.now());
  // The demo shows the Free plan so visitors cannot use paid tools without an account.
  const maxCodeExpiresAt =
    !demo &&
    maxCodeGrant &&
    account?.uid === maxCodeGrant.uid &&
    maxCodeGrant.expiresAt > now
      ? maxCodeGrant.expiresAt
      : null;
  const max =
    !demo &&
    (maxCodeExpiresAt !== null ||
      (billing?.plan === "max" && billing.expiresAt > now));
  const pro =
    !demo &&
    ((isPro(access, now) && (!access?.remote || verifiedRemote)) ||
      (billing?.expiresAt ?? 0) > now ||
      max ||
      preview);
  const codeAccess =
    !demo && isPro(access, now) && (!access?.remote || verifiedRemote);
  const paidPlan = billing && billing.expiresAt > now ? billing.plan : null;
  const billingLoading = billingEnabled && !!billingUser && !billing;
  const planLabel = workspacePlanLabel({
    demo,
    paidPlan,
    codeAccess,
    preview,
    billingLoading,
    maxCodeAccess: maxCodeExpiresAt !== null,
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
      setAuthReady(true);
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
          setAuthReady(true);
          setAccount(next);
          const nextKey = next
            ? "cramly:workspace:" + next.uid
            : "cramly:workspace:guest";
          if (nextKey === workspace.current.key) return;
          // Invalidate in-flight edits before changing to another private workspace.
          workspace.current = { key: nextKey };
          selectFolder("");
          rawSet(restore(nextKey));
          if (next && location.search === "?sunset") {
            history.replaceState(
              history.state,
              "",
              location.pathname + location.hash,
            );
          }
          setSubject("all");
          setDestination(undefined);
          form(null);
          resetView(initialView());
          setMobile(false);
          notify("");
        });
      } catch {
        if (live) setAuthReady(true);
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
  function signIn() {
    quizExit.requestLeave(() => void startSignIn());
  }
  async function startSignIn() {
    if (demo) {
      location.assign("/signin?signup");
      return;
    }
    if (!authSDK) {
      notify(
        authStatus || "Google sign-in is still loading. Try again shortly.",
      );
      return;
    }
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
      notify("Signed in. This device’s workspace is ready.");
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
      if (identity === workspace.current)
        setAIUsage({ key: identity.key, remaining });
    } catch {
      if (identity === workspace.current) setAIUsage(undefined);
    }
  }, [billingUser, identity]);
  useEffect(() => {
    if (
      !["AI studio", "Curriculum coach"].includes(page) ||
      settings.provider === "offline"
    )
      return;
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
    if (!pro && aiBucket(kind) !== "tutor")
      throw Error("This tool requires Lernvane Pro.");
    try {
      const result = await priority(pro, async () =>
        textAI(
          kind,
          context,
          message,
          settings,
          settings.provider === "cloud"
            ? await billingUser?.getIdToken()
            : undefined,
        ),
      );
      if (identity !== workspace.current)
        throw Error(
          "The workspace changed. Run the request again in this workspace.",
        );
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
        settings.provider === "cloud"
          ? await billingUser?.getIdToken()
          : undefined,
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
      return await new Promise<boolean>((resolve) =>
        form({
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
        }),
      );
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
    signedIn: !!billingUser,
    quizExit,
    workspaceKey: key,
    addNoteFile: (id: string, text: string) => {
      if (demo) return notify(demoReadOnlyMessage);
      rawSet((current) => {
        if (workspace.current !== identity) return current;
        const result = appendNoteFile(
          current,
          id,
          text,
          today(),
          Date.now(),
          persist,
        );
        if (result.message) notify(result.message);
        return result.state;
      });
    },
    wallet: crams.wallet,
    walletAction: crams.act,
    s,
    saveLabel:
      "unsavedBase" in identity
        ? "Changes not saved. Back up in Settings before leaving."
        : "Saved on this device",
    set,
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
    setSubject: (id: string) => {
      setDestination(undefined);
      setSubject(id);
    },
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
    if (
      workspace.current !== identity ||
      !confirm(
        "Replace this account’s workspace on this device with the backup?",
      )
    )
      return;
    const outcome = replaceWorkspace(workspace, identity, next);
    if (outcome === "stale") return;
    if (outcome !== "saved") {
      notify(
        outcome === "conflict"
          ? "Backup not restored: another tab changed this workspace. Export your current work before reloading."
          : "Backup not restored: storage is full or unavailable. Your current workspace is unchanged.",
      );
      return;
    }
    rawSet(next);
    setSubject("all");
    setDestination(undefined);
    notify("Backup restored.");
  }
  function updateReviewPackets(
    update: (current: State) => { state: State } | { error: string },
  ) {
    if (demo) return demoReadOnlyMessage;
    if (workspace.current !== identity)
      return "This workspace changed. Reopen the packet to continue.";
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
  const maxProps =
    max && billingUser
      ? {
          s,
          set,
          restoreBackup,
          subject,
          settings,
          runAI,
          makeSet,
          notify,
          go,
          toolExit,
          user: billingUser,
        }
      : null;
  const packetProps = {
    packets: workspacePackets(s.reviewPackets, s.subjects),
    subjects: s.subjects,
    phoneUser: billingUser ?? undefined,
    savePacket: (packet: import("./reviewPacket").ReviewPacket) =>
      updateReviewPackets((old) => upsertReviewPacket(old, packet)),
    removePacket: (id: string) =>
      updateReviewPackets((old) => ({
        state: {
          ...old,
          reviewPackets: old.reviewPackets?.filter((p) => p.id !== id),
        },
      })),
    openSubjects: () => go("Subjects"),
  };
  const views: Record<string, React.ReactNode> = {
    "Review packets": (
      <ReviewPackets
        {...packetProps}
        today={today()}
        defaultSubject={destination?.subject}
        initialPacketId={destination?.packetId}
        startAdding={destination?.addPacket}
        save={packetProps.savePacket}
        remove={packetProps.removePacket}
      />
    ),
    "Max desk": maxProps ? (
      <MaxDesk {...maxProps} />
    ) : (
      <button onClick={() => go("Plans")}>Explore Lernvane Max</button>
    ),
    Overview: (
      <Overview
        folder={folder}
        selectFolder={selectFolder}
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
    "Class pacing": (
      <ClassPacing
        user={billingUser}
        signIn={signIn}
        authBusy={authBusy}
        quizzes={s.quizzes}
        demoBattle={demo ? demoBattle() : undefined}
      />
    ),
    "Curriculum coach": (
      <CurriculumCoach
        key={key}
        profile={s.curriculum}
        {...packetProps}
        mistakes={s.mistakes}
        initialPacketId={destination?.packetId}
        initialQuestion={destination?.question}
        save={(curriculum) => {
          set((old) => ({ ...old, curriculum }));
          notify("Curriculum saved. Your coach will use this context.");
        }}
        runAI={runAI}
        allowance={remainingAI("curriculum-coach")}
        offline={settings.provider === "offline"}
        offlineHint={
          demo ? "Create a free account to chat with the coach." : undefined
        }
        sessionTitles={s.plans
          .filter((p) => p.date === today())
          .map((p) => p.title)}
        addSession={(title) => {
          set((old) =>
            old.plans.some((p) => p.title === title && p.date === today())
              ? old
              : {
                  ...old,
                  plans: [
                    ...old.plans,
                    {
                      id: uid(),
                      subject: "",
                      title,
                      date: today(),
                      minutes: 25,
                      done: false,
                    },
                  ],
                },
          );
          notify("Study session added to today’s planner.");
        }}
        openPlanner={() => go("Planner")}
      />
    ),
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
        maxCodeToken={() =>
          billingUser?.getIdToken() ??
          Promise.reject(Error("Sign in to redeem a Max code."))
        }
        setMaxCodeExpiresAt={(expiresAt) => {
          if (
            account?.uid &&
            authSDK?.instance.currentUser?.uid === account.uid
          ) {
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
      <div
        className={
          max
            ? "app-shell pro-workspace max-workspace"
            : pro
              ? "app-shell pro-workspace"
              : "app-shell"
        }
      >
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
            {pro && (
              <span className="pro-brand-seal">{max ? "Max" : "Pro"}</span>
            )}
          </a>
          <div className="mobile-tools-heading">
            <h2 id="mobile-tools-title">Study tools</h2>
          </div>
          <button className="menu-close" onClick={() => setMobile(false)}>
            <X size={18} /> Close menu
          </button>
          <div className="workspace-label">WORKSPACE</div>
          <nav aria-label="Study tools">
            {max && (
              <button
                className={"nav-item" + (page === "Max desk" ? " active" : "")}
                aria-current={page === "Max desk" ? "page" : undefined}
                onClick={() => {
                  go("Max desk");
                  setMobile(false);
                }}
              >
                <Star size={19} />
                Max desk
              </button>
            )}
            {nav
              .filter(([label]) => label !== "Crams" || cramsEnabled)
              .map(([label, Icon]) => (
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
                    onPointerEnter={
                      label === "Study Library"
                        ? () => void loadLibrary().catch(() => {})
                        : undefined
                    }
                    onFocus={
                      label === "Study Library"
                        ? () => void loadLibrary().catch(() => {})
                        : undefined
                    }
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
              <span className="tiny-caps">
                {max ? "Lernvane Max" : "Lernvane Pro"}
              </span>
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
              aria-current={page === "Settings" ? "page" : undefined}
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
                <strong>
                  {account
                    ? displayName
                    : demo
                      ? s.name + " · sample"
                      : "Your workspace"}
                </strong>
                <span>{planLabel}</span>
              </div>
              <button
                className="icon-button"
                aria-label={
                  account
                    ? "Sign out"
                    : demo
                      ? "Create a Lernvane account"
                      : "Sign in with Google"
                }
                disabled={authBusy}
                onClick={
                  account
                    ? () =>
                        quizExit.requestLeave(async () => {
                          if (!toolExit.canLeave()) return;
                          try {
                            const response = await fetch("/api/security", {
                              method: "POST",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({ action: "logout" }),
                            });
                            if (!response.ok)
                              throw Error("Could not end session.");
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
                        })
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
          {demo && bannerOpen && (
            <div
              className="demo-banner"
              role="region"
              aria-label="Demo workspace"
            >
              <p>
                <strong>{s.name}’s demo</strong>
                <span className="demo-copy">
                  {" "}
                  · Practice with sample material.
                </span>
              </p>
              <div className="demo-banner-actions">
                <button
                  aria-label="Try Quiz Battle"
                  title="Try Quiz Battle"
                  onClick={() => go("Class pacing")}
                >
                  <Brain size={17} aria-hidden="true" />
                  <span className="demo-label">Try Quiz Battle</span>
                </button>
                <button
                  aria-label="Reset demo"
                  title="Reset demo"
                  onClick={() =>
                    quizExit.requestLeave(() => {
                      if (!toolExit.canLeave()) return;
                      const fresh = demoState();
                      workspace.current = { key };
                      if (saveWorkspace(workspace.current, fresh) !== "saved")
                        notify(
                          "Storage is unavailable. The demo resets when you reload.",
                        );
                      rawSet(fresh);
                      setSubject("all");
                      setDestination(undefined);
                      selectFolder("");
                      resetView("Overview");
                      notify("Demo reset to the original sample workspace.");
                    })
                  }
                >
                  <RotateCcw size={15} aria-hidden="true" />
                  <span className="demo-label">Reset demo</span>
                </button>
                <a
                  className="primary"
                  href="/signin?signup"
                  onClick={(event) => {
                    if (
                      event.metaKey ||
                      event.ctrlKey ||
                      event.shiftKey ||
                      event.altKey
                    )
                      return;
                    event.preventDefault();
                    signIn();
                  }}
                >
                  Sign up
                </a>
                <button
                  className="icon-button"
                  aria-label="Dismiss demo banner"
                  onClick={() => setBannerOpen(false)}
                >
                  <X size={16} />
                </button>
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
                aria-label={
                  s.theme === "dark"
                    ? "Switch to light mode"
                    : "Switch to sunset mode"
                }
                title={s.theme === "dark" ? "Light" : "Sunset"}
                onClick={() =>
                  set((old) => ({
                    ...old,
                    theme: old.theme === "dark" ? "light" : "dark",
                  }))
                }
              >
                <Sun size={19} />
                {s.theme !== "dark" && (
                  <span className="sunset-label">Sunset</span>
                )}
              </button>
              <button className="plan-pill" onClick={() => go("Plans")}>
                {pro && <Compass size={15} aria-hidden="true" />}
                {planLabel}
              </button>
            </div>
          </header>
          {page === "Overview" && (
            <div className="sky-band">
              <Skyline />
            </div>
          )}
          <main id="main" tabIndex={-1}>
            {page !== "Overview" && (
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
                          "Study Library":
                            "Browse lessons and practice by grade and subject.",
                          "Review packets":
                            "Read a PDF or photo and mark the questions you want to practice.",
                          "Curriculum coach":
                            "Study with your school’s curriculum, one week at a time.",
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
                          "Max desk":
                            "Open your Max tools and early-access releases.",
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
            )}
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
            <FocusTimerProvider
              s={s}
              set={set}
              reward={reward}
              onFocusElapsed={onFocusElapsed}
            >
              <LazyStudyTool
                key={page}
                fallback={
                  page === "Study Library" ? (
                    <p role="status" className="lesson-loading">
                      Loading lessons…
                    </p>
                  ) : undefined
                }
              >
                {page !== "Focus" && (views[page] || views.Overview)}
              </LazyStudyTool>
              <div hidden={page !== "Focus"}>
                <Focus
                  requestedSubject={
                    page === "Focus" ? destination?.subject : undefined
                  }
                />
              </div>
            </FocusTimerProvider>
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
