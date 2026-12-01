import assert from "node:assert/strict";
import test from "node:test";
import {
  aiPracticeNotes,
  gradedMistakes,
  mistakeCards,
  parseGradedTest,
  practiceQuiz,
  suggestUnit,
} from "../src/gradedTest.ts";
import { invalidBackupSection } from "../src/backup-schema.js";

const page = `Unit 4 Quiz: Fractions
Score: 6/10
1. What is 2/3 of 12? ✓
Answer: 8
2. Simplify 6/8 ✗
Answer: 3/5
Correct: 3/4
3. Which fraction is greater?
a) 1/2
b) 2/5
c) 3/10
Answer: B  X
4) Define numerator -1 pt
Answer: bottom number
→ the top number of a fraction
5. Solve for x: x + 2 = 5
Answer: 3`;

test("graded test text yields numbered questions, answers and teacher marks", () => {
  const t = parseGradedTest(page);
  assert.equal(t.title, "Unit 4 Quiz: Fractions");
  assert.deepEqual(t.score, { earned: 6, total: 10 });
  assert.deepEqual(
    t.items.map((i) => [i.number, i.wrong]),
    [
      [1, false],
      [2, true],
      [3, true],
      [4, true],
      [5, null],
    ],
  );
  assert.equal(t.items[1].prompt, "Simplify 6/8");
  assert.equal(t.items[1].correctAnswer, "3/4");
  assert.deepEqual(t.items[2].options, ["1/2", "2/5", "3/10"]);
  assert.equal(t.items[2].studentAnswer, "2/5");
  assert.equal(t.items[3].prompt, "Define numerator");
  assert.equal(t.items[3].correctAnswer, "the top number of a fraction");
});

test("variables and multiplication signs are not mistaken for wrong marks", () => {
  const t = parseGradedTest(
    "1. Solve 3 × 4 for x\nAnswer: 12\n2. Find x in 2x = 8\nAnswer: 4",
  );
  assert.deepEqual(
    t.items.map((i) => i.wrong),
    [null, null],
  );
});

test("a differing correction marks an unmarked answer wrong", () => {
  const t = parseGradedTest(
    "1. Capital of France\nAnswer: Lyon\nCorrect answer: Paris\n2. 2+2\nAnswer: 4\nCorrect: 4",
  );
  assert.deepEqual(
    t.items.map((i) => i.wrong),
    [true, false],
  );
});

test("questions are filed under the unit sharing their vocabulary", () => {
  const units = [
    {
      id: "a",
      title: "Fractions and decimals",
      detail: "Simplify and compare fractions",
    },
    { id: "b", title: "Angles and triangles", detail: "" },
  ];
  assert.equal(
    suggestUnit("Simplify 6/8 to a fraction in lowest terms", units),
    "a",
  );
  assert.equal(suggestUnit("Measure the triangle's missing angle", units), "b");
  assert.equal(suggestUnit("Unrelated words", units, "fallback"), "fallback");
});

