import test from "node:test";
import assert from "node:assert/strict";
import { noteSearch } from "../src/noteSearch.ts";

const first = { id: "a", subject: "math", title: "Proof", body: "" };
const second = { id: "b", subject: "math", title: "Geometry", body: "proof" };
const other = { id: "c", subject: "art", title: "Proof print", body: "" };
const notes = [first, second, other];

test("removing the last match in a title or body never redirects subsequent edits", () => {
  for (const row of [first, second]) {
    const selected = row.id;
    const edited = { ...row, title: "Revised", body: "New text" };
    const after = notes.map((n) => (n.id === row.id ? edited : n));
    const view = noteSearch(after, "math", "proof", selected, true);
    assert.ok(!view.matches.includes(edited));
    assert.equal(view.note, edited);
    assert.equal(
      noteSearch([edited], "math", "proof", selected, true).note,
      edited,
    );
  }
});

test("new searches keep a matching selection or choose the first result", () => {
  const view = noteSearch(notes, "math", " PROOF ", second.id);
  assert.deepEqual(view.matches, [first, second]);
  assert.equal(view.note, second);
  assert.equal(noteSearch(notes, "math", "geometry", first.id).note, second);
  assert.equal(
    noteSearch(notes, "all", "not found", second.id).note,
    undefined,
  );
  assert.equal(noteSearch(notes, "all", "", second.id).note, second);
});

test("a deleted or out-of-subject note cannot stay open", () => {
  assert.equal(noteSearch(notes, "art", "proof", first.id, true).note, other);
  assert.equal(
    noteSearch([second], "math", "proof", first.id, true).note,
    second,
  );
  assert.equal(noteSearch([other], "math", "", first.id, true).note, undefined);
});
