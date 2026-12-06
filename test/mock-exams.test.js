import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";
import {
  chooseAnswer,
  examBank,
  finished,
  grade,
  startExam,
  validExam,
} from "../src/max/mock-exams/exam.ts";
import {
  splitWorksheet,
  teacherLimits,
  worksheetRequest,
} from "../src/max/mock-exams/worksheet.ts";
import { readStudyFile } from "../src/studyFile.ts";
import { invalidBackupSection } from "../src/backup.ts";
import { initialState } from "../src/model.ts";

const q = (prompt, answer = 1) => ({ prompt, options: ["No", "Yes"], answer });
const exam = () => startExam([q("First?"), q("Second?")], 2, 1, "History", 100);

test("the mock exam paper length labels a one-question bank correctly", async (t) => {
  const vite = await createServer({
    appType: "custom",
    server: { middlewareMode: true, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true },
  });
  t.after(() => vite.close());
  const { default: MockExamPanel } = await vite.ssrLoadModule(
    "/src/max/mock-exams/MockExam.tsx",
  );
  const paperLength = (questions) =>
    renderToStaticMarkup(createElement(MockExamPanel, {
      s: { ...initialState(), quizzes: [{ subject: "h", questions }] },
      subject: "all",
    }));

  assert.match(paperLength([q("First?")]), /Full bank · 1 question<\/option>/);
  assert.match(paperLength([q("First?"), q("Second?")]), /Full bank · 2 questions<\/option>/);
});

test("papers respect the subject and exclude duplicate or ungradable questions", () => {
  const a = q("First war?");
  const quizzes = [
    { subject: "h", questions: [a, q(" first   WAR? "), q("Invalid?", 2)] },
    { subject: "m", questions: [q("Product?")] },
  ];
  assert.deepEqual(examBank(quizzes, "h"), [a]);
  assert.equal(examBank(quizzes, "all").length, 2);
  assert.deepEqual(examBank(quizzes, "missing"), []);
  const bank = Array.from({ length: 50 }, (_, i) => q(String(i)));
  const paper = startExam(bank, 25, 45, "All", 0);
  assert.equal(new Set(paper.questions.map((q) => q.prompt)).size, 25);
  assert.deepEqual(
    bank.map((q) => q.prompt),
    Array.from({ length: 50 }, (_, i) => String(i)),
  );
  for (const [n, t] of [
    [0, 1],
    [51, 1],
    [1, 0],
    [1000, 1],
  ])
    assert.throws(() => startExam(bank, n, t, "All", 0));
});

test("the deadline and answers survive a reload; late and submitted answers are ignored", () => {
  const e = exam();
  assert.equal(e.deadline, 60100);
  const before = chooseAnswer(e, 0, 1, 60099);
  assert.equal(before.answers[0], 1);
  const restored = JSON.parse(JSON.stringify(before));
  assert.equal(validExam(restored), true);
  assert.equal(finished(restored, 60099), false);
  assert.equal(finished(restored, 60100), true);
  assert.equal(chooseAnswer(restored, 1, 1, 60100), restored);
  assert.deepEqual(grade(restored), {
    correct: 1,
    skipped: 1,
    percent: 50,
    letter: "F",
  });
  const submitted = { ...restored, submitted: true };
  assert.equal(chooseAnswer(submitted, 1, 1, 1000), submitted);
  assert.equal(chooseAnswer(e, 0, 2, 1000), e);
});

test("estimated grades use the disclosed scale, including unanswered questions", () => {
  const e = startExam(
    Array.from({ length: 10 }, (_, i) => q(String(i))),
    10,
    10,
    "All",
    1,
  );
  for (const [correct, letter] of [
    [10, "A"],
    [9, "A"],
    [8, "B"],
    [7, "C"],
    [6, "D"],
    [5, "F"],
    [0, "F"],
  ]) {
    const result = grade({
      ...e,
      answers: e.answers.map((_, i) => (i < correct ? 1 : null)),
    });
    assert.deepEqual(result, {
      correct,
      skipped: 10 - correct,
      percent: correct * 10,
      letter,
    });
  }
});

test("backups preserve valid exams and reject damaged papers", () => {
  const s = initialState();
  assert.equal(invalidBackupSection({ ...s, mockExam: exam() }), undefined);
  for (const bad of [
    null,
    { ...exam(), answers: [0] },
    { ...exam(), answers: [-1, 1] },
    { ...exam(), questions: [] },
    { ...exam(), deadline: Infinity },
  ])
    assert.equal(invalidBackupSection({ ...s, mockExam: bad }), "mockExam");
});

test("upload reads local text, bounds input and rejects unsupported files", async () => {
  assert.equal(
    await readStudyFile(new File(["Q1\nQ2"], "Past.MD"), teacherLimits),
    "Q1\nQ2",
  );
  await assert.rejects(
    readStudyFile(new File(["x".repeat(60001)], "test.txt"), teacherLimits),
    /shorter/,
  );
  await assert.rejects(
    readStudyFile(new File(["abc"], "test.doc"), teacherLimits),
    /Choose a/,
  );
  await assert.rejects(
    readStudyFile({ size: 11 * 1024 * 1024 }, teacherLimits),
    /10 MB/,
  );
});

test("teacher mode requests original style-matched practice and separates the worked key", () => {
  assert.match(worksheetRequest(6), /6 original/);
  assert.match(
    worksheetRequest(6),
    /column arithmetic .* in fenced code blocks/,
  );
  const paper = "Compare two approaches.\n1. Example?",
    key = "1. A possible answer.";
  for (const heading of ["ANSWER KEY", "## Answer Key:", "**Answer key:**"])
    assert.deepEqual(splitWorksheet(paper + "\r\n" + heading + "\r\n" + key), {
      paper,
      key,
    });
  assert.deepEqual(splitWorksheet("How does an answer key help?"), {
    paper: "How does an answer key help?",
    key: "",
  });
  const example = "Explain this literal output:\n\n```\nANSWER KEY\n```";
  assert.deepEqual(splitWorksheet(example + "\n\nANSWER KEY\nSolution"), {
    paper: example,
    key: "Solution",
  });
  assert.deepEqual(
    splitWorksheet("```markdown\n" + paper + "\nANSWER KEY\n" + key + "\n```"),
    { paper, key },
  );
  for (const literal of [
    "Calculate:\n\n```\n  27\n+ 15\nANSWER KEY\n42",
    "```text\n  27\n+ 15\nANSWER KEY\n42\n```",
    "```\n  27\n+ 15\n```",
  ]) {
    assert.deepEqual(splitWorksheet(literal), { paper: literal, key: "" });
  }
});
