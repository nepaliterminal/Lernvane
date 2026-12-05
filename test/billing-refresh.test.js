import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { act, create } from "react-test-renderer";
import { useBilling } from "../src/useBilling.ts";

test("subscription check can recover from an outage without changing the subscription", async (t) => {
  const restoreWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", { configurable: true, value: new EventTarget() });
  t.after(() => {
    if (restoreWindow) Object.defineProperty(globalThis, "window", restoreWindow);
    else delete globalThis.window;
  });
  const replies = [
    new Response("temporary failure", { status: 502 }),
    Response.json({ plan: "pro", managed: true, expiresAt: Date.now() + 86_400_000 }),
  ];
  const fetch = t.mock.method(globalThis, "fetch", async () => replies.shift());
  const user = { uid: "student", getIdToken: async () => "fixture" };
  let result, root;
  function Probe() {
    result = useBilling(true, user);
    return null;
  }

  try {
    await act(async () => { root = create(createElement(Probe)); });
    assert.match(result.billing.error, /Could not verify/);
    await act(async () => result.refresh());
    assert.equal(result.billing.plan, "pro");
    assert.equal(result.billing.error, undefined);
    assert.deepEqual(fetch.mock.calls.map(({ arguments: [route] }) => route),
      ["/api/billing?action=status&plan=pro", "/api/billing?action=status&plan=pro"]);
  } finally {
    await act(async () => root?.unmount());
  }
});
