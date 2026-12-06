import { invalidBackupSection } from "../../backup-schema.js";
export const MAX_BACKUP_BYTES = 4 * 1024 * 1024;
export const BACKUP_REQUEST_BYTES = MAX_BACKUP_BYTES + 128;
// Export only study fields, even if a local file import added unknown properties.
const rows = (items, keys) =>
  items.map((item) =>
    Object.fromEntries(
      keys.filter((k) => item[k] !== undefined).map((k) => [k, item[k]]),
    ),
  );
export function studySnapshot(value, { trustArchivedExpiry = false } = {}) {
  const s = value;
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
  const exam = s.mockExam;
  const expired =
    exam &&
    !exam.submitted &&
    (exam.deadline <= Date.now() ||
      (trustArchivedExpiry && exam.expired === true));
  return {
    ...(s.curriculum
      ? {
          curriculum: Object.fromEntries(
            [
              "scope",
              "school",
              "county",
              "state",
              "grade",
              "course",
              "yearStart",
              "automatic",
              "weeksPerQuarter",
              "quarter",
              "week",
              "sourceName",
              "sourceUrl",
              "material",
              "currentTopic",
            ]
              .map((key) => [key, s.curriculum[key]])
              .concat([
                ...(s.curriculum.subjectId
                  ? [["subjectId", s.curriculum.subjectId]]
                  : []),
                ...(s.curriculum.orderChange
                  ? [
                      [
                        "orderChange",
                        {
                          studyingId: s.curriculum.orderChange.studyingId,
                          deferredId: s.curriculum.orderChange.deferredId,
                        },
                      ],
                    ]
                  : []),
                [
                  "units",
                  rows(s.curriculum.units, [
                    "id",
                    "title",
                    "detail",
                    "quarter",
                    "startWeek",
                    "endWeek",
                  ]),
                ],
              ]),
          ),
        }
      : {}),
    ...(exam && (exam.submitted || expired)
      ? {
          mockExam: {
            id: exam.id,
            label: exam.label,
            submitted: exam.submitted,
            ...(expired ? { expired: true } : {}),
            deadline: exam.deadline,
            answers: exam.answers,
            questions: rows(exam.questions, [
              "prompt",
              "options",
              "answer",
              "explanation",
            ]),
          },
        }
      : {}),
    ...(s.libraryNotes ? { libraryNotes: { ...s.libraryNotes } } : {}),
    ...(s.libraryUnit ? { libraryUnit: s.libraryUnit } : {}),
    ...(s.reviewPackets
      ? {
          reviewPackets: rows(s.reviewPackets, [
            "id",
            "subject",
            "testDate",
            "title",
            "text",
            "topics",
          ]),
        }
      : {}),
    name: s.name,
    theme: s.theme,
    goal: s.goal,
    ...(s.dailyStudyReminder
      ? {
          dailyStudyReminder: {
            time: s.dailyStudyReminder.time,
            startsOn: s.dailyStudyReminder.startsOn,
          },
        }
      : {}),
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
      "libraryLesson",
    ]).map((a) => ({
      ...a,
      topics: rows(a.topics, ["topic", "correct"]),
      ...(a.libraryLesson && {
        libraryLesson: { title: a.libraryLesson.title, subject: a.libraryLesson.subject },
      }),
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
      "unit",
      "studentAnswer",
      "source",
    ]),
    sessions: rows(s.sessions, ["id", "date", "minutes"]),
    plans: rows(s.plans, ["id", "subject", "title", "date", "minutes", "done"]),
  };
}
