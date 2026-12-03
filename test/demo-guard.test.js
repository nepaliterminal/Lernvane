import test from "node:test";
import assert from "node:assert/strict";
import { demoEditsMaterial } from "../src/demoGuard.ts";

const card = { id: "c1", subject: "s1", front: "Q", back: "A", due: "2026-12-01", interval: 1, reviews: 0 };
const base = {
  name: "Maya", theme: "light", goal: 60,
  subjects: [{ id: "s1", name: "Biology", color: "sage" }],
  notes: [], cards: [card], quizzes: [], attempts: [], assignments: [],
  grades: [], mistakes: [], sessions: [], plans: [], guides: [],
};

test("demo allows practice progress", () => {
  assert.equal(demoEditsMaterial(base, { ...base, attempts: [{ id: "a1" }] }), false);
  assert.equal(demoEditsMaterial(base, { ...base, sessions: [{ date: "2026-12-01", minutes: 25 }] }), false);
  assert.equal(demoEditsMaterial(base, { ...base, theme: "dark" }), false);
  assert.equal(
    demoEditsMaterial(base, { ...base, cards: [{ ...card, due: "2026-12-04", interval: 3, reviews: 1 }] }),
    false,
  );
});

test("demo blocks edits to sample material", () => {
  assert.equal(demoEditsMaterial(base, { ...base, subjects: [] }), true);
  assert.equal(demoEditsMaterial(base, { ...base, name: "Sam" }), true);
  assert.equal(demoEditsMaterial(base, { ...base, goal: 90 }), true);
  assert.equal(demoEditsMaterial(base, { ...base, notes: [{ id: "n1" }] }), true);
  assert.equal(demoEditsMaterial(base, { ...base, cards: [{ ...card, front: "Changed" }] }), true);
  assert.equal(demoEditsMaterial(base, { ...base, cards: [] }), true);
  assert.equal(demoEditsMaterial(base, { ...base, curriculum: { units: [] } }), true);
});
