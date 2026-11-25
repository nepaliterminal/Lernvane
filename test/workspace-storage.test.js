import test from "node:test";
import assert from "node:assert/strict";
import { replaceWorkspace, saveWorkspace } from "../src/workspace-storage.js";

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

test("a backup that does not fit leaves the original workspace clean", () => {
  const identity = { key: "workspace" };
  const workspace = { current: identity };
  const storage = {
    getItem: () => "original",
    setItem() {
      throw Error("Quota");
    },
  };
  assert.equal(
    replaceWorkspace(workspace, identity, {}, storage),
    "unavailable",
  );
  assert.equal(workspace.current, identity);
  assert.ok(!("unsavedBase" in identity));
});

test("restore honors unsaved edits and invalidates stale replacements only after saving", () => {
  let value = "other tab";
  const storage = {
    getItem: () => value,
    setItem: (_, next) => {
      value = next;
    },
  };
  const identity = { key: "workspace", unsavedBase: "original" };
  const workspace = { current: identity };
  const backup = { name: "Restored" };
  assert.equal(
    replaceWorkspace(workspace, identity, backup, storage),
    "conflict",
  );
  assert.equal(value, "other tab");
  assert.equal(workspace.current, identity);
  value = "original";
  assert.equal(replaceWorkspace(workspace, identity, backup, storage), "saved");
  assert.notEqual(workspace.current, identity);
  assert.deepEqual(workspace.current, { key: "workspace" });
  assert.equal(replaceWorkspace(workspace, identity, {}, storage), "stale");
  assert.equal(value, JSON.stringify(backup));
});
