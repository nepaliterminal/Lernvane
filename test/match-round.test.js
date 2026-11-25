import test from "node:test";
import assert from "node:assert/strict";
import { makeMatchRound } from "../src/matchRound.ts";

const pair = (id, front = "Prompt " + id, back = "Answer " + id) => ({
  id,
  front,
  back,
});
const ids = (items) => items.map((p) => p.id);

test("round draws up to four pairs and shuffles the answers independently without changing the deck", () => {
  const cards = Object.freeze(
    Array.from({ length: 8 }, (_, i) => Object.freeze(pair(String(i)))),
  );
  const { prompts, answers } = makeMatchRound(cards, () => 0);
  assert.equal(prompts.length, 4);
  assert.deepEqual(new Set(ids(prompts)), new Set(ids(answers)));
  assert.notDeepEqual(ids(prompts), ids(answers));
  assert.notDeepEqual(ids(prompts), ids(cards.slice(0, 4)));
});

test("identical pairs count once; blanks and conflicting prompts or answers are excluded", () => {
  const cards = [
    pair("a", " A ", "First"),
    pair("a2", "Ａ", "FIRST"),
    pair("b", "Same prompt", "Second"),
    pair("c", "same\u00a0prompt", "Third"),
    pair("d", "Fourth", "Shared"),
    pair("e", "Fifth", "SHARED"),
    pair("f", " ", "Blank"),
    pair("g", "Blank", "\t"),
    pair("h"),
  ];
  assert.deepEqual(ids(makeMatchRound(cards, () => 0.99).prompts), ["a", "h"]);
  assert.deepEqual(makeMatchRound([]), { prompts: [], answers: [] });
});
