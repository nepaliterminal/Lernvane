import test from "node:test";
import assert from "node:assert/strict";
import { compareAccuracy, practiceWeek } from "../src/practiceWeek.ts";

test("rounds half-tenth changes consistently in either direction", () => {
  const a = { correct: 1, questions: 5 };
  const b = { correct: 5, questions: 16 };
  assert.match(compareAccuracy(a, b), /11\.3 percentage points lower/);
  assert.match(compareAccuracy(b, a), /11\.3 percentage points higher/);
});

const attempt = (date, correct, total, subject = "a") => ({
  date,
  correct,
  total,
  subject,
});
test("compares adjacent rolling weeks across a year boundary; excludes future and older attempts", () => {
  const { current, previous } = practiceWeek(
    [
      attempt("2025-12-19", 1, 1),
      attempt("2025-12-20", 2, 2),
      attempt("2025-12-26", 0, 2),
      attempt("2025-12-27", 1, 1),
      attempt("2026-01-02", 1, 9, "b"),
      attempt("2026-01-03", 1, 1),
    ],
    "2026-01-02",
    "all",
  );
  assert.deepEqual(current, {
    start: "2025-12-27",
    end: "2026-01-02",
    quizzes: 2,
    questions: 10,
    correct: 2,
    accuracy: 20,
  });
  assert.deepEqual(previous, {
    start: "2025-12-20",
    end: "2025-12-26",
    quizzes: 2,
    questions: 4,
    correct: 2,
    accuracy: 50,
  });
});
test("keeps subjects separate, ignores invalid scores, distinguishes zero from no data", () => {
  const { current, previous } = practiceWeek(
    [
      attempt("2026-03-10", 0, 4),
      attempt("2026-03-10", 4, 4, "b"),
      attempt("2026-03-10", 0, 0),
      attempt("2026-03-10", 2, 1),
    ],
    "2026-03-10",
    "a",
  );
  assert.equal(current.accuracy, 0);
  assert.equal(current.quizzes, 1);
  assert.equal(previous.accuracy, null);
  assert.equal(previous.end, "2026-03-03");
});
