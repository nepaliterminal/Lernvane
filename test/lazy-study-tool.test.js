import assert from "node:assert/strict";
import test from "node:test";
import React from "react";
import renderer from "react-test-renderer";
import { createServer } from "vite";

test("a rejected lazy tool leaves the workspace mounted and offers a reload", async (t) => {
  const vite = await createServer({
    appType: "custom",
    server: { middlewareMode: true, hmr: false, watch: null },
  });
  t.after(() => vite.close());
  const { default: LazyStudyTool, LazyStudyToolQuizExit } =
    await vite.ssrLoadModule("/src/LazyStudyTool.tsx");
  const { createQuizExitGuard } = await vite.ssrLoadModule("/src/quizExit.ts");
  const quizExit = createQuizExitGuard();
  let reject;
  const Unavailable = React.lazy(
    () => new Promise((_, rejectLoad) => (reject = rejectLoad)),
  );
  const element = React.createElement;
  const layout = (page, view) =>
    element(
      LazyStudyToolQuizExit.Provider,
      { value: quizExit },
      element(
        "main",
        null,
        element("nav", null, "Workspace navigation"),
        element(LazyStudyTool, { key: page }, view),
      ),
    );
  const reload = t.mock.fn();
  const confirm = t.mock.fn(() => false);
  const previousWindow = globalThis.window;
  globalThis.window = { location: { reload }, confirm };
  t.after(() => {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
  });
  let app;
  renderer.act(() => {
    app = renderer.create(layout("Study Library", element(Unavailable)));
  });
  t.after(() => renderer.act(() => app.unmount()));
  const status = (role) => app.root.findByProps({ role });
  assert.equal(status("status").children[0], "Loading study tool…");
  const nav = app.root.findByType("nav");

  const log = console.error;
  const error = t.mock.method(console, "error", (message, ...args) => {
    if (!String(message).includes("The above error occurred")) {
      log(message, ...args);
    }
  });
  try {
    await renderer.act(async () => {
      reject(new TypeError("Failed to fetch dynamically imported module"));
    });
  } finally {
    error.mock.restore();
  }
  assert.equal(app.root.findByType("nav"), nav);
  assert.equal(
    status("alert").findByType("p").children[0],
    "Couldn’t load this study tool.",
  );
  const button = status("alert").findByType("button");
  assert.equal(button.children[0], "Reload page");
  button.props.onClick();
  assert.equal(reload.mock.callCount(), 1);
  assert.equal(confirm.mock.callCount(), 0);

  const release = quizExit.protect();
  button.props.onClick();
  assert.equal(confirm.mock.callCount(), 1);
  assert.deepEqual(confirm.mock.calls[0].arguments, [
    "Leave this quiz? Your answers will not be saved.",
  ]);
  assert.equal(reload.mock.callCount(), 1);
  assert.equal(app.root.findByType("nav"), nav);

  confirm.mock.mockImplementationOnce(() => true);
  button.props.onClick();
  assert.equal(confirm.mock.callCount(), 2);
  assert.equal(reload.mock.callCount(), 2);
  release();

  renderer.act(() =>
    app.update(layout("Overview", element("h1", null, "Overview"))),
  );
  assert.equal(app.root.findByType("nav"), nav);
  assert.equal(app.root.findAllByProps({ role: "alert" }).length, 0);
  assert.equal(app.root.findByType("h1").children[0], "Overview");
});
