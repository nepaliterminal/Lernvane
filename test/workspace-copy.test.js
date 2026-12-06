import assert from "node:assert/strict";
import test from "node:test";
import { studyEvents } from "../server/cloud-store.js";
import { emptyCurriculum } from "../src/curriculum.ts";
import { countLabel } from "../src/countLabel.ts";
import { studySnapshot } from "../src/max/cloud-history/snapshot.js";
import { initialState } from "../src/model.ts";
import { attemptLabels, quizOutcome } from "../src/quizOutcome.ts";

test("subject totals handle one, many, and zero", () => {
  const labels = [
    countLabel(1, "note"),
    countLabel(8, "card"),
    countLabel(1, "quiz", "quizzes"),
  ];
  assert.equal(labels.join(" · "), "1 note · 8 cards · 1 quiz");
  assert.equal(countLabel(0, "quiz", "quizzes"), "0 quizzes");
  assert.equal(countLabel(1, "flashcard"), "1 flashcard");
});

test("Library practice stores lesson labels and keeps legacy attempts readable", () => {
  const lesson = { title: "Fractions when the whole changes", subject: "Math" };
  const quiz = {
    id: "library-lesson",
    title: lesson.title,
    subject: "",
    questions: [
      {
        id: "q",
        prompt: "Which fraction?",
        answer: 0,
        options: ["A", "B"],
        topic: "Fractions",
      },
    ],
  };
  const { attempt } = quizOutcome(quiz, [0], lesson);
  assert.equal(attempt.correct, 1);
  assert.equal(attempt.subject, "");
  assert.deepEqual(attempt.libraryLesson, lesson);
  assert.deepEqual(attemptLabels(attempt, undefined, "General"), lesson);

  const legacy = quizOutcome(quiz, [0]).attempt;
  assert.deepEqual(attemptLabels(legacy, undefined, "General", lesson), lesson);
  assert.deepEqual(attemptLabels(legacy, "Saved quiz", "Algebra"), {
    title: "Saved quiz",
    subject: "Algebra",
  });
  assert.deepEqual(attemptLabels(legacy, undefined, "General"), {
    title: "Previous quiz",
    subject: "General",
  });

  const snapshot = studySnapshot({
    ...initialState(),
    attempts: [attempt, legacy],
  });
  assert.deepEqual(snapshot.attempts, [attempt, legacy]);
  const [{ detail }] = studyEvents(snapshot);
  assert.equal(detail.title, lesson.title);
  assert.equal(detail.subject, lesson.subject);
});

test("a saved subject-to-course link survives a workspace snapshot", () => {
  const curriculum = {
    ...emptyCurriculum("2026-11-09"),
    course: "Algebra I",
    subjectId: "math",
  };
  assert.deepEqual(
    studySnapshot({ ...initialState(), curriculum }).curriculum,
    curriculum,
  );
});
