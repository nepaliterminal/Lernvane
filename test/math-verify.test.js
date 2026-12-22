import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  addR,
  formatMixed,
  nearestBenchmark,
  parseRational,
  verifyTeacherPractice,
} from "../src/max/mock-exams/mathVerify.ts";
import {
  parseTeacherWorksheet,
  worksheetRequest,
} from "../src/max/mock-exams/worksheet.ts";
import { selectablePacketQuestions } from "../src/packetQuestions.ts";
import { suggestPacketTopics } from "../src/reviewPacket.ts";
import { nextTestForecast } from "../src/nextTestForecast.ts";
import AnswerMarkdown from "../src/AnswerMarkdown.ts";

test("exact rational math and nearest benchmarks catch known rounding mistakes", () => {
  assert.equal(formatMixed(nearestBenchmark(parseRational("7/10"))), "1/2");
  assert.equal(formatMixed(nearestBenchmark(parseRational("2/7"))), "1/2");
  assert.equal(
    formatMixed(addR(parseRational("5/6"), parseRational("7/10"))),
    "1 8/15",
  );
  assert.equal(
    formatMixed(
      nearestBenchmark(addR(parseRational("5/6"), parseRational("7/10"))),
    ),
    "1 1/2",
  );
});

test("verifyTeacherPractice catches wrong count, division by zero, benchmark errors, and noun mismatch", () => {
  const bad = [
    {
      id: 1,
      difficulty: "standard",
      question: "Estimate 7/10 using nearest benchmarks.",
      answer: "1",
      explanation: "7/10 rounds to 1.",
    },
    {
      id: 2,
      difficulty: "standard",
      question: "Divide 3/4 by 1/2.",
      answer: "3/2",
      explanation: "First check 3/0 then invert.",
    },
    {
      id: 3,
      difficulty: "standard",
      question: "Maya had 3/4 cup of yogurt and ate 1/4 cup.",
      answer: "1/2 cup of oats",
      explanation: "3/4 - 1/4 = 1/2 cup of oats left.",
    },
  ];
  const errors = verifyTeacherPractice(bad, 6);
  assert.ok(errors.some((e) => /Expected exactly 6/.test(e)));
  assert.ok(errors.some((e) => /Benchmark mismatch for 7\/10/.test(e)));
  assert.ok(errors.some((e) => /division by zero/i.test(e)));
  assert.ok(errors.some((e) => /noun mismatch.*yogurt.*oats/i.test(e)));
});

test("parseTeacherWorksheet enforces exact requested count (3, 6, 10) and 1-to-1 answer keys", () => {
  for (const count of [3, 6, 10]) {
    const questions = Array.from({ length: count }, (_, i) => ({
      id: i + 1,
      difficulty: "standard",
      question: `Add ${i + 1}/8 + 1/8.`,
      answer: `${formatMixed(addR(parseRational(`${i + 1}/8`), parseRational("1/8")))}`,
      explanation: `Combine numerators: ${i + 1}/8 + 1/8 = ${formatMixed(addR(parseRational(`${i + 1}/8`), parseRational("1/8")))}.`,
    }));
    const raw = JSON.stringify({ style: "Grade 6 fraction review", questions });
    const parsed = parseTeacherWorksheet(raw, count);
    assert.ok("worksheet" in parsed, JSON.stringify(parsed));
    assert.equal(parsed.worksheet.questions.length, count);
    assert.match(worksheetRequest(count), new RegExp(`EXACTLY ${count}`));
  }
  const wrongCount = parseTeacherWorksheet(
    JSON.stringify({
      style: "test",
      questions: [
        { id: 1, difficulty: "standard", question: "Q1", answer: "1/2", explanation: "Half." },
      ],
    }),
    3,
  );
  assert.ok("errors" in wrongCount);
});

test("AnswerMarkdown renders KaTeX math, strips literal <br>, and wraps tables for mobile scrolling", () => {
  const html = renderToStaticMarkup(
    createElement(AnswerMarkdown, {
      children:
        "Inline $\\frac{3}{4} \\times 2$ and bare <br>\\begin{aligned}1+1&=2\\end{aligned}\n\n| Criterion | Score |\n| --- | --- |\n| Clarity | 4/5 |",
    }),
  );
  assert.match(html, /class="katex"/);
  assert.doesNotMatch(
    html.replace(/<annotation[\s\S]*?<\/annotation>/g, ""),
    /&lt;br&gt;|\\begin\{aligned\}/,
  );
  assert.match(html, /class="answer-table-wrap"/);
});

test("packet detection isolates 18 numbered questions and extracts grouped academic skills", () => {
  const packet = `Grade 6 Fraction Review Packet
Name: ___________________  Date: ___________
Directions: Show all work and simplify answers.
Worked Example: 1/2 + 1/4 = 3/4

Part A: Benchmark Estimation
1. Estimate 7/10 using benchmarks 0, 1/2, and 1.
2. Estimate 2/7 using benchmarks.
3. Estimate 5/6 + 7/10 using benchmarks.
Page 1 of 3

Grade 6 Fraction Review Packet
Part B: Add & Subtract Unlike Fractions
4. 7/15 + 10/11
5. 13/14 - 5/12
6. A recipe uses 3/4 cup of yogurt. Maya adds
   1/2 cup more. How much total yogurt does she have?
7. Find 2/3 + 1/6.
8. Find 5/8 - 1/4.
9. Simplify 12/18 to lowest terms.
Page 2 of 3

Grade 6 Fraction Review Packet
Part C: Mixed Numbers, Multiplication & Division
10. 1 1/2 + 2 3/4
11. 3 1/4 - 1 1/2
12. 2/3 × 3/5
13. 4/5 ÷ 2/3
14. Simplify 18/24 to lowest terms.
15. A ribbon is 5/6 yard long. How many 1/6 yard pieces are left?
16. 3/4 × 8/9
17. 7/8 ÷ 1/4
18. Estimate 3/8 + 7/8 using benchmarks.
Page 3 of 3`;

  const detected = selectablePacketQuestions(packet);
  assert.equal(detected.length, 18, JSON.stringify(detected.map((d) => d.label)));
  const topics = suggestPacketTopics(packet);
  assert.ok(topics.includes("Benchmark fraction estimation"), JSON.stringify(topics));
  assert.ok(topics.includes("Adding unlike fractions"), JSON.stringify(topics));
  assert.ok(topics.includes("Subtracting unlike fractions"), JSON.stringify(topics));
  assert.ok(topics.includes("Mixed-number arithmetic"), JSON.stringify(topics));
  assert.ok(topics.includes("Fraction multiplication"), JSON.stringify(topics));
  assert.ok(topics.includes("Fraction division"), JSON.stringify(topics));
  assert.ok(topics.includes("Simplifying fractions"), JSON.stringify(topics));
  assert.ok(topics.includes("Multi-step word problems"), JSON.stringify(topics));
  assert.ok(topics.length <= 12);

  const forecast = nextTestForecast({
    mistakes: [],
    subject: "math",
    today: "2026-12-22",
    testDate: "2026-12-29",
    packet: {
      id: "p1",
      subject: "math",
      title: "Fraction Practice",
      testDate: "2026-12-29",
      text: packet,
      topics,
    },
  });
  assert.ok(forecast.topics.every((t) => Boolean(t.objective && t.task)));
});
