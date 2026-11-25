import test from "node:test";
import assert from "node:assert/strict";
import { saveWorkspace } from "../src/workspace-storage.js";

test("a tab recovering from full storage never replaces a newer saved workspace", () => {
  let full = true;
  let value = "original";
  const storage = {
    getItem: () => value,
    setItem: (_, next) => {
      if (full) throw Error("Quota");
      value = next;
    },
  };
  const identity = { key: "workspace" };
  const edits = { name: "unsaved" };
  assert.equal(saveWorkspace(identity, edits, storage), "unavailable");
  full = false;
  value = "other tab's edits";
  assert.equal(saveWorkspace(identity, edits, storage), "conflict");
  assert.equal(value, "other tab's edits");
  value = "original";
  assert.equal(saveWorkspace(identity, edits, storage), "saved");
  assert.equal(value, JSON.stringify(edits));
  assert.ok(!("unsavedBase" in identity));
});
