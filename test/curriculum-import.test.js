import test from "node:test";
import assert from "node:assert/strict";
import {
  applyCurriculumScreenshot,
  parseCurriculumScreenshot,
} from "../src/curriculum-import.ts";
import { emptyCurriculum } from "../src/curriculum.ts";
import { validCurriculum } from "../src/curriculum-schema.js";
import { createWorker, OEM } from "tesseract.js";
import { fileURLToPath } from "node:url";

const screenshot = `School: Meadow High School
District: Meadow County
State: Virginia
Grade: 9
Course: Algebra I
Quarter 2
Weeks 1–2: Real numbers
Objectives: Explain rational and irrational numbers.
Weeks 3–4 | Linear equations | Graph slope and intercepts.
Q3 Week 1: Systems of equations`;
let serial = 0;
const id = () => `import-${++serial}`;
const empty = () => emptyCurriculum("2026-08-24");

test("real screenshot OCR retains labeled details and weekly objectives for autofill", async (t) => {
  const worker = await createWorker("eng", OEM.LSTM_ONLY, {
    langPath: fileURLToPath(
      new URL(
        "../node_modules/@tesseract.js-data/eng/4.0.0_best_int",
        import.meta.url,
      ),
    ),
    cacheMethod: "none",
  });
  t.after(() => worker.terminate());
  const { data } = await worker.recognize(
    fileURLToPath(
      new URL("./fixtures/curriculum-screenshot.png", import.meta.url),
    ),
  );
  const result = applyCurriculumScreenshot(
    empty(),
    data.text,
    "curriculum.png",
    id,
  );
  assert.equal(result.draft.school, "Meadow High School");
  assert.equal(result.draft.grade, "9");
  // OCR may omit or misread the Roman numeral; the UI requires text review.
  assert.match(result.draft.course, /^Algebra(?: [Il1|])?$/);
  assert.equal(result.added, 2);
  assert.equal(result.draft.units[0].quarter, 2);
  assert.equal(result.draft.units[0].endWeek, 2);
  assert.match(result.draft.units[0].detail, /rational and irrational/);
  assert.match(result.draft.units[1].title, /Linear equations/);
  assert.equal(validCurriculum(result.draft), true);
});

test("screenshot text fills labeled fields, quarters, ranges and objectives into a valid editable profile", () => {
  const result = applyCurriculumScreenshot(
    empty(),
    screenshot,
    "syllabus.png",
    id,
  );
  assert.equal(result.filled, 5);
  assert.equal(result.added, 3);
  assert.equal(result.draft.course, "Algebra I");
  assert.equal(result.draft.school, "Meadow High School");
  assert.equal(result.draft.county, "Meadow County");
  assert.equal(result.draft.sourceName, "syllabus.png");
  assert.equal(result.draft.material, screenshot);
  assert.deepEqual(
    result.draft.units.map(({ id, ...u }) => u),
    [
      {
        quarter: 2,
        startWeek: 1,
        endWeek: 2,
        title: "Real numbers",
        detail: "Explain rational and irrational numbers.",
      },
      {
        quarter: 2,
        startWeek: 3,
        endWeek: 4,
        title: "Linear equations",
        detail: "Graph slope and intercepts.",
      },
      {
        quarter: 3,
        startWeek: 1,
        endWeek: 1,
        title: "Systems of equations",
        detail: "",
      },
    ],
  );
  assert.equal(validCurriculum(result.draft), true);
  assert.deepEqual(result.warnings, []);
});

test("autofill preserves manual fields, current pacing, previous source and topics; repeat imports do not duplicate", () => {
  const draft = {
    ...empty(),
    school: "My school",
    course: "My course",
    sourceName: "Teacher notes",
    material: "Keep these notes",
    quarter: 4,
    week: 6,
    automatic: true,
  };
  const before = structuredClone(draft);
  const first = applyCurriculumScreenshot(draft, screenshot, "new.png", id);
  assert.deepEqual(draft, before);
  assert.equal(first.draft.school, draft.school);
  assert.equal(first.draft.course, draft.course);
  assert.equal(first.draft.quarter, 4);
  assert.equal(first.draft.week, 6);
  assert.equal(first.draft.automatic, true);
  assert.equal(first.draft.sourceName, draft.sourceName);
  assert.match(first.draft.material, /^Keep these notes\n\nSchool:/);
  const second = applyCurriculumScreenshot(
    first.draft,
    screenshot,
    "again.png",
    id,
  );
  assert.equal(second.added, 0);
  assert.equal(second.filled, 0);
  assert.deepEqual(second.draft, first.draft);
});

