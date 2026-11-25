import test from "node:test";
import assert from "node:assert/strict";
import { noteSections } from "../src/noteSections.ts";

test("pasted blank lines separate sections without flattening indentation or lists", () => {
  const source =
    "  if ready:\r\n    study()\r\n\u00a0\r\n\t\r\n  1. revise\r\n  2. repeat";
  assert.deepEqual(noteSections(source), [
    "  if ready:\n    study()",
    "  1. revise\n  2. repeat",
  ]);
  assert.deepEqual(noteSections(" \n\t\n\u00a0"), []);
});
