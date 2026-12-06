import { validExam } from "./max/mock-exams/schema.js";
import { validCurriculum } from "./curriculum-schema.js";
import { validReviewPackets } from "./review-packet-schema.js";

const string = (value) => typeof value === "string";
const bool = (value) => typeof value === "boolean";
const finite = Number.isFinite;
const calendarDate = (iso) => {
  const date = new Date(iso + "T00:00:00Z");
  return (
    Number.isFinite(date.getTime()) && date.toISOString().split("T")[0] === iso
  );
};
const day = (value) =>
  typeof value === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  calendarDate(value);
const cardDue = (value) => {
  if (day(value)) return true;
  // Long review intervals can produce five- or six-digit years in dateIn().
  if (typeof value !== "string" || !/^[1-9]\d{4,5}-\d{2}-\d{2}$/.test(value))
    return false;
  return calendarDate("+" + value.padStart(12, "0"));
};
const optional = (check) => (value) => value === undefined || check(value);
const list = (check) => (value) => Array.isArray(value) && value.every(check);
const fields = (schema) => {
  const entries = Object.entries(schema);
  return (value) =>
    !!value &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    entries.every(([key, check]) => check(value[key]));
};
const studyItem = { id: string, subject: string };
const uniqueIds = (rows) => {
  const ids = new Set();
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
  libraryLesson: optional(fields({ title: string, subject: string })),
});
const collections = {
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
    choiceLabels: optional(strings),
    unit: optional(string),
    studentAnswer: optional(string),
    source: optional(string),
  }),
  sessions: fields({ id: optional(string), date: day, minutes: finite }),
  plans: fields({
    ...studyItem,
    title: string,
    date: day,
    minutes: finite,
    done: bool,
  }),
};
export function invalidBackupSection(workspace) {
  if (workspace.curriculum !== undefined && !validCurriculum(workspace.curriculum)) return "curriculum";
  if (workspace.reviewPackets !== undefined && !validReviewPackets(workspace.reviewPackets)) return "reviewPackets";
  if (workspace.libraryNotes !== undefined && (!workspace.libraryNotes || typeof workspace.libraryNotes !== "object" || Array.isArray(workspace.libraryNotes) || !Object.entries(workspace.libraryNotes).every(([id, value]) => /^grade-[a-z0-9-]+$/.test(id) && typeof value === "string"))) return "libraryNotes";
  if (!optional(string)(workspace.libraryUnit)) return "libraryUnit";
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
