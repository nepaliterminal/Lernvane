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