test("filed mistakes keep unit and student answer, survive backup validation and build practice", () => {
  let n = 0;
  const id = () => "id" + n++;
  const items = parseGradedTest(page).items.filter((i) => i.wrong);
  const mistakes = gradedMistakes(
    items.map((i) => ({
      ...i,
      correctAnswer: i.correctAnswer || "1/2",
      unit: "Fractions",
    })),
    "math",
    "Unit 4 Quiz",
    id,
  );
  assert.equal(mistakes.length, 3);
  assert.equal(mistakes[0].unit, "Fractions");
  assert.equal(mistakes[0].studentAnswer, "3/5");
  assert.equal(mistakes[0].source, "Unit 4 Quiz");
  assert.ok(!mistakes[0].options);
  assert.deepEqual(mistakes[1].options, ["1/2", "2/5", "3/10"]);
  assert.equal(
    invalidBackupSection({
      name: "x",
      theme: "light",
      goal: 60,
      subjects: [],
      notes: [],
      cards: [],
      quizzes: [],
      attempts: [],
      assignments: [],
      grades: [],
      mistakes,
      sessions: [],
      plans: [],
      guides: [],
    }),
    undefined,
  );

  const quiz = practiceQuiz(mistakes, [], "Unit 4 Quiz", id);
  assert.equal(quiz.title, "Fix-it: Unit 4 Quiz");
  assert.equal(quiz.questions.length, 3);
  for (const q of quiz.questions) {
    const m = mistakes.find((x) => x.question === q.prompt);
    assert.equal(q.options[q.answer], m.answer);
    assert.ok(q.options.length >= 3);
  }
  const library = [
    {
      title: "Simplify fractions",
      lesson: "Divide numerator and denominator",
      questions: [
        {
          id: "l1",
          prompt: "Simplify 4/8",
          options: ["1/2", "2/3"],
          answer: 0,
          explanation: "",
          topic: "Simplify",
        },
      ],
    },
    {
      title: "Plate tectonics",
      lesson: "Earth crust",
      questions: [
        {
          id: "l2",
          prompt: "Crust?",
          options: ["a", "b"],
          answer: 0,
          explanation: "",
          topic: "Earth",
        },
      ],
    },
  ];
  const prompts = practiceQuiz(
    mistakes,
    library,
    "Unit 4 Quiz",
    id,
  ).questions.map((q) => q.prompt);
  assert.ok(prompts.includes("Simplify 4/8"));
  assert.ok(!prompts.includes("Crust?"));

  const cards = mistakeCards(mistakes, "2026-12-01", id);
  assert.deepEqual(
    [cards[0].front, cards[0].back, cards[0].due],
    ["Simplify 6/8", "3/4", "2026-12-01"],
  );
  assert.match(aiPracticeNotes(mistakes), /Student's wrong answer: 3\/5/);
});

test("a lone open-ended mistake has no retake quiz without distractors", () => {
  const mistakes = [
    {
      id: "x",
      subject: "s",
      question: "Q",
      answer: "A",
      explanation: "",
      resolved: false,
    },
  ];
  assert.equal(
    practiceQuiz(mistakes, [], "T", () => "y"),
    null,
  );
});

test("fractions in parentheses and words like incorrect stay in questions and choices", () => {
  const t = parseGradedTest(
    "1. Which statement is incorrect about (3/4)?\na) It equals (6/8)\nb) It is incorrect\nAnswer: b ✗ (0/2)\nCorrect: a\n2. Which is correct?\nAnswer: 5\nWrong",
  );
  assert.equal(t.items[0].prompt, "Which statement is incorrect about (3/4)?");
  assert.deepEqual(t.items[0].options, ["It equals (6/8)", "It is incorrect"]);
  assert.equal(t.items[0].studentAnswer, "It is incorrect");
  assert.equal(t.items[0].wrong, true);
  assert.equal(t.items[1].prompt, "Which is correct?");
  assert.equal(t.items[1].wrong, true);
});

test("letter answers follow the printed labels when OCR drops a choice", () => {
  const t = parseGradedTest(
    "1. Pick one\na) red\nc) green\nd) blue\nAnswer: d ✗\nCorrect: c",
  );
  assert.equal(t.items[0].studentAnswer, "blue");
  assert.equal(t.items[0].correctAnswer, "green");
  assert.deepEqual(t.items[0].labels, ["a", "c", "d"]);
});

test("equivalent answers are never offered as wrong choices", () => {
  const mistakes = [
    {
      id: "a",
      subject: "m",
      question: "Half of 1?",
      answer: "1/2",
      explanation: "",
      resolved: false,
    },
    {
      id: "b",
      subject: "m",
      question: "0.25 + 0.25?",
      answer: "0.5",
      explanation: "",
      resolved: false,
    },
    {
      id: "c",
      subject: "m",
      question: "3 - 1?",
      answer: "2",
      explanation: "",
      resolved: false,
    },
    {
      id: "d",
      subject: "m",
      question: "1 + 2?",
      answer: "3",
      explanation: "",
      resolved: false,
    },
  ];
  let n = 0;
  const quiz = practiceQuiz(mistakes, [], "T", () => "q" + n++);
  for (const q of quiz.questions) {
    const values = q.options.map((o) => (o.includes("/") ? 0.5 : Number(o)));
    assert.equal(new Set(values).size, values.length, q.options.join(","));
  }
});

test("a fraction is not accepted when the correction asks for a decimal", () => {
  const t = parseGradedTest(
    "1. Write one half as a decimal\nAnswer: 1/2\nCorrect: 0.5",
  );
  assert.equal(t.items[0].wrong, true);
});

test("a teacher score after a marked choice is not kept in the choice", () => {
  const t = parseGradedTest(
    "1. Pick\na) 1/2\nb) 2/5 ✗ (0/2)\nc) It equals (6/8)\nAnswer: b\nCorrect: a",
  );
  assert.deepEqual(t.items[0].options, ["1/2", "2/5", "It equals (6/8)"]);
});

test("a mark after a choice ending in a fraction keeps the fraction", () => {
  const t = parseGradedTest(
    "1. Pick\na) It equals (6/8) ✓\nb) 2/5\nAnswer: b\nCorrect: a",
  );
  assert.deepEqual(t.items[0].options, ["It equals (6/8)", "2/5"]);
  assert.equal(t.items[0].correctAnswer, "It equals (6/8)");
});

test("decimals that differ only in trailing zeros are the same answer", () => {
  const t = parseGradedTest("1. Half as a decimal\nAnswer: 0.50\nCorrect: 0.5");
  assert.equal(t.items[0].wrong, false);
});

test("a point deduction after a choice's mark is not kept as choice text", () => {
  const t = parseGradedTest(
    "1. Pick\na) 3/5\nb) 2/5 ✗ -1 pt\nAnswer: b\nCorrect: a",
  );
  assert.deepEqual(t.items[0].options, ["3/5", "2/5"]);
});

test("a marked choice ending in the letter X keeps it", () => {
  const t = parseGradedTest(
    "1. Which carries the trait\na) Chromosome X ✗ -1 pt\nb) Chromosome Y\nAnswer: a\nCorrect: b",
  );
  assert.equal(t.items[0].options[0], "Chromosome X");
  assert.equal(t.items[0].studentAnswer, "Chromosome X");
});

test("marks on both sides of a choice are all removed", () => {
  const t = parseGradedTest(
    "1. Pick\na) ✓ 3/5 ✓\nb) 2/5\nAnswer: b\nCorrect: a",
  );
  assert.equal(t.items[0].options[0], "3/5");
});
