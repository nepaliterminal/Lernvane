import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import renderer from "react-test-renderer";
import { createServer } from "vite";

test("a second invite opened in the same tab shows a new join prompt", async (t) => {
  const vite = await createServer({
    appType: "custom",
    server: { middlewareMode: true, hmr: false, watch: null },
  });
  t.after(() => vite.close());
  const { default: ClassPacing } = await vite.ssrLoadModule(
    "/src/ClassPacing.tsx",
  );
  const { fetch: realFetch } = globalThis;
  globalThis.location = new URL(
    "https://study.example/?class-pacing=#invite=first",
  );
  globalThis.history = {
    replaceState: (_state, _title, url) => {
      location.href = url;
    },
  };
  globalThis.window = Object.assign(new EventTarget(), {
    setInterval,
    clearInterval,
  });
  globalThis.document = Object.assign(new EventTarget(), {
    visibilityState: "hidden",
  });
  const joined = [];
  globalThis.fetch = async (_url, { body }) => {
    const { action, invite } = JSON.parse(body);
    if (action === "list") return Response.json({ classes: joined });
    assert.equal(action, "join");
    const item = { id: invite, name: invite, owner: false };
    joined.push(item);
    return Response.json(item);
  };
  t.after(() => {
    delete globalThis.window;
    delete globalThis.document;
    delete globalThis.location;
    delete globalThis.history;
    globalThis.fetch = realFetch;
  });
  let page;
  await renderer.act(async () => {
    page = renderer.create(
      React.createElement(ClassPacing, {
        user: { uid: "student", getIdToken: async () => "test-only-token" },
        signIn() {},
        authBusy: false,
      }),
    );
  });
  const joinButton = () =>
    page.root
      .findAllByType("button")
      .find((button) => button.children.includes("Join class"));
  try {
    assert.equal(page.root.findAllByType("h1").length, 0);
    await renderer.act(async () => joinButton().props.onClick());
    assert.equal(location.hash, "");
    assert.equal(joinButton(), undefined);
    renderer.act(() => {
      location.hash = "invite=second";
      window.dispatchEvent(new Event("hashchange"));
    });
    await renderer.act(async () => joinButton().props.onClick());
    assert.equal(location.hash, "");
    assert.deepEqual(
      joined.map(({ id }) => id),
      ["first", "second"],
    );
  } finally {
    renderer.act(() => page.unmount());
  }
});
