import { invalidBackupSection } from "../../backup.ts";
import type { State } from "../../model";

export const MAX_BACKUP_BYTES = 4 * 1024 * 1024;
export const BACKUP_REQUEST_BYTES = MAX_BACKUP_BYTES + 128;

// Export only study fields, even if a local file import added unknown properties.
const rows = <T extends object, K extends keyof T>(items: T[], keys: K[]) =>
  items.map(
    (item) =>
      Object.fromEntries(
        keys.filter((k) => item[k] !== undefined).map((k) => [k, item[k]]),
      ) as Pick<T, K>,
  );

export function studySnapshot(value: unknown): State {
  const s = value as State;
  if (
    !s ||
    typeof s.name !== "string" ||
    !Number.isFinite(s.goal) ||
    s.goal <= 0 ||
    invalidBackupSection(s)
  )
    throw Error("Invalid workspace. Your data hasn’t been changed.");
  const offsets = s.classicCardOffsets;
  if (
    offsets !== undefined &&
    (!offsets ||
      typeof offsets !== "object" ||
      Array.isArray(offsets) ||
      !Object.values(offsets).every((n) => Number.isSafeInteger(n) && n >= 0))
  )
    throw Error("Invalid classic import progress.");
  return {
    name: s.name,
    theme: s.theme,
    goal: s.goal,
    ...(offsets ? { classicCardOffsets: offsets } : {}),
    subjects: rows(s.subjects, ["id", "name", "color", "exam"]),
    notes: rows(s.notes, [
      "id",
      "subject",
      "title",
      "body",
      "updated",
      "editedAt",
    ]),
    guides: rows(s.guides, [
      "id",
      "subject",
      "title",
      "body",
      "updated",
      "editedAt",
    ]),
    cards: rows(s.cards, [
      "id",
      "subject",
      "front",
      "back",
      "due",
      "interval",
      "reviews",
    ]),
    quizzes: rows(s.quizzes, ["id", "subject", "title", "questions"]).map(
      (q) => ({
        ...q,
        questions: rows(q.questions, [
          "id",
          "prompt",
          "options",
          "answer",
          "explanation",
          "topic",
        ]),
      }),
    ),
    attempts: rows(s.attempts, [
      "id",
      "quiz",
      "subject",
      "date",
      "correct",
      "total",
      "topics",
    ]).map((a) => ({
      ...a,
      topics: rows(a.topics, ["topic", "correct"]),
    })),
    assignments: rows(s.assignments, [
      "id",
      "subject",
      "title",
      "due",
      "done",
      "type",
    ]),
    grades: rows(s.grades, ["id", "subject", "title", "score", "weight"]),
    mistakes: rows(s.mistakes, [
      "id",
      "subject",
      "question",
      "answer",
      "options",
      "explanation",
      "resolved",
    ]),
    sessions: rows(s.sessions, ["id", "date", "minutes"]),
    plans: rows(s.plans, ["id", "subject", "title", "date", "minutes", "done"]),
  };
}

export function identifySessions(s: State, device: string): State {
  const occurrences = new Map<string, number>();
  return {
    ...s,
    sessions: s.sessions.map((session) => {
      if (session.id) return session;
      const tuple = JSON.stringify([session.date, session.minutes]);
      const n = occurrences.get(tuple) ?? 0;
      occurrences.set(tuple, n + 1);
      return { ...session, id: "legacy:" + device + ":" + tuple + ":" + n };
    }),
  };
}
