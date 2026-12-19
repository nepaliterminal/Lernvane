import assert from "node:assert/strict";
import test from "node:test";
import React from "react";
import { act, create } from "react-test-renderer";
import { createServer } from "vite";
import { finishTimer, idleTimer, toggleTimer } from "../src/focus-timer.js";

const el = React.createElement;
const start = new Date(2026, 10, 10, 13).getTime();

async function mount(t, initial, reward = async () => false) {
  const vite = await createServer({
    appType: "custom",
    server: { middlewareMode: true, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true },
  });
  t.after(() => vite.close());
  const { default: LazyMode } = await vite.ssrLoadModule("/src/LazyMode.tsx");
  const { FocusTimerProvider, useFocusTimer } = await vite.ssrLoadModule(
    "/src/FocusTimer.tsx",
  );
  const { initialState } = await vite.ssrLoadModule("/src/model.ts");
  let state, controls, root;
  let now = start;
  t.mock.method(Date, "now", () => now);
  const go = t.mock.fn();
  function Focus() {
    controls = useFocusTimer();
    return null;
  }
  function App({ show }) {
    const [s, set] = React.useState(() => ({
      ...initialState(),
      subjects: [
        { id: "bio", name: "Biology", exam: "2026-11-29" },
        { id: "math", name: "Math", exam: "2026-11-12" },
      ],
      ...initial,
    }));
    state = s;
    return el(
      FocusTimerProvider,
      {
        s,
        set,
        reward,
        onFocusElapsed: (end, at) => set((old) => finishTimer(old, end, at)),
      },
      el(Focus),
      show && el(LazyMode, { s, set, go, today: "2026-11-10" }),
    );
  }
  act(() => {
    root = create(el(App, { show: true }));
  });
  t.after(() => act(() => root.unmount()));
  const button = (label) =>
    root.root.findAllByType("button").find(
      (node) =>
        node.children
          .filter((x) => typeof x === "string")
          .join("")
          .trim() === label,
    );
  const click = async (label) => {
    const target = button(label);
    assert.ok(target, "Expected button: " + label);
    await act(async () => {
      target.props.onClick();
    });
  };
  await click("Lazy mode");
  return {
    click,
    go,
    button,
    state: () => state,
    clock: () => controls,
    advance: (ms) => {
      now += ms;
    },
    show: (visible) => act(() => root.update(el(App, { show: visible }))),
  };
}

const startPlan = "Start a 10-minute timer";
test("one click starts the next test's timer in place; Focus and the plan share pause and resume", async (t) => {
  const reward = t.mock.fn(async () => true);
  const app = await mount(
    t,
    { pendingFocusReward: "previous", sessions: [] },
    reward,
  );
  await app.click(startPlan);
  const timer = app.state().focusTimer;
  assert.equal(app.go.mock.callCount(), 0);
  assert.equal(timer.planSubject, "math");
  assert.equal(timer.deadline, start + 600_000);
  assert.equal(timer.duration, 10);
  assert.ok(timer.rewardId);
  assert.deepEqual(
    reward.mock.calls.map((c) => c.arguments),
    [
      ["focus-finished", "previous"],
      ["focus-start", timer.rewardId, 10],
    ],
  );
  app.advance(4200);
  await app.click("Pause timer");
  assert.equal(app.clock().timer.remainingMs, 595_800);
  app.show(false);
  app.advance(3000);
  await act(async () => {
    await app.clock().toggle();
  });
  app.show(true);
  assert.ok(app.button("Pause timer"));
  assert.equal(reward.mock.callCount(), 2);
  const end = app.state().focusTimer.deadline;
  assert.equal(end, start + 603_000);
  const done = finishTimer(app.state(), end, end);
  assert.equal(done.focusTimer.planSubject, undefined);
  assert.equal(done.pendingFocusReward, timer.rewardId);
  assert.equal(done.sessions[0].minutes, 10);
  assert.equal(finishTimer(done, end, end).sessions.length, 1);
});

test("a different running or paused timer stays untouched, including breaks", async (t) => {
  const running = toggleTimer(idleTimer(), start);
  const paused = toggleTimer(running, start + 1_000);
  const rest = toggleTimer(idleTimer("break", 5), start);
  for (const focusTimer of [running, paused, rest]) {
    const app = await mount(t, { focusTimer });
    assert.equal(app.button(startPlan), undefined);
    await app.click("Open existing timer");
    assert.deepEqual(app.go.mock.calls[0].arguments, ["Focus"]);
    assert.equal(app.state().focusTimer, focusTimer);
  }
});

test("a delayed reward response cannot restart a reset timer", async (t) => {
  let resolve;
  const waiting = new Promise((done) => {
    resolve = done;
  });
  const reward = t.mock.fn(() => waiting);
  const app = await mount(t, {}, reward);
  await app.click(startPlan);
  assert.ok(app.button("Starting…").props.disabled);
  await act(async () => {
    await app.clock().toggle();
  });
  assert.equal(reward.mock.callCount(), 1);
  act(() => app.clock().reset("break", 5));
  await act(async () => {
    resolve(true);
  });
  assert.deepEqual(app.state().focusTimer, idleTimer("break", 5));
  assert.equal(app.clock().starting, false);
});
