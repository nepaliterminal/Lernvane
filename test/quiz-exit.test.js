import test from "node:test";
import assert from "node:assert/strict";
import { createQuizExitGuard } from "../src/quizExit.ts";

test("an active quiz prompts before navigation and removes its unload warning when finished", () => {
  const guard = createQuizExitGuard();
  const tab = new EventTarget();
  const unload = () => {
    const event = new Event("beforeunload", { cancelable: true });
    Object.defineProperty(event, "returnValue", { writable: true });
    return tab.dispatchEvent(event);
  };
  const noPrompt = () => assert.fail("unexpected confirmation");
  assert.equal(guard.canLeave(noPrompt), true);
  assert.equal(unload(), true);
  const finish = guard.protect(tab);
  assert.equal(
    guard.canLeave(() => false),
    false,
  );
  assert.equal(unload(), false);
  assert.equal(
    guard.canLeave(() => true),
    true,
  );
  finish();
  assert.equal(guard.canLeave(noPrompt), true);
  assert.equal(unload(), true);
});
