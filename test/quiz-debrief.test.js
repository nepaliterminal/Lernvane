import assert from "node:assert/strict";
import test from "node:test";
import {
  buildDebriefFocus,
  resolveQuestionTopic,
  reviewPlan,
  topicBreakdown,
} from "../src/quizDebrief.ts";
import { quizOutcome } from "../src/quizOutcome.ts";

test("topic breakdown counts the submitted attempt and prioritizes most misses", () => {
  const answers = [
    { topic: "Cells", correct: true },
    { topic: "Cells", correct: false },
    { topic: " DNA ", correct: false },
    { topic: "DNA", correct: false },
    { topic: "", correct: true },
  ];
  assert.deepEqual(topicBreakdown(answers), [
    { topic: "DNA", total: 2, right: 0 },
    { topic: "Cells", total: 2, right: 1 },
    { topic: "General", total: 1, right: 1 },
  ]);
});

test("empty or all-correct topic data offers no missed topic", () => {
  assert.deepEqual(topicBreakdown([]), []);
  assert.ok(
    topicBreakdown([{ topic: "__proto__", correct: true }]).every(
      (t) => t.right === t.total,
    ),
  );
});

test("a review is identifiable per attempt and belongs to its subject", () => {
  const a = { id: "attempt-1", subject: "biology" };
  const plan = reviewPlan(a, "DNA", "2026-11-25");
  assert.deepEqual(plan, {
    id: "debrief:attempt-1",
    subject: "biology",
    title: "Review DNA",
    minutes: 10,
    date: "2026-11-25",
    done: false,
  });
  assert.equal(plan.id, reviewPlan(a, "DNA", "2026-11-26").id);
  assert.notEqual(
    plan.id,
    reviewPlan({ ...a, id: "attempt-2" }, "DNA", "2026-11-25").id,
  );
});

test("resolveQuestionTopic prefers specific concepts over the whole quiz title", () => {
  assert.equal(
    resolveQuestionTopic(
      {
        topic: "Calvin cycle",
        prompt: "What does the Calvin cycle use?",
        answer: "Carbon dioxide",
      },
      "QA Test — Photosynthesis",
    ),
    "Calvin cycle",
  );
  assert.equal(
    resolveQuestionTopic(
      {
        topic: "QA Test — Photosynthesis",
        prompt: "What does the Calvin cycle use to build sugar precursors?",
        answer: "Carbon dioxide",
        explanation:
          "The Calvin cycle uses carbon dioxide to build sugar precursors.",
      },
      "QA Test — Photosynthesis",
    ),
    "Calvin cycle",
  );
  assert.equal(
    resolveQuestionTopic(
      {
        topic: "QA Test — Photosynthesis",
        prompt:
          "Which term fits this description? where photosynthesis happens in plant cells.",
        answer: "Chloroplasts",
      },
      "QA Test — Photosynthesis",
    ),
    "Chloroplasts",
  );
});

test("buildDebriefFocus leads with the missed concept and one targeted next question", () => {
  const missed = [
    {
      id: "q1",
      topic: "QA Test — Photosynthesis",
      prompt: "What does the Calvin cycle use to build sugar precursors?",
      options: ["Carbon dioxide", "Oxygen", "Water"],
      answerIndex: 0,
      chosenIndex: 1,
      explanation:
        "The Calvin cycle uses carbon dioxide to build sugar precursors.",
    },
  ];
  const focus = buildDebriefFocus(missed, "QA Test — Photosynthesis");
  assert.ok(focus);
  assert.equal(focus.concept, "Calvin cycle");
  assert.equal(focus.chosen, "Oxygen");
  assert.equal(focus.answer, "Carbon dioxide");
  assert.match(focus.takeaway, /carbon dioxide/i);
  assert.equal(focus.nextQuestion.concept, "Calvin cycle");
  assert.equal(
    focus.nextQuestion.options[focus.nextQuestion.answerIndex],
    "Carbon dioxide",
  );
  assert.notEqual(focus.nextQuestion.answerIndex, 0);
  const plan = reviewPlan(
    {
      id: "a1",
      quiz: "q",
      subject: "bio",
      date: "2026-12-05",
      correct: 2,
      total: 3,
      topics: [],
    },
    focus.concept,
    "2026-12-05",
  );
  assert.equal(plan.title, "Review Calvin cycle");
});

