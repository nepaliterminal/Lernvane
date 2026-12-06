import assert from "node:assert/strict";
import test from "node:test";
import { watchPresence } from "../docs/presence.js";

test("presence pings only while visible, reuses its tab ID and stops on cleanup", async () => {
  const tab = "8e17a9a9-5649-4f77-9cec-7bd7475db4c7";
  const calls = [];
  let tick;
  let visibilityChange;
  const document = {
    visibilityState: "hidden",
    addEventListener(event, callback) {
      assert.equal(event, "visibilitychange");
      visibilityChange = callback;
    },
    removeEventListener(event, callback) {
      assert.equal(event, "visibilitychange");
      assert.equal(callback, visibilityChange);
      visibilityChange = null;
    },
  };
  const browser = {
    document,
    crypto: { randomUUID: () => tab },
    setInterval(callback, interval) {
      assert.equal(interval, 60_000);
      tick = callback;
      return 42;
    },
    clearInterval(timer) {
      assert.equal(timer, 42);
    },
  };
  const stop = watchPresence(
    { getIdToken: async () => "token" },
    {
      browser,
      request: async (...args) => {
        calls.push(args);
        return new Response(null, { status: 503 });
      },
    },
  );
  await tick();
  assert.deepEqual(calls, []);
  document.visibilityState = "visible";
  await visibilityChange();
  await tick();
  const expected = [
    "/api/usage?event=heartbeat",
    {
      method: "POST",
      headers: { Authorization: "Bearer token", "X-Cramly-Tab": tab },
    },
  ];
  assert.deepEqual(calls, [expected, expected]);
  stop();
  await tick();
  assert.equal(visibilityChange, null);
  assert.equal(calls.length, 2);
});
