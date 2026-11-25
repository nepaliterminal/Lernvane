import test from "node:test";
import assert from "node:assert/strict";
import {
  finishTimer,
  idleTimer,
  timerRemaining,
  toggleTimer,
  withoutTimer,
} from "../src/focus-timer.js";

const reload = (workspace) => JSON.parse(JSON.stringify(workspace));
const start = new Date(2026, 10, 25, 22, 0).getTime();

test("a running timer keeps its deadline through a reload; pausing doesn't lose partial seconds", () => {
  const started = toggleTimer(idleTimer("focus", 15), start);
  const elapsed = 123_456;
  const left = 15 * 60_000 - elapsed;
  assert.equal(timerRemaining(reload(started), start + elapsed), left);
  const paused = reload(toggleTimer(started, start + elapsed));
  const later = start + 7 * 86_400_000;
  assert.equal(timerRemaining(paused, later), left);
  const resumed = toggleTimer(paused, later);
  assert.equal(resumed.deadline, later + left);
  assert.equal(timerRemaining(resumed, later + left + 1), 0);
});

test("returning the next day credits an expired focus session once, on the day it ended", () => {
  const timer = toggleTimer(idleTimer(), start);
  const old = reload({ sessions: [], focusTimer: timer });
  const later = start + 86_400_000;
  assert.equal(finishTimer(old, timer.deadline, start), old);
  assert.equal(toggleTimer(old.focusTimer, later), old.focusTimer);
  const done = finishTimer(old, timer.deadline, later);
  assert.deepEqual(done.sessions, [
    { id: "timer:" + timer.deadline, date: "2026-11-25", minutes: 25 },
  ]);
  assert.equal(done.focusTimer.remainingMs, 0);
  assert.deepEqual(finishTimer(reload(done), timer.deadline, later), done);
  assert.equal(
    toggleTimer(done.focusTimer, later).deadline,
    later + 25 * 60_000,
  );
});

test("breaks, reset timers, and replaced workspaces do not earn focus minutes", () => {
  const focus = toggleTimer(idleTimer(), start);
  const pause = toggleTimer(idleTimer("break", 5), start);
  for (const focusTimer of [undefined, idleTimer(), pause]) {
    const workspace = { sessions: [], focusTimer };
    assert.equal(
      finishTimer(workspace, focus.deadline, focus.deadline),
      workspace,
    );
  }
  const done = finishTimer(
    { sessions: [], focusTimer: pause },
    pause.deadline,
    pause.deadline,
  );
  assert.deepEqual(done.sessions, []);
  assert.equal(done.focusTimer.deadline, null);
});

test("backups keep completed study history, never active timers", () => {
  const complete = {
    sessions: [{ date: "2026-11-24", minutes: 50 }],
    name: "friend",
  };
  assert.deepEqual(
    withoutTimer({ ...complete, focusTimer: idleTimer() }),
    complete,
  );
  assert.deepEqual(withoutTimer(complete), complete);
});
