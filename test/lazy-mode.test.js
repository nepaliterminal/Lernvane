import test from "node:test";
import assert from "node:assert/strict";
import { emptyCurriculum } from "../src/curriculum.ts";
import { lazyPlan, nextLazyTest } from "../src/lazyMode.ts";

const today = "2026-11-09";
const blank = {
  subjects: [],
  assignments: [],
  mistakes: [],
  cards: [],
  attempts: [],
  quizzes: [],
  notes: [],
};
const bio = { id: "bio", name: "Biology", color: "sage", exam: "2026-11-20" };
const math = { id: "math", name: "Math", color: "blue", exam: "2026-11-13" };
const card = (id, subject, due, interval = 1) => ({
  id,
  subject,
  front: id,
  back: id + " back",
  due,
  interval,
  reviews: 1,
});
const miss = (id, subject, extra = {}) => ({
  id,
  subject,
  question: id + "?",
  answer: id + "!",
  explanation: "",
  resolved: false,
  ...extra,
});
const minutes = (plan) =>
  plan.steps.reduce((sum, step) => sum + step.minutes, 0);

test("no saved test means no plan yet", () => {
  assert.equal(lazyPlan(blank, today), null);
  assert.equal(
    lazyPlan({ ...blank, subjects: [{ ...bio, exam: "2026-11-01" }] }, today),
    null,
  );
});

test("the soonest test wins, and a named test assignment beats a same-day exam date", () => {
  const state = { ...blank, subjects: [bio, math] };
  assert.deepEqual(nextLazyTest(state, today), {
    subject: "math",
    subjectName: "Math",
    title: "Math test",
    date: "2026-11-13",
    days: 4,
  });
  const bioFirst = {
    ...blank,
    subjects: [
      { ...bio, exam: "2026-11-11" },
      { ...math, exam: "2026-11-15" },
      { id: "eng", name: "English", color: "peach", exam: "" },
    ],
  };
  assert.equal(nextLazyTest(bioFirst, today)?.subject, "bio");
  assert.equal(nextLazyTest(bioFirst, today, "math")?.subject, "math");
  assert.equal(lazyPlan(bioFirst, today, "math")?.test.subject, "math");
  assert.equal(lazyPlan(bioFirst, today, "eng"), null);
  const withQuiz = {
    ...state,
    assignments: [
      {
        id: "a",
        subject: "bio",
        title: "Cell quiz",
        due: "2026-11-13",
        done: false,
        type: "Quiz",
      },
      {
        id: "d",
        subject: "eng",
        title: "Essay final draft",
        due: "2026-11-10",
        done: false,
        type: "Essay",
      },
      {
        id: "b",
        subject: "bio",
        title: "Lab report",
        due: "2026-11-10",
        done: false,
        type: "Lab",
      },
      {
        id: "c",
        subject: "bio",
        title: "Old test",
        due: "2026-11-11",
        done: true,
        type: "Test",
      },
    ],
  };
  assert.equal(nextLazyTest(withQuiz, today).title, "Cell quiz");
});

