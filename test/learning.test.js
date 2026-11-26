import test from "node:test";
import assert from "node:assert/strict";
import {
  aiAllowance,
  appendQuizMistakes,
  isCardDue,
  localDay,
  nextReview,
  nextCardIndex,
  recentNotes,
  recordAIUse,
  remaining,
  requiredFinal,
  projectedCourseGrade,
  revisionSchedule,
  weightedAverage,
} from "../src/learning.js";

test("what-if scores project weighted course grades without editing coursework", () => {
  const grades = Object.freeze([
    Object.freeze({ score: 100, weight: 20 }),
    Object.freeze({ score: 70, weight: 50 }),
  ]);
  assert.equal(projectedCourseGrade(grades, 30, 0), 55);
  assert.equal(projectedCourseGrade(grades, 30, 80), 79);
  assert.equal(projectedCourseGrade(grades, 30, 100), 85);
  assert.equal(
    projectedCourseGrade([{ score: 50, weight: 62.5 }], 37.5, 90),
    65,
  );
});

test("what-if scenarios reject invalid scores, missing and mismatched course weights", () => {
  assert.equal(projectedCourseGrade([], 100, 75), null);
  for (const [weight, score, remaining, expected] of [
    [60, 80, 30, 85],
    [80, 80, 30, 85],
    [70, 101, 30, 85],
    [70, 80, 30, -1],
    [100, 80, 0, 85],
    [NaN, 80, 30, 85],
  ])
    assert.equal(
      projectedCourseGrade([{ weight, score }], remaining, expected),
      null,
    );
});
test("rounded weights use the same scale for target and what-if scores", () => {
  for (const weight of [69.995, 70.005]) {
    const grades = [{ score: 100, weight }];
    assert.equal(requiredFinal(grades, 100, 30), 100);
    const required = requiredFinal(grades, 85, 30);
    assert.ok(Math.abs(projectedCourseGrade(grades, 30, required) - 85) < 1e-10);
  }
});
test("Max has no daily allowance even when Free and Pro counters are exhausted", () => {
  for (const kind of ["quiz", "tutor", "summary", "essay"]) {
    const usage = { today: { [kind]: 1000, ["pro:user:" + kind]: 1000 } };
    assert.equal(remaining(usage, aiAllowance(kind, true, "user", true), "today"), Infinity);
    assert.equal(remaining(usage, aiAllowance(kind, true, "user"), "today"), 0);
    assert.equal(remaining(usage, aiAllowance(kind, false, "user"), "today"), 0);
  }
});
test("a repeated quiz prompt keeps each subject and correct answer in the mistake bank", () => {
  const old = {
    id: "1",
    subject: "art",
    question: "Primary color?",
    answer: "Yellow",
    resolved: false,
  };
  const otherSubject = { ...old, subject: "physics", id: "2" };
  const otherAnswer = { ...old, answer: "Red", id: "3" };
  assert.deepEqual(
    appendQuizMistakes([old], [otherSubject, otherAnswer, old, otherSubject]),
    [old, otherSubject, otherAnswer],
  );
});
test("missing an understood concept again adds one entry without erasing history", () => {
  const missed = {
    id: "new",
    subject: "math",
    question: "1+1?",
    answer: "2",
    resolved: false,
  };
  const understood = { ...missed, id: "old", resolved: true };
  const next = appendQuizMistakes([understood], [missed, missed]);
  assert.deepEqual(next, [understood, missed]);
  assert.equal(appendQuizMistakes(next, [missed]), next);
});
test("distinct distractors are saved while shuffled choices are the same question", () => {
  const first = {
    id: "1",
    subject: "math",
    question: "Even number?",
    answer: "2",
    options: ["2", "1"],
    resolved: false,
  };
  const second = { ...first, id: "2", options: ["2", "3"] };
  const shuffled = { ...first, id: "3", options: ["1", "2"] };
  assert.deepEqual(appendQuizMistakes([], [first, second, shuffled]), [
    first,
    second,
  ]);
  assert.deepEqual(first.options, ["2", "1"]);
});
test("an open manual entry gains recall choices without losing the student's explanation", () => {
  const manual = {
    id: "manual",
    subject: "math",
    question: "Even number?",
    answer: "2",
    explanation: "My notes",
    resolved: false,
  };
  const quiz = {
    ...manual,
    id: "quiz",
    explanation: "Quiz notes",
    options: ["1", "2"],
  };
  const other = { ...quiz, id: "other", options: ["3", "2"] };
  const next = appendQuizMistakes([manual], [quiz, other]);
  assert.deepEqual(next, [{ ...manual, options: quiz.options }, other]);
  assert.ok(!("options" in manual));
  assert.equal(appendQuizMistakes(next, [quiz, other]), next);
});
test("due cards use calendar order even when a backed-up card has a five-digit year", () => {
  assert.equal(isCardDue("12346-03-31", "2026-11-25"), false);
  assert.equal(isCardDue("2026-12-31", "2027-01-01"), true);
  assert.equal(isCardDue("2027-01-01", "2027-01-01"), true);
});
test("practice advances when a reviewed card stays and does not skip when it leaves", () => {
  assert.equal(nextCardIndex(0, 3, true), 1);
  assert.equal(nextCardIndex(2, 3, true), 0);
  assert.equal(nextCardIndex(1, 3, false), 1);
  assert.equal(nextCardIndex(2, 3, false), 0);
  assert.equal(nextCardIndex(4, 3, false), 1);
  assert.equal(nextCardIndex(0, 1, false), 0);
});
test("recent notes prefer the newest edit, with a stable fallback for old backups", () => {
  const notes = [
    { id: "older", updated: "2026-11-20", editedAt: 100 },
    { id: "edited", updated: "2026-11-22", editedAt: 40 },
    { id: "same-day", updated: "2026-11-22", editedAt: 30 },
    { id: "legacy", updated: "2026-11-22" },
  ];
  assert.deepEqual(
    recentNotes(notes).map((n) => n.id),
    ["edited", "same-day"],
  );
  assert.equal(notes[0].id, "older");
  assert.deepEqual(
    recentNotes([{ id: "a" }, { id: "b" }]).map((n) => n.id),
    ["b", "a"],
  );
});
test("an upgrade gives full Pro credit without erasing exhausted Free usage", () => {
  const day = "2026-11-22";
  let usage = { [day]: { quiz: 5, tutor: 50 } };
  for (const [kind, freeLimit, proLimit] of [
    ["quiz", 5, 100],
    ["tutor", 50, 500],
  ]) {
    const free = aiAllowance(kind, false, "student");
    const pro = aiAllowance(kind, true, "student");
    assert.equal(remaining(usage, free, day), 0);
    assert.equal(remaining(usage, pro, day), proLimit);
    for (let i = 0; i < proLimit; i++) usage = recordAIUse(usage, pro, day);
    const restored = JSON.parse(JSON.stringify(usage));
    assert.equal(remaining(restored, free, day), 0);
    assert.equal(
      remaining(restored, aiAllowance(kind, true, "student"), day),
      0,
    );
    assert.equal(remaining(restored, pro, "2026-11-23"), proLimit);
    assert.equal(remaining(restored, free, "2026-11-23"), freeLimit);
  }
});
test("a Free request finishing after activation charges only Free credit", () => {
  const freeRequest = aiAllowance("tutor", false, "student");
  const proRequest = aiAllowance("tutor", true, "student");
  const day = "2026-11-22";
  const usage = recordAIUse(recordAIUse({}, proRequest, day), freeRequest, day);
  assert.equal(remaining(usage, proRequest, day), 499);
  assert.equal(remaining(usage, freeRequest, day), 49);
});
test("Pro usage stays with its account and tool on a shared device", () => {
  const day = "2026-11-22";
  const quiz = aiAllowance("quiz", true, "first");
  const usage = recordAIUse({}, quiz, day);
  assert.equal(remaining(usage, quiz, day), 99);
  assert.equal(remaining(usage, aiAllowance("guide", true, "first"), day), 100);
  assert.equal(remaining(usage, aiAllowance("quiz", true, "second"), day), 100);
  assert.equal(remaining(usage, aiAllowance("quiz", true, null), day), 100);
});
test("a stale tab preserves newer daily counts when recording a request", () => {
  const day = "2026-11-22";
  const first = aiAllowance("quiz", true, "first");
  const second = aiAllowance("quiz", true, "second");
  const stale = recordAIUse({}, second, day);
  const newer = recordAIUse(recordAIUse(stale, second, day), first, day);
  const updated = recordAIUse(stale, second, day, newer);
  assert.equal(remaining(updated, first, day), 99);
  assert.equal(remaining(updated, second, day), 97);
});
test("review intervals preserve daily Free review and expand with Pro ratings", () => {
  assert.equal(nextReview(10, "again", true), 0);
  assert.equal(nextReview(10, "easy", false), 1);
  assert.equal(nextReview(10, "hard", true), 12);
  assert.equal(nextReview(10, "good", true), 18);
  assert.equal(nextReview(10, "easy", true), 25);
});
test("grade scenarios normalize weights and calculate required final scores", () => {
  const grades = [
    { score: 80, weight: 30 },
    { score: 90, weight: 40 },
  ];
  assert.ok(Math.abs(weightedAverage(grades) - 85.714285714) < 0.0001);
  assert.equal(requiredFinal(grades, 90, 30), 100);
  assert.equal(requiredFinal(grades, 90, 0), null);
  assert.equal(weightedAverage([]), null);
});
test("revision prioritizes weaker subjects and never schedules after exams", () => {
  const subjects = [{ id: "bio", name: "Biology", exam: "2026-11-25" }];
  const weak = revisionSchedule(
    subjects,
    [{ subject: "bio", correct: 1, total: 5 }],
    "2026-11-22",
  );
  assert.deepEqual(
    weak.map((x) => x.date),
    ["2026-11-22", "2026-11-23", "2026-11-25"],
  );
  assert.ok(weak.every((x) => x.minutes === 30 && !x.done));
  const strong = revisionSchedule(
    subjects,
    [{ subject: "bio", correct: 5, total: 5 }],
    "2026-11-22",
  );
  assert.deepEqual(
    strong.map((x) => x.date),
    ["2026-11-23"],
  );
  assert.equal(localDay(new Date(2026, 0, 2)), "2026-01-02");
});
