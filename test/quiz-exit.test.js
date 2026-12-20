import test from "node:test";
import assert from "node:assert/strict";
import { createQuizExitGuard } from "../src/quizExit.ts";

test("only unfinished attempts prompt when leaving through the workspace", () => {
  const guard = createQuizExitGuard();
  const noPrompt = () => assert.fail("unexpected confirmation");
  assert.equal(guard.canLeave(noPrompt), true);
  const finish = guard.protect();
  assert.equal(
    guard.canLeave(() => false),
    false,
  );
  assert.equal(
    guard.canLeave(() => true),
    true,
  );
  finish();
  assert.equal(guard.canLeave(noPrompt), true);
});

test("the in-app prompt defers navigation and supports cancelling a history change", () => {
  let dialog;
  const guard = createQuizExitGuard((leave, stay) => { dialog = { leave, stay }; });
  const navigate = test.mock.fn();
  const restore = test.mock.fn();
  const finish = guard.protect();
  guard.requestLeave(navigate, restore);
  assert.equal(navigate.mock.callCount(), 0);
  dialog.stay();
  assert.equal(restore.mock.callCount(), 1);
  guard.requestLeave(navigate, restore);
  dialog.leave();
  assert.equal(navigate.mock.callCount(), 1);
  finish();
  guard.requestLeave(navigate);
  assert.equal(navigate.mock.callCount(), 2);
});
