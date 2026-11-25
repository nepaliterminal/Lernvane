import test from "node:test";
import assert from "node:assert/strict";
import { initialState } from "../src/model.ts";
import { importClassicDecks } from "../src/classicImport.ts";

const date = "2026-11-25";
const deck = {
  id: "deck-1",
  title: "Algebra",
  flashcards: [
    { front: "1+1?", back: "2" },
    { front: "2+2?", back: "4" },
  ],
  quiz: [
    {
      question: "1+1?",
      choices: ["2", "3"],
      answerIndex: 0,
      explanation: "Add one.",
    },
  ],
};
const fresh = () => ({
  ...initialState(),
  subjects: [{ id: "math", name: "Math" }],
});
const run = (state, pro = false, decks = [deck]) =>
  importClassicDecks(state, decks, pro, date);

test("repeat import preserves edited cards, reviews and original classic data", () => {
  const original = structuredClone(deck);
  const { state } = run(fresh());
  assert.equal(state.cards.length, 2);
  assert.equal(state.quizzes.length, 1);
  assert.match(state.quizzes[0].id, /^[a-zA-Z0-9_-]{1,80}$/);
  state.cards[0] = { ...state.cards[0], back: "Two", reviews: 3, interval: 7 };
  state.quizzes[0].title = "My version";
  assert.equal(run(state).state, state);
  assert.deepEqual(deck, original);
});

test("Free import counts deferred cards and retries only missing material", () => {
  const s = fresh();
  s.cards = Array.from({ length: 99 }, (_, i) => ({
    id: String(i),
    subject: "math",
    front: String(i),
    back: "",
  }));
  const first = run(s);
  assert.equal(first.state.cards.length, 100);
  assert.equal(first.state.quizzes.length, 1);
  assert.match(first.message, /1 still in Classic/);
  assert.equal(run(first.state).state, first.state);
  const withRoom = { ...first.state, cards: first.state.cards.slice(1) };
  const retry = run(withRoom);
  assert.equal(retry.state.cards.length, 100);
  assert.equal(retry.state.cards.at(-1).front, deck.flashcards[1].front);
  assert.equal(retry.state.quizzes.length, 1);
  assert.equal(run(first.state, true).state.cards.length, 101);
});

test("recognizes matching pre-upgrade imports without consuming other subjects' cards", () => {
  const { state } = run(fresh());
  delete state.classicCardOffsets;
  state.cards[0].id = "old-card";
  state.quizzes[0].id = "old-quiz";
  state.cards[1] = { ...state.cards[1], id: "other-card", subject: "science" };
  const { state: next } = run(state);
  assert.equal(next.cards.length, 3);
  assert.equal(next.quizzes.length, 1);
  assert.equal(next.cards[0], state.cards[0]);
  assert.equal(run(next).state, next);
});

test("deleting a Classic card frees space for the next deferred card", () => {
  const decks = [
    {
      ...deck,
      flashcards: Array.from({ length: 102 }, (_, i) => ({
        front: String(i),
        back: "A",
      })),
    },
  ];
  const { state } = run(fresh(), false, decks);
  const after = run({ ...state, cards: state.cards.slice(2) }, false, decks);
  assert.deepEqual(
    after.state.cards.slice(-2).map((c) => c.front),
    ["100", "101"],
  );
  assert.equal(after.state.cards.length, 100);
  assert.equal(run(after.state, false, decks).state, after.state);
});

test("deleting the import subject permits importing into its replacement", () => {
  const { state } = run(fresh());
  const next = run({
    ...state,
    subjects: [{ id: "new", name: "Science" }],
    cards: [],
    quizzes: [],
  });
  assert.deepEqual(
    next.state.cards.map((c) => c.subject),
    ["new", "new"],
  );
  assert.equal(next.state.quizzes[0].subject, "new");
});

test("a newly prepended deck cannot reuse a legacy card matched to an older deck", () => {
  const s = fresh();
  const oldDeck = { ...deck, flashcards: [deck.flashcards[0]] };
  const newDeck = { ...oldDeck, id: "deck-2" };
  s.cards = [
    {
      ...oldDeck.flashcards[0],
      subject: "math",
      id: "random-legacy-id",
      reviews: 4,
    },
  ];
  const first = run(s, false, [oldDeck]);
  const next = run(first.state, false, [newDeck, oldDeck]);
  assert.deepEqual(
    next.state.cards.map((c) => c.id),
    ["random-legacy-id", "classic:deck-2:card:0"],
  );
  assert.equal(run(next.state, false, [newDeck, oldDeck]).state, next.state);
});
