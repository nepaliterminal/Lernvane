import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { act, create } from "react-test-renderer";
import { createServer } from "vite";
import { initialState, today } from "../src/model.ts";
import { protect } from "../server/gate.js";
import { signToken } from "../server/security.js";

test("Sunset uses the existing sign-in gate and a fixed same-site destination", async () => {
  const env = {
    CRAMLY_ADMIN_PASSWORD: "test-admin-only",
    CRAMLY_SESSION_SECRET: "test-only-session-secret-sunset-app",
  };
  const url = "https://test.example/signin?sunset&next=https://other.example";
  const page = await protect(new Request(url), env);
  assert.match(await page.text(), /Log in to Lernvane/);
  const token = await signToken(
    "site",
    { account: "test" },
    Date.now() + 60000,
    env,
  );
  const headers = { Cookie: "cramly_site=" + token };
  const result = await protect(new Request(url, { headers }), env);
  assert.equal(result.status, 303);
  assert.equal(result.headers.get("location"), "/?sunset");
  const regular = await protect(
    new Request("https://test.example/signin", { headers }),
    env,
  );
  assert.equal(regular.headers.get("location"), "/");
});

test("the desk scopes practice, notes and the coach to the selected folder", async (t) => {
  const vite = await createServer({
    appType: "custom",
    server: { middlewareMode: true, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true },
  });
  t.after(() => vite.close());
  const { StudyDesk } = await vite.ssrLoadModule("/src/sunset/StudyDesk.tsx");
  const { FocusTimerProvider } = await vite.ssrLoadModule(
    "/src/FocusTimer.tsx",
  );
  const s = initialState();
  assert.equal(s.theme, "dark");
  s.subjects = ["French", "History", "Algebra", "Biology"].map((name) => ({
    name,
    id: name,
    exam: "",
    color: "sage",
  }));
  s.notes = [
    {
      id: "n",
      subject: "Biology",
      title: "Cell notes",
      body: "A cell",
      updated: today(),
    },
  ];
  s.reviewPackets = s.subjects.map(({ id }) => ({
    id,
    subject: id,
    title: id + " review",
    testDate: today(),
    topics: [id],
    text: "1. No star\n★ 2. " + id + " question",
  }));
  const go = t.mock.fn();
  const select = t.mock.fn();
  let view;
  const el = React.createElement;
  act(() => {
    view = create(
      el(
        FocusTimerProvider,
        { s },
        el(StudyDesk, { s, selected: "Biology", go, select }),
      ),
    );
  });
  t.after(() => act(() => view.unmount()));
  const click = (name) =>
    act(() =>
      view.root
        .findAllByType("button")
        .find(
          (n) =>
            n.props["aria-label"] === name ||
            n.children.some(
              (child) => typeof child === "string" && child.trim() === name,
            ),
        )
        .props.onClick(),
    );
  assert.equal(view.root.findByType("h2").children[0], "Biology review");
  assert.doesNotMatch(JSON.stringify(view.toJSON()), /No star|French question/);
  click("Practice starred");
  assert.equal(go.mock.callCount(), 0);
  click("Ask coach");
  assert.deepEqual(go.mock.calls[0].arguments, [
    "Curriculum coach",
    {
      packetId: "Biology",
      subject: "Biology",
      question: "2. Biology question",
    },
  ]);
  click("Read packet");
  assert.deepEqual(go.mock.calls[1].arguments, [
    "Review packets",
    { subject: "Biology", addPacket: true },
  ]);
  click("Timer settings");
  assert.deepEqual(go.mock.calls[2].arguments, ["Focus", {subject: "Biology"}]);
  click("Previous subjects");
  assert.equal(select.mock.calls[0].arguments[0], "French");
});

test("note previews clean formatting before truncating and preserve arithmetic", async () => {
  const { noteExcerpt } = await import("../src/noteExcerpt.ts");
  assert.equal(noteExcerpt("## Big picture\n- **Glycolysis** and [ATP](https://example.com)", 100), "Big picture Glycolysis and ATP");
  assert.equal(noteExcerpt("## **Glycolysis**", 5), "Glyco…");
  assert.equal(noteExcerpt("3 * 2 = 6 and x_y", 30), "3 * 2 = 6 and x_y");
});

test("view links preserve demo mode and accept only workspace views", async () => {
  const { initialView, viewUrl } = await import("../src/Navigation.ts");
  const url = viewUrl("Study Library", "https://study.example/workspace/?demo&coach#invite=private");
  assert.equal(initialView(url.search), "Study Library");
  assert.equal(url.searchParams.has("demo"), true);
  assert.equal(url.hash, "");
  assert.equal(initialView("?view=missing"), "Overview");
  assert.equal(initialView("?class-pacing"), "Class pacing");
  assert.equal(initialView("?promo_campaign=seven-days-free"), "Plans");
});
