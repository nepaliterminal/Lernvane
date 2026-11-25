import test from "node:test";
import assert from "node:assert/strict";
import { initialState, dateIn } from "../src/model.ts";
import { nextReview } from "../src/learning.js";
import { invalidBackupSection } from "../src/backup.ts";

const item = { id: "1", subject: "math" };
const date = "2026-01-01";
const note = { ...item, title: "Notes", body: "", updated: date };
const question = {
  id: "q1",
  prompt: "Value?",
  options: ["1", "2"],
  answer: 0,
  topic: "Math",
};
const quiz = { ...item, title: "Quiz", questions: [question] };
test("IDs must be distinct within a collection, not across collections", () => {
  assert.equal(
    invalidBackupSection({
      ...full,
      subjects: [full.subjects[0], full.subjects[0]],
    }),
    "subjects",
  );
  assert.equal(
    invalidBackupSection({
      ...full,
      quizzes: [{ ...quiz, questions: [question, question] }],
    }),
    "quizzes",
  );
  assert.equal(
    invalidBackupSection({
      ...full,
      sessions: [full.sessions[0], full.sessions[0]],
    }),
    undefined,
  );
});
const full = {
  ...initialState(),
  subjects: [{ id: "math", name: "Math", color: "sage", exam: "" }],
  notes: [note],
  guides: [{ ...note, editedAt: 1 }],
  cards: [
    { ...item, front: "1+1", back: "2", due: date, interval: 0, reviews: 0 },
  ],
  quizzes: [quiz],
  attempts: [
    {
      ...item,
      quiz: "1",
      date,
      correct: 0,
      total: 1,
      topics: [{ topic: "Math", correct: false }],
    },
  ],
  assignments: [
    { ...item, title: "Essay", due: date, type: "Assignment", done: false },
  ],
  grades: [{ ...item, title: "Test", score: 0, weight: 10 }],
  mistakes: [{ ...item, question: "Value?", answer: "1", resolved: false }],
  sessions: [{ date, minutes: 5 }],
  plans: [{ ...item, title: "Practice", date, minutes: 5, done: true }],
};

test("empty and populated workspaces support historical optional fields", () => {
  assert.equal(invalidBackupSection(initialState()), undefined);
  assert.equal(invalidBackupSection(full), undefined);
});
test("a long Pro review interval still produces a restorable card", () => {
  let interval = 0;
  for (let i = 0; i < 16; i++) interval = nextReview(interval, "easy", true);
  const card = {
    ...full.cards[0],
    due: dateIn(interval),
    interval,
    reviews: 16,
  };
  assert.equal(invalidBackupSection({ ...full, cards: [card] }), undefined);
  assert.equal(
    invalidBackupSection({ ...full, cards: [{ ...card, due: "12345-02-30" }] }),
    "cards",
  );
});
test("attempts require a nonempty quiz and a possible score", () => {
  for (const [correct, total] of [
    [0, 0],
    [-1, 1],
    [2, 1],
    [0.5, 1],
    [1, 1.5],
  ]) {
    assert.equal(
      invalidBackupSection({
        ...full,
        attempts: [{ ...full.attempts[0], correct, total }],
      }),
      "attempts",
    );
  }
});
test("restored schedules require real calendar dates, including leap days", () => {
  for (const [date, expected] of [
    ["000-invalid", "plans"],
    ["2026-02-29", "plans"],
    ["2028-02-29", undefined],
  ]) {
    assert.equal(
      invalidBackupSection({ ...full, plans: [{ ...full.plans[0], date }] }),
      expected,
    );
  }
  assert.equal(
    invalidBackupSection({
      ...full,
      assignments: [{ ...full.assignments[0], due: "2026-04-31" }],
    }),
    "assignments",
  );
});
test("bad rows identify their section without mutating the input", () => {
  for (const key of Object.keys(full).filter((key) =>
    Array.isArray(full[key]),
  )) {
    const data = { ...full, [key]: [...full[key], null] };
    const before = structuredClone(data);
    assert.equal(invalidBackupSection(data), key);
    assert.deepEqual(data, before);
  }
});
test("damaged questions, topics and displayed text cannot reach study views", () => {
  for (const questions of [
    [],
    [null],
    [{ ...question, answer: 2 }],
    [{ ...question, options: [null, "2"] }],
  ]) {
    assert.equal(
      invalidBackupSection({ ...full, quizzes: [{ ...quiz, questions }] }),
      "quizzes",
    );
  }
  assert.equal(
    invalidBackupSection({
      ...full,
      attempts: [{ ...full.attempts[0], topics: [null] }],
    }),
    "attempts",
  );
  assert.equal(
    invalidBackupSection({ ...full, notes: [{ ...note, title: {} }] }),
    "notes",
  );
});
