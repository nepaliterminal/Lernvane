import test from "node:test";
import assert from "node:assert/strict";
import { addClozeCard, blankSelection } from "../src/clozeCard.ts";

test("uses only the selected line and preserves Unicode selection offsets", () => {
  const body = "Earlier.\n☀️ The 🌾 plant uses light to grow.\nLater.";
  const start = body.indexOf(" light ");
  assert.deepEqual(blankSelection(body, start, start + 7), {
    front: "☀️ The 🌾 plant uses ____ to grow.",
    back: "light",
  });
  assert.equal(blankSelection(body, 0, 0), null);
  assert.equal(blankSelection(body, 0, 8), null);
  assert.equal(blankSelection(body, 0, body.length), null);
});

test("card creation is additive and duplicate checks are scoped to the subject", () => {
  const card = {
    id: "a",
    subject: "one",
    front: "A ____",
    back: "word",
    due: "2027-01-01",
    interval: 0,
    reviews: 0,
  };
  const state = {
    subjects: [{ id: "one" }, { id: "two" }],
    cards: [],
    notes: [{ id: "n", body: "A word" }],
  };
  const added = addClozeCard(state, card);
  assert.equal(added.error, undefined);
  assert.deepEqual(added.state.cards, [card]);
  assert.equal(added.state.notes, state.notes);
  for (const changed of [{}, { back: " " }, { subject: "missing" }]) {
    const result = addClozeCard(added.state, { ...card, ...changed });
    assert.equal(result.state, added.state);
    assert.ok(result.error);
  }
  assert.equal(
    addClozeCard(added.state, { ...card, id: "b", subject: "two" }).state.cards
      .length,
    2,
  );
});
