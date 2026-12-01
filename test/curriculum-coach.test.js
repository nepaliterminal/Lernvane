import test from "node:test";
import assert from "node:assert/strict";
import {
  curriculumPeriod,
  curriculumTopic,
  curriculumContext,
  currentCurriculumUnits,
  emptyCurriculum,
} from "../src/curriculum.ts";
import { validCurriculum } from "../src/curriculum-schema.js";
import { studySnapshot } from "../src/max/cloud-history/snapshot.js";
import { invalidBackupSection } from "../src/backup-schema.js";
import { initialState } from "../src/model.ts";
import { aiBucket } from "../docs/ai-policy.js";
import { tutoringPrompt } from "../server/ai-prompts.js";

const unit = {
  id: "linear",
  title: "Linear equations",
  detail: "Graph y = mx + b",
  quarter: 2,
  startWeek: 2,
  endWeek: 4,
};
const profile = () => ({
  ...emptyCurriculum("2026-08-24"),
  school: "School",
  grade: "9",
  course: "Algebra I",
  quarter: 2,
  week: 3,
  units: [unit],
});
test("manual pacing matches inclusive week ranges and topic overrides win", () => {
  const p = profile();
  assert.deepEqual(currentCurriculumUnits(p, "2026-11-01"), [unit]);
  assert.equal(curriculumTopic(p, "2026-11-01"), "Linear equations");
  p.week = 4;
  assert.equal(currentCurriculumUnits(p, "2026-11-01").length, 1);
  p.week = 5;
  assert.equal(currentCurriculumUnits(p, "2026-11-01").length, 0);
  p.currentTopic = "We’re behind: slope";
  assert.equal(curriculumTopic(p, "2026-11-01"), "We’re behind: slope");
});
test("calendar pacing handles quarter boundaries and never invents an in-year week", () => {
  const p = { ...profile(), automatic: true };
  assert.equal(curriculumPeriod(p, "2026-08-23").outsideYear, true);
  assert.equal(curriculumPeriod(p, "2026-08-24").week, 1);
  assert.equal(curriculumPeriod(p, "2026-10-25").week, 9);
  assert.equal(curriculumPeriod(p, "2026-10-26").quarter, 2);
  assert.equal(curriculumPeriod(p, "2026-10-26").week, 1);
  assert.equal(curriculumPeriod(p, "2027-05-03").outsideYear, true);
  assert.match(curriculumPeriod(p, "2026-11-02").label, /breaks not included/);
});
test("curriculum survives backups while malformed sources and pacing are rejected", () => {
  const p = profile();
  const s = {
    ...initialState(),
    curriculum: {
      ...p,
      secretExtra: "discard",
      units: [{ ...unit, extra: "discard" }],
    },
  };
  assert.equal(validCurriculum(p), true);
  assert.deepEqual(studySnapshot(s).curriculum, p);
  for (const bad of [
    { quarter: 0 },
    { week: 10 },
    { weeksPerQuarter: 0 },
    { yearStart: "2026-02-30" },
    { sourceUrl: "javascript:alert(1)" },
    { units: [{ ...unit, endWeek: 10 }] },
    { units: [unit, unit] },
    { material: "a".repeat(40001) },
  ]) {
    assert.equal(
      invalidBackupSection({ ...s, curriculum: { ...p, ...bad } }),
      "curriculum",
    );
  }
  assert.equal(invalidBackupSection(initialState()), undefined);
});
test("coach shares tutor quota and explicitly distinguishes evidence from guesses", () => {
  assert.equal(aiBucket("curriculum-coach"), "tutor");
  const p = {
    ...profile(),
    sourceName: "Teacher syllabus",
    sourceUrl: "https://example.edu/syllabus",
    material: "Q2: Linear equations",
  };
  const context = JSON.parse(curriculumContext(p, "2026-11-01"));
  assert.equal(context.school, "School");
  assert.equal(context.currentUnits[0].title, unit.title);
  assert.match(context.source.status, /NOT been fetched/);
  assert.match(
    tutoringPrompt(
      "curriculum-coach",
      JSON.stringify(context),
      "Help me study",
    ),
    /Do not invent standards codes/,
  );
  assert.match(
    tutoringPrompt("curriculum-coach", "", "Help"),
    /ask a focused clarifying question/,
  );
});
