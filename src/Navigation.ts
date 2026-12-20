import { useCallback, useEffect, useRef, useState } from "react";
import {
  LayoutDashboard,
  BookOpen,
  Upload,
  GraduationCap,
  CalendarDays,
  NotebookPen,
  Layers,
  Brain,
  Timer,
  ListChecks,
  ChartNoAxesCombined,
  Coins,
} from "lucide-react";
import type { DeskTarget } from "./sunset/StudyDesk";
import type { createQuizExitGuard } from "./quizExit";
import type { createToolExitGuard } from "./maxTools";
import { trialCampaign } from "../docs/trial-link.js";

export const nav = [
  ["Overview", LayoutDashboard],
  ["Study Library", BookOpen],
  ["Review packets", Upload],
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
export const phoneNav = [
  ["Overview", "Home", LayoutDashboard],
  ["Notes", "Notes", NotebookPen],
  ["Flashcards", "Cards", Layers],
  ["Planner", "Planner", CalendarDays],
] as const;

type Destination = DeskTarget & { day?: string; unitId?: string };
const views = [...nav.map(([name]) => name), "Plans", "Settings", "Max desk"];
const slug = (name: string) => name.toLowerCase().replaceAll(" ", "-");

export function initialView(search = location.search) {
  const params = new URLSearchParams(search);
  const view = views.find((name) => slug(name) === params.get("view"));
  if (view) return view;
  if (params.has("class-pacing")) return "Class pacing";
  if (params.has("coach")) return "Curriculum coach";
  if (params.has("crams")) return "Crams";
  if (params.has("plans") || params.get("promo_campaign") === trialCampaign)
    return "Plans";
  return "Overview";
}

// Only the view name is shareable. Never put note text, quiz answers, subject
// names, invite tokens or packet contents into a new history entry.
export function viewUrl(name: string, href = location.href) {
  const url = new URL(href);
  for (const key of ["class-pacing", "coach", "crams", "plans", "sunset"])
    url.searchParams.delete(key);
  url.hash = "";
  url.searchParams.set("view", slug(name));
  return url;
}

export function useWorkspaceNavigation(
  quiz: ReturnType<typeof createQuizExitGuard>,
  tool: ReturnType<typeof createToolExitGuard>,
) {
  const [page, setPage] = useState(() => initialView());
  const [destination, setDestination] = useState<Destination>();
  const position = useRef<number>(history.state?.studyIndex ?? 0);
  const current = useRef(page);
  const show = useCallback((next: string, target?: Destination) => {
    current.current = next;
    setDestination(target);
    setPage(next);
    window.scrollTo(0, 0);
  }, []);

  const resetView = useCallback(
    (next: string) => {
      if (initialView() !== next)
        history.replaceState(
          { studyIndex: position.current },
          "",
          viewUrl(next),
        );
      show(next);
    },
    [show],
  );

  const go = useCallback(
    (next: string, target?: Destination) => {
      if (!views.includes(next)) return;
      const navigate = () => {
        if (next !== "Max desk" && !tool.canLeave()) return;
        if (current.current !== next) {
          history.pushState(
            { studyIndex: ++position.current },
            "",
            viewUrl(next),
          );
        }
        show(next, target);
      };
      if (next === current.current && next !== "Study Library") navigate();
      else quiz.requestLeave(navigate);
    },
    [show, quiz, tool],
  );

  useEffect(() => {
    const url = new URL(location.href);
    if (url.searchParams.get("demo") === "ready") url.searchParams.set("demo", "");
    history.replaceState(
      { ...history.state, studyIndex: position.current },
      "",
      url,
    );
    function pop(event: PopStateEvent) {
      const next = initialView();
      const index = event.state?.studyIndex;
      if (next === current.current) {
        if (typeof index === "number") position.current = index;
        return;
      }
      const undo = () => {
        if (typeof index === "number" && index !== position.current)
          history.go(position.current - index);
        else
          history.replaceState(
            { studyIndex: position.current },
            "",
            viewUrl(current.current),
          );
      };
      quiz.requestLeave(() => {
        if (!tool.canLeave()) return undo();
        if (typeof index === "number") position.current = index;
        show(next);
      }, undo);
    }
    window.addEventListener("popstate", pop);
    return () => window.removeEventListener("popstate", pop);
  }, [quiz, tool, show]);
  return { page, go, destination, setDestination, resetView };
}
