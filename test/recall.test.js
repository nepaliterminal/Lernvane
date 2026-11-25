import test from "node:test";
import assert from "node:assert/strict";
import { pickRecallRound } from "../src/recall.ts";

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
