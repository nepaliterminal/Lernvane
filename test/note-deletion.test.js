import test from "node:test";
import assert from "node:assert/strict";
import { removeNote, undoNoteDeletion } from "../src/noteDeletion.ts";

const note = {
  id: "2",
  title: "Lecture",
  body: "My notes",
  subject: "math",
  updated: "2026-11-25",
  editedAt: 123,
};
const initial = {
  notes: [{ id: "1" }, note, { id: "3" }],
  subjects: [{ id: "math" }],
};
test("undo returns the original note in order without reverting other edits", () => {
  const { state, removed } = removeNote(initial, note.id);
  assert.deepEqual(
    state.notes.map((n) => n.id),
    ["1", "3"],
  );
  assert.ok(!JSON.stringify(state).includes(note.body));
  const current = {
    ...state,
    notes: [
      { id: "1", title: "My edit" },
      ...state.notes.slice(1),
      { id: "4" },
    ],
  };
  const restored = undoNoteDeletion(current, removed);
  assert.equal(restored.error, null);
  assert.deepEqual(restored.state.notes, [
    current.notes[0],
    note,
    current.notes[1],
    current.notes[2],
  ]);
  assert.equal(removeNote(current, "missing").state, current);
});

test("undo never overwrites a restored note or recreates a deleted subject", () => {
  const { state, removed } = removeNote(initial, note.id);
  const changed = { ...state, notes: [{ ...note, body: "New version" }] };
  const noSubject = { ...state, subjects: [] };
  for (const current of [changed, noSubject]) {
    const result = undoNoteDeletion(current, removed);
    assert.equal(result.state, current);
    assert.ok(result.error);
  }
});
