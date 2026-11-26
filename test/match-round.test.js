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
    pair("a2", "A", "First"),
    pair("b", "Same prompt", "Second"),
    pair("c", "Same\u00a0prompt", "Third"),
    pair("d", "Fourth", "Shared"),
    pair("e", "Fifth", "Shared"),
    pair("f", " ", "Blank"),
    pair("g", "Blank", "\t"),
    pair("h"),
  ];
  assert.deepEqual(ids(makeMatchRound(cards, () => 0.99).prompts), ["a", "h"]);
  assert.deepEqual(makeMatchRound([]), { prompts: [], answers: [] });
});

test("case and superscripts distinguish scientific units and formulae", () => {
  const cards = [
    pair("a", "mW", "milliwatt"),
    pair("b", "MW", "megawatt"),
    pair("c", "Squared", "x²"),
    pair("d", "Subscript", "x₂"),
  ];
  assert.deepEqual(ids(makeMatchRound(cards, () => 0.99).prompts), ids(cards));
});

test("multiline code keeps significant indentation but ignores line-ending style", () => {
  const cards = [
    pair("a", "Log only on success", "if ok:\n    send()\n    log()"),
    pair("b", "Always log", "if ok:\n    send()\nlog()"),
    pair("duplicate", "Always log", "if ok:\r\n    send()\r\nlog()"),
  ];
  assert.deepEqual(ids(makeMatchRound(cards, () => 0.99).prompts), ["a", "b"]);
});

test("Arabic presentation forms do not yield identical-looking answer choices", () => {
  const cards = [
    pair("a", "First", "\uFEFB"),
    pair("b", "Second", "\u0644\u0627"),
    pair("c"),
  ];
  assert.deepEqual(ids(makeMatchRound(cards).answers), ["c"]);
});
