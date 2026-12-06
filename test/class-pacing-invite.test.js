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

test("a missing schedule disappears from My classes without reloading", async (t) => {
  const vite = await createServer({
    appType: "custom",
    optimizeDeps: { noDiscovery: true, include: [] },
    server: { middlewareMode: true, hmr: false, watch: null },
  });
  t.after(() => vite.close());
  const { default: ClassPacing } = await vite.ssrLoadModule("/src/ClassPacing.tsx");
  const { fetch: realFetch } = globalThis;
  globalThis.location = new URL("https://study.example/?class-pacing=");
  globalThis.window = Object.assign(new EventTarget(), { setInterval, clearInterval });
  globalThis.document = Object.assign(new EventTarget(), { visibilityState: "visible" });
  let classes = [
    { id: "first", name: "First synthetic class", owner: false },
    { id: "second", name: "Second synthetic class", owner: false },
  ];
  globalThis.fetch = async (_url, { body }) => {
    const { action, id } = JSON.parse(body);
    if (action === "list") return Response.json({ classes });
    assert.equal(action, "get");
    const item = classes.find((classItem) => classItem.id === id);
    if (item) return Response.json({
      ...item, startDate: "2025-01-01", units: [], revision: 1, week: 0,
    });
    return id === "first"
      ? Response.json({ error: "Class schedule not found." }, { status: 404 })
      : new Response(null, { status: 404 });
  };
  t.after(() => {
    delete globalThis.window;
    delete globalThis.document;
    delete globalThis.location;
    globalThis.fetch = realFetch;
  });
  const user = { uid: "student", getIdToken: async () => "test-only-token" };
  let page;
  await renderer.act(async () => {
    page = renderer.create(
      React.createElement(ClassPacing, { user, quizzes: [], signIn() {}, authBusy: false }),
    );
  });
  const options = () => page.root.findAllByType("option").map(({ props }) => props.value);
  const refresh = () => renderer.act(async () => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
  try {
    assert.deepEqual(options(), ["first", "second"]);
    assert.equal(page.root.findByType("select").props.value, "first");
    classes = classes.slice(1);
    await refresh();
    assert.deepEqual(options(), ["second"]);
    assert.equal(page.root.findByType("select").props.value, "second");
    assert.ok(
      page.root.findAllByType("h2").some((node) => node.children.includes("Second synthetic class")),
    );
    classes = [];
    await refresh();
    assert.deepEqual(options(), []);
    assert.equal(page.root.findAllByType("select").length, 0);
    assert.equal(page.root.findByProps({ role: "status" }).children.join(""), "Class schedule not found.");
  } finally {
    renderer.act(() => page.unmount());
  }
});

test("owners can turn off an invite, issue a fresh link and remove a member", async (t) => {
  const vite = await createServer({
    appType: "custom",
    server: { middlewareMode: true, hmr: false, watch: null },
  });
  t.after(() => vite.close());
  const { default: ClassPacing } = await vite.ssrLoadModule("/src/ClassPacing.tsx");
  const { fetch: realFetch } = globalThis;
  globalThis.location = new URL("https://study.example/?class-pacing=");
  globalThis.window = Object.assign(new EventTarget(), {
    setInterval,
    clearInterval,
    confirm: () => true,
  });
  globalThis.document = Object.assign(new EventTarget(), {
    visibilityState: "visible",
  });
  const item = { id: "class", name: "Synthetic class", owner: true };
  const actions = [];
  const schedule = { ...item, startDate: "2025-01-01", units: [], week: 0,
    revision: 1, invite: "original", inviteExpiresAt: null };
  globalThis.fetch = async (_url, { body }) => {
    const payload = JSON.parse(body);
    const { action } = payload;
    if (action === "list") return Response.json({ classes: [item] });
    if (action === "get") return Response.json(schedule);
    if (action === "list-members")
      return Response.json({ members: [{ id: "first-member" }, { id: "second-member" }] });
    actions.push(payload);
    if (action === "revoke-invite")
      return Response.json({ invite: null, inviteExpiresAt: null });
    if (action === "rotate-invite")
      return Response.json({ invite: "fresh", inviteExpiresAt: payload.expiresAt });
    assert.equal(action, "remove-member");
    return Response.json({ removed: true });
  };
  t.after(() => {
    delete globalThis.window;
    delete globalThis.document;
    delete globalThis.location;
    globalThis.fetch = realFetch;
  });
  let page;
  const user = { uid: "owner", getIdToken: async () => "test-only-token" };
  const expiryInput = { validity: { badInput: true } };
  await renderer.act(async () => {
    page = renderer.create(
      React.createElement(ClassPacing, { user, quizzes: [], signIn() {}, authBusy: false }),
      { createNodeMock: ({ props }) => props.type === "datetime-local" ? expiryInput : null },
    );
  });
  const link = () => page.root.findAllByProps({ "aria-label": "Class invite link" })[0];
  const click = (label) =>
    renderer.act(async () =>
      page.root.findAllByType("button").find((node) => node.children.includes(label)).props.onClick(),
    );
  try {
    assert.match(link().props.value, /#invite=original$/);
    await click("Rotate link");
    assert.equal(actions.length, 0);
    assert.match(page.root.findByProps({ role: "alert" }).children.join(""), /complete invite expiry/);
    assert.match(link().props.value, /#invite=original$/);
    await click("Turn off link");
    assert.equal(link(), undefined);
    expiryInput.validity.badInput = false;
    const expiry = "2099-12-31T17:30";
    renderer.act(() =>
      page.root.findByProps({ type: "datetime-local" }).props.onChange({ target: { value: expiry } }),
    );
    await click("Turn on with a new link");
    assert.match(link().props.value, /#invite=fresh$/);
    const removal = (id) => page.root.findAllByProps({ "aria-label": `Remove member ${id}` })[0];
    await renderer.act(async () => removal("first-member").props.onClick());
    assert.equal(removal("first-member"), undefined);
    assert.ok(removal("second-member"));
    assert.deepEqual(actions, [
      { action: "revoke-invite", id: item.id },
      { action: "rotate-invite", id: item.id, expiresAt: new Date(expiry).toISOString() },
      { action: "remove-member", id: item.id, memberId: "first-member" },
    ]);
  } finally {
    renderer.act(() => page.unmount());
  }
});
