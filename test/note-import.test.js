import test from "node:test";
import assert from "node:assert/strict";
import { appendNoteFile } from "../src/noteImport.ts";

const other = { id: "b", title: "Another", body: "" };
const target = {
  id: "a",
  title: "Renamed lecture",
  body: "Edited while reading",
};
const state = { notes: [other, target] };
const apply = (s, text, save) =>
  appendNoteFile(s, "a", text, "2026-11-25", 500, save);
test("a delayed import appends to the original note's current contents", () => {
  let saved;
  const result = apply(state, "  From file\n", (next) => {
    saved = next;
    return true;
  });
  assert.equal(result.state, saved);
  assert.equal(result.state.notes[0], other);
  assert.deepEqual(result.state.notes[1], {
    ...target,
    body: "Edited while reading\n\n  From file\n",
    updated: "2026-11-25",
    editedAt: 500,
  });
  assert.match(result.message, /Renamed lecture/);
  assert.equal(target.body, "Edited while reading");
});
test("deleted target and whitespace-only files do not write or claim success", () => {
  const missing = { notes: [other] };
  for (const [current, text, reason] of [
    [missing, "Text", /deleted/],
    [state, " \n", /no text/],
  ]) {
    const result = apply(current, text, () => assert.fail("unexpected write"));
    assert.equal(result.state, current);
    assert.match(result.message, reason);
  }
});
test("a failed save keeps the imported text available for backup without hiding the warning", () => {
  const result = apply(state, "Imported text", () => false);
  assert.match(result.state.notes[1].body, /Imported text$/);
  assert.equal(result.message, null);
});