test("recognizes week tables and OCR-separated titles without inventing a quarter", () => {
  const parsed = parseCurriculumScreenshot(
    "Week | Topic | Objectives\n1-2 | Fractions | Add fractions\n3-4 Decimals\nWeek 5\nRatios\nCompare ratios.",
    3,
    9,
  );
  assert.deepEqual(
    parsed.units.map((u) => u.title),
    ["Fractions", "Decimals", "Ratios"],
  );
  assert.equal(parsed.units[0].detail, "Add fractions");
  assert.equal(parsed.units[2].detail, "Compare ratios.");
  assert.ok(parsed.units.every((u) => u.quarter === 3));
  assert.match(parsed.warnings.join(" "), /current quarter \(3\)/);
  const quarters = parseCurriculumScreenshot(
    "Quarter | Weeks | Topic\n1 | 1-2 | Fractions\n2 | 3-4 | Algebra",
    4,
    9,
  );
  assert.deepEqual(
    quarters.units.map((u) => u.quarter),
    [1, 2],
  );
});

test("unknown layouts and unsupported ranges stay in source text rather than becoming made-up pacing", () => {
  const text =
    "Unit 1: Biology\nQuarter 5\nWeek 2: Invalid quarter\nQ1\nWeeks 8-12: Across a quarter\nWeeks 5-3: Backwards\nWeek 0: Invalid week";
  const result = applyCurriculumScreenshot(empty(), text, "outline.jpg", id);
  assert.deepEqual(result.draft.units, []);
  assert.equal(result.draft.material, text);
  assert.match(result.warnings.join(" "), /No supported weekly topics/);
  assert.equal(validCurriculum(result.draft), true);
});

test("unlabeled quarters follow active calendar pacing, not the hidden manual quarter", () => {
  const draft = { ...empty(), automatic: true, quarter: 1 };
  const result = applyCurriculumScreenshot(
    draft,
    "Week 6: Linear equations",
    "a.png",
    id,
    "2026-11-30",
  );
  assert.equal(result.draft.units[0].quarter, 2);
  assert.match(result.warnings.join(" "), /current quarter \(2\)/);
  assert.equal(result.draft.quarter, 1);
  const outside = applyCurriculumScreenshot(
    draft,
    "Week 6: Linear equations",
    "a.png",
    id,
    "2027-08-01",
  );
  assert.equal(outside.added, 0);
  assert.match(outside.draft.material, /Linear equations/);
});

test("quarter tables keep their quarter column separate from week numbers", () => {
  for (const row of [
    "2 3-4 Linear equations",
    "2\t3-4\tLinear equations",
    "2 | 3-4 | Linear equations",
  ]) {
    const parsed = parseCurriculumScreenshot(
      `Quarter | Weeks | Topic\n${row}`,
      1,
      9,
    );
    assert.deepEqual(parsed.units, [
      {
        quarter: 2,
        startWeek: 3,
        endWeek: 4,
        title: "Linear equations",
        detail: "",
      },
    ]);
  }
  for (const row of [
    "5 | 3-4 | Bad quarter",
    "0 3-4 Bad quarter",
    "2 | ? | Missing week",
  ]) {
    const parsed = parseCurriculumScreenshot(
      `Quarter | Weeks | Topic\n${row}`,
      1,
      9,
    );
    assert.equal(parsed.units.length, 0);
    assert.ok(parsed.warnings.length);
  }
});

test("week references in objectives remain objectives, not new scheduled topics", () => {
  const parsed = parseCurriculumScreenshot(
    "Q1\nWeek 1: Cells\nObjectives: Review concepts from Week 2 before the quiz.\nPractice material from Weeks 3-4.",
    1,
    9,
  );
  assert.equal(parsed.units.length, 1);
  assert.equal(parsed.units[0].title, "Cells");
  assert.equal(
    parsed.units[0].detail,
    "Review concepts from Week 2 before the quiz.\nPractice material from Weeks 3-4.",
  );
});