test("targeted next question uses a sibling concept question when available and never leaks the answer", () => {
  const missed = [
    {
      id: "q1",
      topic: "Chloroplasts",
      prompt:
        "Which term fits this description? where photosynthesis happens in plant cells.",
      options: ["Chloroplasts", "Thylakoids", "Chlorophyll"],
      answerIndex: 0,
      chosenIndex: 1,
      explanation: "Chloroplasts are where photosynthesis happens in plant cells.",
    },
  ];
  const focus = buildDebriefFocus(missed, "Photosynthesis");
  assert.ok(focus);
  assert.doesNotMatch(focus.nextQuestion.prompt, /chloroplasts/i);

  const sibling = {
    id: "q2",
    prompt: "Why would a plant cell without chloroplasts fail to make sugars?",
    options: ["Photosynthesis happens in chloroplasts", "Thylakoids store water"],
    answer: 0,
    explanation: "Photosynthesis happens in chloroplasts.",
    topic: "Chloroplasts",
  };
  const withSibling = buildDebriefFocus(missed, "Photosynthesis", [sibling]);
  assert.ok(withSibling);
  assert.equal(withSibling.nextQuestion.prompt, sibling.prompt);
});

test("buildDebriefFocus handles restored questions with omitted explanations", () => {
  const missed = [
    {
      id: "q1",
      topic: "Chlorophyll",
      prompt: "What does chlorophyll absorb?",
      options: ["Light energy", "Carbon dioxide"],
      answerIndex: 0,
      chosenIndex: 1,
      explanation: undefined,
    },
  ];
  const sibling = {
    id: "q2",
    topic: "Chlorophyll",
    prompt: "Which pigment absorbs light energy?",
    options: ["Chlorophyll", "Thylakoids"],
    answer: 0,
    explanation: undefined,
  };
  const focus = buildDebriefFocus(missed, "Photosynthesis");
  assert.ok(focus);
  assert.equal(focus.nextQuestion.explanation, "");
  assert.match(focus.takeaway, /Light energy/);

  const withSibling = buildDebriefFocus(missed, "Photosynthesis", [sibling]);
  assert.ok(withSibling);
  assert.equal(withSibling.nextQuestion.explanation, "");
});

test("targeted next question preserves order for positional choices like All of the above", () => {
  const options = ["Light energy", "Water", "Carbon dioxide", "All of the above"];
  const focus = buildDebriefFocus(
    [
      {
        id: "q1",
        topic: "Photosynthesis inputs",
        prompt: "What do plants use to make sugars?",
        options,
        answerIndex: 3,
        chosenIndex: 0,
        explanation:
          "Plants use light energy, water, and carbon dioxide to make sugars.",
      },
    ],
    "Photosynthesis",
  );
  assert.ok(focus);
  assert.deepEqual(focus.nextQuestion.options, options);
  assert.equal(focus.nextQuestion.answerIndex, 3);
});

test("quizOutcome preserves the lesson topic for Study Library practice", () => {
  const lesson = { title: "Adding unlike fractions", subject: "Math" };
  const quiz = {
    id: "lib-1",
    title: lesson.title,
    subject: "",
    questions: [
      {
        id: "q1",
        prompt: "What is 1/3 + 1/6?",
        options: ["1/2", "2/9", "1/3"],
        answer: 0,
        explanation: "Rewrite 1/3 as 2/6, then add 1/6 to get 3/6 = 1/2.",
        topic: lesson.title,
      },
    ],
  };
  const { attempt, missed } = quizOutcome(quiz, [1], lesson);
  assert.equal(attempt.topics[0].topic, lesson.title);
  assert.equal(missed[0].topic, lesson.title);
});
