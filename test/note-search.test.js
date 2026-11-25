import test from "node:test";
import assert from "node:assert/strict";
import { noteSearch } from "../src/noteSearch.ts";

const first = { id: "a", subject: "math", title: "Proof", body: "" };
const second = { id: "b", subject: "math", title: "Geometry", body: "proof" };
const other = { id: "c", subject: "art", title: "Proof print", body: "" };
const notes = [first, second, other];

test("removing the last match in a title or body never redirects subsequent edits", () => {
  for (const row of [first, second]) {
    const selected = noteSearch(notes, "math", "proof").selectMatch(row.id);
    const edited = { ...row, title: "Revised", body: "New text" };
    const after = notes.map((n) => (n.id === row.id ? edited : n));
    const view = noteSearch(after, "math", "proof");
    assert.ok(!view.matches.includes(edited));
    assert.equal(view.open(selected), edited);
    assert.equal(noteSearch([edited], "math", "proof").open(selected), edited);
  }
});

test("new searches keep a matching selection or choose the first result", () => {
  const view = noteSearch(notes, "math", " PROOF ");
  assert.deepEqual(view.matches, [first, second]);
  assert.equal(view.selectMatch(second.id), second.id);
  assert.equal(
    noteSearch(notes, "math", "geometry").selectMatch(first.id),
    second.id,
  );
  const none = noteSearch(notes, "all", "not found");
  assert.equal(none.open(none.selectMatch(first.id)), undefined);
  assert.equal(noteSearch(notes, "all", "").selectMatch(), first.id);
});

test("a deleted or out-of-subject note cannot stay open", () => {
  assert.equal(noteSearch(notes, "art", "proof").open(first.id), other);
  assert.equal(noteSearch([second], "math", "proof").open(first.id), second);
  assert.equal(noteSearch([other], "math", "").open(first.id), undefined);
});
