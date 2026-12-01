import assert from "node:assert/strict";
import test from "node:test";
import React from "react";
import renderer from "react-test-renderer";
import { createServer } from "vite";

test("the demo reuses its current-topic quiz and a visitor can race again without any account or API", async (t) => {
  const vite = await createServer({
    appType: "custom",
    server: { middlewareMode: true, hmr: false, watch: null },
  });
  t.after(() => vite.close());
  const { default: ClassPacing } = await vite.ssrLoadModule(
    "/src/ClassPacing.tsx",
  );
  const { demoBattle, demoState } = await vite.ssrLoadModule("/src/demo.ts");
  const sample = demoBattle();
  assert.equal(sample.topic, "Cellular energetics");
  assert.equal(
    sample.quiz,
    demoState().quizzes.find((quiz) => quiz.id === sample.quiz.id),
  );

  const fetch = globalThis.fetch;
  globalThis.fetch = () => assert.fail("Demo made an API request");
  globalThis.window = { setInterval, clearInterval };
  t.after(() => {
    globalThis.fetch = fetch;
    delete globalThis.window;
  });
  let page;
  renderer.act(() => {
    page = renderer.create(
      React.createElement(ClassPacing, {
        user: null,
        signIn: () => assert.fail("Unexpected sign in"),
        authBusy: false,
        quizzes: [],
        demoBattle: sample,
      }),
    );
  });
  const button = (label) =>
    page.root
      .findAllByType("button")
      .find((node) =>
        node.children.some(
          (child) => typeof child === "string" && child.trim() === label,
        ),
      );
  try {
    renderer.act(() => button("Start demo race").props.onClick());
    sample.quiz.questions.forEach((question, i, questions) => {
      const form = page.root.findByType("form");
      assert.equal(form.findByType("legend").children[0], question.prompt);
      assert.equal(
        button(i === questions.length - 1 ? "Finish race" : "Next question")
          .props.disabled,
        true,
      );
      renderer.act(() =>
        form.findAllByType("input")[question.answer].props.onChange(),
      );
      if (i < questions.length - 1)
        renderer.act(() => button("Next question").props.onClick());
      else renderer.act(() => form.props.onSubmit({ preventDefault() {} }));
    });
    const text = JSON.stringify(page.toJSON());
    assert.match(text, /You got 5 of 5 right/);
    assert.match(text, /You win!/);
    assert.match(text, /TurboJay/);
    renderer.act(() => button("Race again").props.onClick());
    assert.equal(
      page.root.findByType("legend").children[0],
      sample.quiz.questions[0].prompt,
    );
    assert.equal(
      page.root.findAllByType("input").some((node) => node.props.checked),
      false,
    );
  } finally {
    renderer.act(() => page.unmount());
  }
});

test("Class pacing stays usable and shows a friendly battle message before migration", async (t) => {
  const vite = await createServer({
    appType: "custom",
    server: { middlewareMode: true, hmr: false, watch: null },
  });
  t.after(() => vite.close());
  const { default: ClassPacing } = await vite.ssrLoadModule(
    "/src/ClassPacing.tsx",
  );

  const fetch = globalThis.fetch;
  globalThis.location = new URL("https://study.example/?class-pacing=");
  globalThis.window = Object.assign(new EventTarget(), {
    setInterval,
    clearInterval,
  });
  globalThis.document = Object.assign(new EventTarget(), {
    visibilityState: "visible",
  });
  t.after(() => {
    globalThis.fetch = fetch;
    delete globalThis.location;
    delete globalThis.window;
    delete globalThis.document;
  });
  const item = { id: "class", name: "Grade 6 Math", owner: true };
  globalThis.fetch = async (url, { body }) => {
    const { action } = JSON.parse(body);
    if (url === "/api/class-pacing") {
      if (action === "list") return Response.json({ classes: [item] });
      assert.equal(action, "get");
      return Response.json({
        ...item,
        startDate: "2026-09-01",
        units: [{ title: "Fractions", weeks: 2 }],
        week: 1,
        revision: 1,
      });
    }
    assert.equal(url, "/api/quiz-battle");
    assert.equal(action, "view");
    return Response.json(
      {
        code: "quiz_battle_not_set_up",
        error: "Quiz Battle isn't set up yet.",
      },
      { status: 503 },
    );
  };
  let page;
  try {
    await renderer.act(async () => {
      page = renderer.create(
        React.createElement(ClassPacing, {
          user: { uid: "owner", getIdToken: async () => "test-token" },
          signIn() {},
          authBusy: false,
          quizzes: [],
        }),
      );
    });
    const headings = page.root
      .findAllByType("h2")
      .flatMap((node) => node.children);
    assert.ok(headings.includes("Grade 6 Math"));
    assert.ok(headings.includes("Unit roadmap"));
    const battle = page.root.findByProps({ "aria-label": "Quiz Battle" });
    assert.deepEqual(battle.findByProps({ role: "status" }).children, [
      "Quiz Battle isn't set up yet.",
    ]);
    assert.equal(battle.findAllByType("button").length, 0);
  } finally {
    if (page) renderer.act(() => page.unmount());
  }
});

test("the class battle timer subtracts network delay but not time spent getting the sign-in token", async (t) => {
  const vite = await createServer({
    appType: "custom",
    server: { middlewareMode: true, hmr: false, watch: null },
  });
  t.after(() => vite.close());
  const { ClassQuizBattle } = await vite.ssrLoadModule("/src/QuizBattle.tsx");
  let clock = 0;
  const now = globalThis.performance;
  const fetch = globalThis.fetch;
  globalThis.performance = { now: () => clock };
  globalThis.window = { setInterval, clearInterval };
  globalThis.document = new EventTarget();
  t.after(() => {
    globalThis.performance = now;
    globalThis.fetch = fetch;
    delete globalThis.window;
    delete globalThis.document;
  });
  globalThis.fetch = async () => {
    clock += 2_000;
    return Response.json({
      topic: "Fractions",
      week: 1,
      battle: {
        id: "battle",
        title: "Race",
        questionCount: 1,
        phase: "racing",
        remainingMs: 90_000,
        questions: [{ prompt: "What is half of 8?", options: ["4", "8"] }],
        standings: [],
      },
    });
  };
  let page;
  try {
    await renderer.act(async () => {
      page = renderer.create(
        React.createElement(ClassQuizBattle, {
          user: {
            getIdToken: async () => {
              clock += 3_000;
              return "test-token";
            },
          },
          classId: "class",
          owner: false,
          topic: "Fractions",
          week: 1,
          quizzes: [],
        }),
      );
    });
    const timer = page.root.findByProps({ role: "timer" });
    assert.equal(
      timer.children
        .filter((child) => typeof child === "string")
        .join("")
        .trim(),
      "88s left",
    );
  } finally {
    if (page) renderer.act(() => page.unmount());
  }
});
