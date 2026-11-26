import type { State } from "./model";
import { isCardDue, localDay } from "./learning.js";
import { utcDay } from "./examCountdown.ts";

export function nextStudyStep(s: State, today: string) {
  const assignment = s.assignments
    .filter(
      (a) =>
        a.type === "Assignment" &&
        !a.done &&
        a.due <= today &&
        Number.isFinite(utcDay(a.due)),
    )
    .sort((a, b) => a.due.localeCompare(b.due))[0];
  if (assignment) {
    const subject = s.subjects.find((s) => s.id === assignment.subject);
    const days = utcDay(today) - utcDay(assignment.due);
    const timing = days ? `${days} day${days === 1 ? "" : "s"} overdue` : "due today";
    return {
      title: assignment.title,
      detail: `Your assignment${subject ? " for " + subject.name : ""} is ${timing}.`,
      action: "Open assignment in Planner",
      page: "Planner",
      date: assignment.due,
    };
  }
  const plan = s.plans
    .filter((p) => !p.done && p.date <= today)
    .sort((a, b) => a.date.localeCompare(b.date))[0];
  if (plan)
    return {
      title: plan.title,
      detail: `Your revision plan has a ${plan.minutes}-minute session ready.`,
      action: "Open revision plan",
      page: "Planner",
      date: plan.date,
    };
  const due = s.cards.filter((c) => isCardDue(c.due, today)).length;
  if (due)
    return {
      title: "Bring it back to mind.",
      detail: `${due} flashcard${due === 1 ? " is" : "s are"} due for spaced review.`,
      action: "Review due cards",
      page: "Flashcards",
    };
  const missed = s.mistakes.filter((m) => !m.resolved).length;
  if (missed)
    return {
      title: "Take a second look.",
      detail: `You have ${missed} missed question${missed === 1 ? "" : "s"} to revisit in your mistake bank.`,
      action: "Revisit mistakes",
      page: "Mistake bank",
    };
  if (!s.subjects.length)
    return {
      title: "What are you studying?",
      detail:
        "Add your first subject. Your study desk will use your cards, mistakes and revision plan to suggest what to do next.",
      action: "Add a subject",
      page: "Subjects",
    };
  return {
    title: "Make time for revision.",
    detail: s.plans.some((p) => !p.done)
      ? "Nothing is due for review today. Look ahead to your next planned session."
      : "Build a revision plan around your subjects, quiz results and exam dates.",
    action: "Open revision planner",
    page: "Planner",
  };
}

export function studyWeek(sessions: State["sessions"], today: string) {
  const end = new Date(today + "T12:00:00");
  const totals = new Map<string, number>();
  for (const { date, minutes } of sessions)
    totals.set(date, (totals.get(date) || 0) + minutes);
  return Array.from({ length: 7 }, (_, i) => {
    const day = new Date(end);
    day.setDate(day.getDate() - 6 + i);
    const date = localDay(day);
    return { day, minutes: totals.get(date) || 0 };
  });
}
