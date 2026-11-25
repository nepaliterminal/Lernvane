import test from "node:test";
import assert from "node:assert/strict";
import { initialState } from "../src/model.ts";
import { nextStudyStep, studyWeek } from "../src/studyBrief.ts";

const day = "2026-01-02";

test("a fresh desk explains how to start without inventing activity", () => {
  const s = initialState();
  assert.equal(nextStudyStep(s, day).page, "Subjects");
  s.subjects.push({ id: "art" });
  assert.equal(nextStudyStep(s, day).page, "Planner");
  assert.deepEqual(
    studyWeek([], day).map((d) => d.minutes),
    Array(7).fill(0),
  );
});

test("the next step prioritizes outstanding work, not completed or future items", () => {
  const s = initialState();
  s.plans = [
    { date: "2025-12-01", done: true },
    { date: "2026-01-03", done: false },
    { date: day, title: "Today", done: false },
    {
      date: "2026-01-01",
      title: "Earliest",
      subject: "math",
      minutes: 25,
      done: false,
    },
  ];
  s.cards = [{ due: day }, { due: "2026-01-03" }];
  s.mistakes = [{ resolved: true }, { resolved: false }];
  const first = nextStudyStep(s, day);
  assert.equal(first.title, "Earliest");
  assert.equal(first.date, "2026-01-01");
  s.plans = s.plans.slice(0, 2);
  assert.equal(nextStudyStep(s, day).page, "Flashcards");
  s.cards.shift();
  assert.equal(nextStudyStep(s, day).page, "Mistake bank");
  s.mistakes[1].resolved = true;
  assert.equal(nextStudyStep(s, day).page, "Subjects");
});

test("rolling week sums sessions by local date across the year boundary", () => {
  const week = studyWeek(
    [
      { date: "2025-12-26", minutes: 60 },
      { date: "2025-12-27", minutes: 5 },
      { date: day, minutes: 15 },
      { date: day, minutes: 25 },
      { date: "2026-01-03", minutes: 10 },
    ],
    day,
  );
  assert.deepEqual(
    week.map((d) => d.minutes),
    [5, 0, 0, 0, 0, 0, 40],
  );
});
