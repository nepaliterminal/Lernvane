import assert from "node:assert/strict";
import test from "node:test";
import { reviewPlan, topicBreakdown } from "../src/quizDebrief.ts";

test("topic breakdown counts the submitted attempt and prioritizes most misses", () => {
  const answers = [
    { topic: "Cells", correct: true },
    { topic: "Cells", correct: false },
    { topic: " DNA ", correct: false },
    { topic: "DNA", correct: false },
    { topic: "", correct: true },
  ];
  assert.deepEqual(topicBreakdown(answers), [
    { topic: "DNA", total: 2, right: 0 },
    { topic: "Cells", total: 2, right: 1 },
    { topic: "General", total: 1, right: 1 },
  ]);
});

test("empty or all-correct topic data offers no missed topic", () => {
  assert.deepEqual(topicBreakdown([]), []);
  assert.ok(
    topicBreakdown([{ topic: "__proto__", correct: true }]).every(
      (t) => t.right === t.total,
    ),
  );
});

test("a review is identifiable per attempt and belongs to its subject", () => {
  const a = { id: "attempt-1", subject: "biology" };
  const plan = reviewPlan(a, "DNA", "2026-11-25");
  assert.deepEqual(plan, {
    id: "debrief:attempt-1",
    subject: "biology",
    title: "Review DNA",
    minutes: 10,
    date: "2026-11-25",
    done: false,
  });
  assert.equal(plan.id, reviewPlan(a, "DNA", "2026-11-26").id);
  assert.notEqual(
    plan.id,
    reviewPlan({ ...a, id: "attempt-2" }, "DNA", "2026-11-25").id,
  );
});
