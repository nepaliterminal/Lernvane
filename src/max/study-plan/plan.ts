import type { State, StudyPlan, Subject } from "../../model";
import { isCardDue, localDay } from "../../learning.js";
import { topicBreakdown } from "../../quizDebrief.ts";
import { countLabel } from "../../countLabel.ts";

export type PlanMode = "daily" | "cram";

export function shiftDay(day: string, offset: number): string {
  const date = new Date(day + "T12:00:00");
  date.setDate(date.getDate() + offset);
  return localDay(date);
}

export function nextExam(s: State, subject: Subject, from: string) {
  return [
    subject.exam,
    ...s.assignments
      .filter((a) => a.subject === subject.id && !a.done && a.type === "Exam")
      .map((a) => a.due),
  ]
    .filter((day) => day && day >= from)
    .sort()[0];
}

export function rankedTopics(s: State, subject: string) {
  return topicBreakdown(
    s.attempts.filter((a) => a.subject === subject).flatMap((a) => a.topics),
  ).sort(
    (a, b) =>
      a.right / a.total - b.right / b.total ||
      b.total - a.total ||
      a.topic.localeCompare(b.topic),
  );
}

export function planKey(mode: PlanMode, subject: string, day: string) {
  return "max-study:" + JSON.stringify([mode, subject, day]) + ":";
}

function blocks(
  mode: PlanMode,
  subject: string,
  date: string,
  titles: string[],
  durations: number[],
): StudyPlan[] {
  return titles.map((title, i) => ({
    id: planKey(mode, subject, date) + i,
    title,
    subject,
    date,
    minutes: durations[i],
    done: false,
  }));
}

export function dailyPlan(s: State, subject: Subject, day: string) {
  const tasks: string[] = [];
  const weekEnd = shiftDay(day, 7);
  const upcoming = s.assignments
    .filter(
      (a) =>
        a.subject === subject.id &&
        !a.done &&
        a.due <= weekEnd &&
        (a.type !== "Exam" || a.due >= day),
    )
    .sort((a, b) => a.due.localeCompare(b.due))[0];
  if (upcoming)
    tasks.push(
      (upcoming.type === "Exam" ? "Prepare for " : "Work on ") + upcoming.title,
    );
  else if (subject.exam >= day && subject.exam <= weekEnd)
    tasks.push("Practice for your " + subject.name + " exam");
  const weak = rankedTopics(s, subject.id).find((t) => t.right < t.total);
  if (weak) tasks.push("Recall " + weak.topic + " without your notes");
  if (s.cards.some((c) => c.subject === subject.id && isCardDue(c.due, day)))
    tasks.push("Review your due flashcards");
  if (s.mistakes.some((m) => m.subject === subject.id && !m.resolved))
    tasks.push("Retry questions from your mistake bank");
  const note = s.notes
    .filter((n) => n.subject === subject.id)
    .sort((a, b) => b.updated.localeCompare(a.updated))[0];
  tasks.push(
    note
      ? "Explain " + note.title + " in your own words"
      : "Write a recall sheet for " + subject.name,
  );
  tasks.push("Test yourself and check your answers");
  const minutes = Number.isFinite(s.goal)
    ? Math.max(1, Math.min(1440, Math.round(s.goal)))
    : 60;
  const titles = tasks.slice(0, Math.min(3, minutes));
  return blocks(
    "daily",
    subject.id,
    day,
    titles,
    titles.map(
      (_, i) =>
        Math.floor(minutes / titles.length) +
        Number(i < minutes % titles.length),
    ),
  );
}

export function cramPlan(s: State, subject: Subject, day: string) {
  const ranked = rankedTopics(s, subject.id);
  const weak = ranked.filter((t) => t.right < t.total).map((t) => t.topic);
  const known = s.quizzes
    .filter((q) => q.subject === subject.id)
    .flatMap((q) => q.questions.map((q) => q.topic.trim()))
    .filter(Boolean);
  const topics = weak.length
    ? weak
    : [...new Set([...ranked.map((t) => t.topic), ...known])];
  const first = topics[0] || subject.name;
  const titles = [
    "Recall " + first + " from memory, then check your notes",
    "Work through practice questions on " + (topics[1] || first),
    "Do a closed-book self-test on " + (topics[2] || first),
  ];
  return {
    plans: blocks("cram", subject.id, day, titles, [30, 20, 10]),
    reason: weak.length
      ? `Start with ${first}: ${ranked[0].right} of ${countLabel(ranked[0].total, "quiz answer")} correct. Lower accuracy comes first.`
      : ranked.length
        ? "No missed topics in your quiz history. Keep familiar material fresh with a practice run."
        : "No scored topics yet. This starter plan uses your quiz topics or subject until you have results.",
  };
}

export function saveBlocks(existing: StudyPlan[], plans: StudyPlan[]) {
  if (!plans.length) return existing;
  // Saving again must not replace completed blocks or resurrect a deleted block.
  const prefix = plans[0].id.slice(0, plans[0].id.lastIndexOf(":") + 1);
  return existing.some((p) => p.id.startsWith(prefix))
    ? existing
    : [...existing, ...plans];
}