test("the plan is always ten minutes and uses only the test's subject", () => {
  const state = {
    ...blank,
    subjects: [math, bio],
    mistakes: [
      miss("m1", "math"),
      miss("m2", "math", { unit: "Fractions" }),
      miss("m3", "math"),
      miss("m4", "math", { resolved: true }),
      miss("b1", "bio"),
    ],
    cards: [
      card("later", "math", "2026-11-20", 0),
      card("due", "math", "2026-11-08", 4),
      card("bio", "bio", "2026-11-01"),
    ],
    attempts: [
      {
        id: "t",
        quiz: "q",
        subject: "math",
        date: "2026-11-01",
        correct: 1,
        total: 3,
        topics: [
          { topic: "Decimals", correct: false },
          { topic: "Fractions", correct: false },
          { topic: "Ratios", correct: true },
        ],
      },
    ],
    notes: [
      {
        id: "n1",
        subject: "math",
        title: "Old",
        body: "",
        updated: "2026-10-01",
      },
      {
        id: "n2",
        subject: "math",
        title: "Fractions toolkit",
        body: "",
        updated: "2026-09-01",
      },
    ],
  };
  const plan = lazyPlan(state, today);
  assert.equal(minutes(plan), 10);
  assert.deepEqual(
    plan.topics.map(({ title }) => title),
    ["Fractions", "Decimals"],
  );
  assert.deepEqual(
    plan.steps.map(({ kind, minutes }) => [kind, minutes]),
    [
      ["mistakes", 4],
      ["cards", 3],
      ["topic", 3],
    ],
  );
  assert.deepEqual(
    plan.steps[0].items.map(({ prompt }) => prompt),
    ["m3?", "m2?"],
  );
  assert.deepEqual(
    plan.steps[1].items.map(({ prompt }) => prompt),
    ["due", "later"],
  );
  assert.equal(plan.steps[2].title, "Say 3 facts about Fractions out loud");
  assert.equal(plan.steps[2].noteId, "n2");
});

test("an empty subject still gets a ten-minute plan", () => {
  const plan = lazyPlan({ ...blank, subjects: [bio] }, today);
  assert.deepEqual(plan.topics, []);
  assert.deepEqual(
    plan.steps.map(({ kind, minutes, title }) => [kind, minutes, title]),
    [["topic", 10, "Write down 3 things you think are on the test"]],
  );
});

test("class pacing tops the list when the curriculum course matches the test", () => {
  const curriculum = {
    ...emptyCurriculum("2026-08-24"),
    school: "Example Middle School",
    grade: "6",
    course: "Biology",
    quarter: 2,
    week: 2,
    units: [
      {
        id: "cells",
        title: "Cells",
        detail: "Organelles",
        quarter: 2,
        startWeek: 1,
        endWeek: 3,
      },
      {
        id: "genes",
        title: "Genetics",
        detail: "Traits",
        quarter: 3,
        startWeek: 1,
        endWeek: 3,
      },
    ],
  };
  const state = {
    ...blank,
    curriculum,
    subjects: [bio],
    quizzes: [
      {
        id: "q",
        title: "Cell check",
        subject: "bio",
        questions: [
          {
            id: "1",
            topic: "Microscopes",
            prompt: "",
            options: [],
            answer: 0,
            explanation: "",
          },
        ],
      },
    ],
  };
  const plan = lazyPlan(state, today);
  assert.deepEqual(
    plan.topics.map(({ title, why }) => [title, why]),
    [
      ["Cells", "On your class pacing for the test weeks"],
      ["Microscopes", "In your “Cell check” quiz"],
    ],
  );
  const other = lazyPlan(
    { ...state, curriculum: { ...curriculum, course: "Math" } },
    today,
  );
  assert.deepEqual(
    other.topics.map(({ title }) => title),
    ["Microscopes"],
  );
});

test("revision entries named after an exam do not count as the test", () => {
  const state = {
    ...blank,
    subjects: [{ id: "m", name: "Math", exam: "2026-12-10" }],
    assignments: [
      {
        id: "r",
        subject: "m",
        title: "Math exam review",
        type: "Revision",
        due: "2026-12-03",
        done: false,
      },
    ],
  };
  assert.equal(nextLazyTest(state, "2026-12-01").date, "2026-12-10");
});

test("missed multiple-choice questions keep their choices", () => {
  const state = {
    ...blank,
    subjects: [math],
    mistakes: [
      miss("m1", "math", { options: ["1/2", "2/3", "3/4"] }),
      miss("m2", "math"),
    ],
  };
  const [step] = lazyPlan(state, today).steps;
  const item = (prompt) => step.items.find((x) => x.prompt === prompt);
  assert.deepEqual(item("m1?").options, ["1/2", "2/3", "3/4"]);
  assert.equal(item("m2?").options, undefined);
});
