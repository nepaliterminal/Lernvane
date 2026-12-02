import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import renderer from "react-test-renderer";
import { createServer } from "vite";
import { emptyCurriculum } from "../src/curriculum.ts";

const { act } = renderer;
const feedback = [
  "### Misconceptions to correct",
  '**Incorrect claim:** "The intercept measures steepness."',
  "**Correction:** The slope measures steepness; the y-intercept is where the line crosses the y-axis.",
].join("\n\n");
const label = (node) =>
  node.children.filter((part) => typeof part === "string").join("");
const button = (app, text) =>
  app.root.findAllByType("button").find((node) => label(node).trim() === text);

async function loadCoach(t) {
  const vite = await createServer({
    appType: "custom",
    server: { middlewareMode: true, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true },
  });
  t.after(() => vite.close());
  const { default: CurriculumCoach } = await vite.ssrLoadModule(
    "/src/CurriculumCoach.tsx",
  );
  return CurriculumCoach;
}

const profile = {
  ...emptyCurriculum("2026-08-24"),
  school: "School",
  grade: "9",
  course: "Algebra I",
  currentTopic: "Slope and intercepts",
};

test("teach-it-back reviews the current topic and keeps the draft when revising or retrying", async (t) => {
  const CurriculumCoach = await loadCoach(t);
  let app;
  const requests = [];
  const props = {
    profile,
    subjects: [],
    mistakes: [],
    packets: [],
    allowance: 2,
    offline: false,
    runAI: async (...args) => {
      requests.push(args);
      if (requests.length === 2) throw Error("Try again later.");
      return requests.length === 1
        ? feedback
        : "### Misconceptions to correct\nNone found";
    },
    save() {},
    sessionTitles: [],
  };
  const render = (patch) =>
    React.createElement(CurriculumCoach, { ...props, ...patch });
  act(() => {
    app = renderer.create(render());
  });
  t.after(() => act(() => app.unmount()));
  const draft = () => app.root.findByProps({ id: "teach-back-explanation" });
  const submit = () =>
    act(async () => {
      app.root
        .findAllByType("form")
        .find((node) => node.props.className?.includes("teach-back-composer"))
        .props.onSubmit({ preventDefault() {} });
    });

  act(() => button(app, "Teach it back").props.onClick());
  assert.equal(button(app, "Teach it back").props["aria-pressed"], true);
  assert.equal(button(app, "Get feedback").props.disabled, true);
  act(() =>
    draft().props.onChange({
      target: { value: "The intercept measures steepness." },
    }),
  );
  assert.equal(button(app, "Get feedback").props.disabled, false);
  await submit();
  const [[kind, context, explanation]] = requests;
  assert.equal(kind, "teach-it-back");
  const [topicLine, savedCurriculum] = context.split("\n");
  assert.equal(topicLine, 'Selected topic: "Slope and intercepts"');
  assert.equal(
    JSON.parse(savedCurriculum).studentTopicOverride,
    "Slope and intercepts",
  );
  assert.equal(explanation, "The intercept measures steepness.");
  const renderedFeedback = JSON.stringify(app.toJSON());
  assert.match(
    renderedFeedback,
    /Incorrect claim:.*The intercept measures steepness/,
  );
  assert.match(renderedFeedback, /Correction:.*The slope measures steepness/);

  act(() => button(app, "Revise and resend").props.onClick());
  assert.equal(draft().props.value, explanation);
  const revision =
    "The slope measures steepness and the intercept is where y starts.";
  act(() => draft().props.onChange({ target: { value: revision } }));
  await submit();
  assert.match(
    JSON.stringify(app.root.findByProps({ role: "alert" }).children),
    /Your draft is still here/,
  );
  assert.equal(draft().props.value, revision);
  act(() => app.update(render({ allowance: 0 })));
  assert.equal(button(app, "Send revision").props.disabled, true);
  await submit();
  assert.equal(requests.length, 2);
  act(() => app.update(render()));
  await submit();
  assert.equal(requests[2][2], revision);
  assert.match(JSON.stringify(app.toJSON()), /None found/);

  act(() => button(app, "Ask the coach").props.onClick());
  assert.equal(app.root.findByProps({ role: "log" }).props.hidden, false);
  act(() => {
    app.update(render({ profile: { ...profile, currentTopic: "" } }));
    button(app, "Teach it back").props.onClick();
  });
  assert.equal(
    app.root.findAllByProps({ id: "teach-back-explanation" }).length,
    0,
  );
  assert.equal(requests.length, 3);
  assert.match(
    JSON.stringify(app.toJSON()),
    /Add a topic override or map a lesson/,
  );
});

test("canceling curriculum edits preserves teach-it-back work, while a new topic resets it", async (t) => {
  const CurriculumCoach = await loadCoach(t);
  const render = (currentTopic) =>
    React.createElement(CurriculumCoach, {
      profile: { ...profile, currentTopic },
      subjects: [],
      mistakes: [],
      packets: [],
      allowance: 2,
      offline: false,
      runAI: async () => feedback,
      save() {},
      sessionTitles: [],
    });
  let app;
  act(() => {
    app = renderer.create(render(profile.currentTopic));
  });
  t.after(() => act(() => app.unmount()));
  const draft = () => app.root.findByProps({ id: "teach-back-explanation" });
  const layout = () => app.root.findByProps({ className: "curriculum-layout" });
  const cancelEdit = () => {
    act(() => button(app, "Edit curriculum & pacing").props.onClick());
    assert.equal(layout().props.hidden, true);
    act(() => button(app, "Cancel").props.onClick());
    assert.equal(layout().props.hidden, false);
  };

  act(() => button(app, "Teach it back").props.onClick());
  const explanation = "The intercept measures steepness.";
  act(() => draft().props.onChange({ target: { value: explanation } }));
  cancelEdit();
  assert.equal(draft().props.value, explanation);
  await act(async () => {
    app.root
      .findByProps({ className: "curriculum-composer teach-back-composer" })
      .props.onSubmit({ preventDefault() {} });
  });
  cancelEdit();
  assert.match(
    JSON.stringify(app.toJSON()),
    /Correction:.*The slope measures steepness/,
  );
  act(() => button(app, "Revise and resend").props.onClick());
  assert.equal(draft().props.value, explanation);

  act(() => app.update(render("Solving systems")));
  assert.equal(draft().props.value, "");
  assert.equal(
    app.root.findAllByProps({ className: "teach-back-feedback" }).length,
    0,
  );
  assert.match(JSON.stringify(app.toJSON()), /Solving systems/);
});