test("matching topics combine distinct objectives without dropping or duplicating existing work", () => {
  const text =
    "Q1\nWeek 1 | Cells | Name organelles\nWeek 1 | Cells | Explain cell function";
  const first = applyCurriculumScreenshot(empty(), text, "a.png", id);
  assert.equal(first.added, 1);
  assert.equal(
    first.draft.units[0].detail,
    "Name organelles\nExplain cell function",
  );
  const before = structuredClone(first.draft);
  const next = applyCurriculumScreenshot(
    first.draft,
    "Q1\nWeek 1 | Cells | Compare cell types",
    "b.png",
    id,
  );
  assert.equal(next.added, 0);
  assert.equal(next.updated, 1);
  assert.deepEqual(first.draft, before);
  assert.equal(next.draft.units[0].id, before.units[0].id);
  assert.equal(
    next.draft.units[0].detail,
    "Name organelles\nExplain cell function\nCompare cell types",
  );
  const repeat = applyCurriculumScreenshot(next.draft, text, "a.png", id);
  assert.equal(repeat.updated, 0);
  assert.equal(repeat.draft.units[0].detail, next.draft.units[0].detail);
  const full = {
    ...next.draft,
    units: [{ ...next.draft.units[0], detail: "x".repeat(2000) }],
  };
  const overflow = applyCurriculumScreenshot(full, text, "a.png", id);
  assert.equal(overflow.draft.units[0].detail, full.units[0].detail);
  assert.match(overflow.warnings.join(" "), /additional objectives remain/);
});

test("merging objectives preserves existing repeated lines and formatting exactly", () => {
  const detail = "Repeat this\n\nRepeat this\n  Keep indentation";
  const draft = {
    ...empty(),
    units: [
      {
        id: "existing",
        title: "Cells",
        detail,
        quarter: 1,
        startWeek: 1,
        endWeek: 1,
      },
    ],
  };
  const result = applyCurriculumScreenshot(
    draft,
    "Q1\nWeek 1 | Cells | New objective",
    "a.png",
    id,
  );
  assert.equal(result.draft.units[0].detail, detail + "\nNew objective");
  assert.equal(draft.units[0].detail, detail);
});

test("bulleted week outlines map ranges while objectives keep their week references", () => {
  const parsed = parseCurriculumScreenshot(
    "- Quarter 2\n- Weeks 3–4: Fractions\n- Compare fractions from Week 1\n* Week 5: Ratios\n• Weeks 6-7: Decimals",
    1,
    9,
  );
  assert.deepEqual(
    parsed.units.map((u) => [u.quarter, u.startWeek, u.endWeek, u.title]),
    [
      [2, 3, 4, "Fractions"],
      [2, 5, 5, "Ratios"],
      [2, 6, 7, "Decimals"],
    ],
  );
  assert.equal(parsed.units[0].detail, "- Compare fractions from Week 1");
});

test("numbered objective lists in quarter tables stay attached to their topic", () => {
  const parsed = parseCurriculumScreenshot(
    "Quarter | Weeks | Topic\n1 | 1-2 | Fractions\n1. Compare fractions\nExplain the comparison.\n2) Add fractions\nUse a number line.\n2 | ? | Missing range",
    1,
    9,
  );
  assert.equal(parsed.units.length, 1);
  assert.equal(
    parsed.units[0].detail,
    "1. Compare fractions\nExplain the comparison.\n2) Add fractions\nUse a number line.",
  );
  assert.match(parsed.warnings.join(" "), /quarter-table row/);
});

test("capacity and empty text failures are atomic, not silent truncations", () => {
  const fullText = { ...empty(), material: "a".repeat(40000) };
  assert.throws(
    () => applyCurriculumScreenshot(fullText, screenshot, "a.png", id),
    /40,000/,
  );
  assert.equal(fullText.material.length, 40000);
  assert.throws(
    () => applyCurriculumScreenshot(empty(), "  ", "a.png", id),
    /Add some/,
  );
  const fullTopics = {
    ...empty(),
    units: Array.from({ length: 60 }, (_, i) => ({
      id: `old-${i}`,
      title: `Old ${i}`,
      detail: "",
      quarter: 1,
      startWeek: 1,
      endWeek: 1,
    })),
  };
  assert.throws(
    () => applyCurriculumScreenshot(fullTopics, screenshot, "a.png", id),
    /60 topics/,
  );
  assert.equal(fullTopics.units.length, 60);
  const repeated = parseCurriculumScreenshot(
    "Q1\nWeek 1: Cells\nWeek 1: Cells",
    1,
    9,
  );
  assert.equal(repeated.units.length, 2);
  assert.equal(
    applyCurriculumScreenshot(
      empty(),
      "Q1\nWeek 1: Cells\nWeek 1: Cells",
      "a.png",
      id,
    ).added,
    1,
  );
});
