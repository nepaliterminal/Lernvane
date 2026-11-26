import test from "node:test";
import assert from "node:assert/strict";
import {
  mistakeCardDraft,
  pickRecallRound,
  recallOptions,
} from "../src/recall.ts";

test("recall keeps original choices, recovering older entries only from matching quiz questions", () => {
  const item = { subject: "math", question: "Which is prime?", answer: "2" };
  const q = { prompt: item.question, options: ["1", "2"], answer: 1 };
  const quizzes = [
    { subject: "other", questions: [{ ...q, options: ["4", "2"] }] },
    { subject: "math", questions: [q] },
  ];
  assert.deepEqual(recallOptions(item, quizzes), ["1", "2"]);
  assert.deepEqual(
    recallOptions(item, [
      ...quizzes,
      { subject: "math", questions: [q, { ...q, options: ["4", "2"] }] },
    ]),
    [],
  );
  assert.deepEqual(recallOptions({ ...item, answer: "3" }, quizzes), []);
  assert.deepEqual(recallOptions({ ...item, options: ["9", "2"] }, quizzes), [
    "9",
    "2",
  ]);
});

test("review card drafts keep original choices in order and leave the source alone", () => {
  const item = Object.freeze({
    subject: "physics",
    question: "Which unit measures power?",
    answer: "W",
    options: Object.freeze(["W", "J", "°C"]),
    resolved: true,
  });
  assert.deepEqual(mistakeCardDraft(item, []), {
    front: "Which unit measures power?\nA. W\nB. J\nC. °C",
    back: "W",
  });
  assert.deepEqual(mistakeCardDraft({ ...item, options: undefined }, []), {
    front: item.question,
    back: item.answer,
  });
});

test("recall draws at most five different unresolved entries without changing the bank", () => {
  const bank = Array.from({ length: 12 }, (_, i) => ({
    id: String(i),
    resolved: i % 3 === 0,
  }));
  const original = structuredClone(bank);
  const round = pickRecallRound(bank, () => 0);
  assert.equal(round.length, 5);
  assert.equal(new Set(round).size, 5);
  assert.ok(
    round.every((id) => bank.some((item) => item.id === id && !item.resolved)),
  );
  assert.notDeepEqual(
    round,
    pickRecallRound(bank, () => 0.99),
  );
  assert.deepEqual(bank, original);
});

test("a short or completed bank never pads the round with invented questions", () => {
  assert.deepEqual(pickRecallRound([]), []);
  assert.deepEqual(pickRecallRound([{ id: "done", resolved: true }]), []);
  assert.deepEqual(pickRecallRound([{ id: "only", resolved: false }]), [
    "only",
  ]);
});
