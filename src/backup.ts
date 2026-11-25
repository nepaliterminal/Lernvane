import { validExam } from "./max/mock-exams/exam.ts";

type Row = Record<string, unknown>;
type Check = (value: unknown) => boolean;
const string: Check = (value) => typeof value === "string";
const bool: Check = (value) => typeof value === "boolean";
const finite: Check = Number.isFinite;
const calendarDate = (iso: string) => {
  const date = new Date(iso + "T00:00:00Z");
  return (
    Number.isFinite(date.getTime()) && date.toISOString().split("T")[0] === iso
  );
};
const day: Check = (value) =>
  typeof value === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  calendarDate(value);
const cardDue: Check = (value) => {
  if (day(value)) return true;
  // Long review intervals can produce five- or six-digit years in dateIn().
  if (typeof value !== "string" || !/^[1-9]\d{4,5}-\d{2}-\d{2}$/.test(value))
    return false;
  return calendarDate("+" + value.padStart(12, "0"));
};
const optional =
  (check: Check): Check =>
  (value) =>
    value === undefined || check(value);
const list =
  (check: Check): Check =>
  (value) =>
    Array.isArray(value) && value.every(check);
const fields = (schema: Record<string, Check>) => {
  const entries = Object.entries(schema);
  return (value: unknown): value is Row =>
    !!value &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    entries.every(([key, check]) => check((value as Row)[key]));
};

const studyItem = { id: string, subject: string };
const uniqueIds = (rows: Row[]) => {
  const ids = new Set<unknown>();
  return rows.every(({ id }) => {
    if (typeof id !== "string" || !id.trim() || ids.has(id)) return false;
    ids.add(id);
    return true;
  });
};
const note = fields({
  ...studyItem,
  title: string,
  body: string,
  updated: string,
  editedAt: optional(finite),
});
const strings = list(string);
const question = fields({
  id: string,
  prompt: string,
  topic: string,
  explanation: optional(string),
});
const quiz = fields({
  ...studyItem,
  title: string,
  questions: list(
    (q) =>
      question(q) &&
      Array.isArray(q.options) &&
      q.options.length >= 2 &&
      q.options.every(string) &&
      typeof q.answer === "number" &&
      Number.isInteger(q.answer) &&
      q.answer >= 0 &&
      q.answer < q.options.length,
  ),
});
const attempt = fields({
  ...studyItem,
  quiz: string,
  date: day,
  topics: list(fields({ topic: string, correct: bool })),
});
const collections: Record<string, Check> = {
  subjects: fields({
    id: string,
    name: string,
    color: string,
    exam: optional((value) => value === "" || day(value)),
  }),
  notes: note,
  guides: note,
  cards: fields({
    ...studyItem,
    front: string,
    back: string,
    due: cardDue,
    interval: finite,
    reviews: finite,
  }),
  quizzes: (value) =>
    quiz(value) &&
    Array.isArray(value.questions) &&
    value.questions.length > 0 &&
    uniqueIds(value.questions),
  attempts: (value) =>
    attempt(value) &&
    typeof value.total === "number" &&
    Number.isSafeInteger(value.total) &&
    value.total > 0 &&
    typeof value.correct === "number" &&
    Number.isSafeInteger(value.correct) &&
    value.correct >= 0 &&
    value.correct <= value.total,
  assignments: fields({
    ...studyItem,
    title: string,
    due: day,
    done: bool,
    type: string,
  }),
  grades: fields({
    ...studyItem,
    title: string,
    score: finite,
    weight: finite,
  }),
  mistakes: fields({
    ...studyItem,
    question: string,
    answer: string,
    explanation: optional(string),
    resolved: bool,
    options: optional(strings),
  }),
  sessions: fields({ date: day, minutes: finite }),
  plans: fields({
    ...studyItem,
    title: string,
    date: day,
    minutes: finite,
    done: bool,
  }),
};

export function invalidBackupSection(workspace: Row) {
  if (workspace.mockExam !== undefined && !validExam(workspace.mockExam))
    return "mockExam";
  if (!string(workspace.theme)) return "theme";
  if (
    !optional(
      fields({
        time: (v) =>
          typeof v === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(v),
        startsOn: day,
      }),
    )(workspace.dailyStudyReminder)
  )
    return "dailyStudyReminder";
  return Object.keys(collections).find((key) => {
    const rows = workspace[key];
    return (
      !Array.isArray(rows) ||
      !rows.every(collections[key]) ||
      (key !== "sessions" && !uniqueIds(rows))
    );
  });
}
