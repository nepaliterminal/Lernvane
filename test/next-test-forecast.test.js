import test from "node:test";
import assert from "node:assert/strict";
import { changeTeacherOrder, emptyCurriculum } from "../src/curriculum.ts";
import { forecastSubject, nextTestForecast } from "../src/nextTestForecast.ts";

const today = "2026-11-09";
const profile = {
  ...emptyCurriculum("2026-08-24"),
  school: "Example High School",
  grade: "9",
  course: "Algebra I",
  quarter: 2,
  week: 3,
  units: [
    {
      id: "slope",
      title: "Slope and rate of change",
      detail: "Compare rise and run",
      quarter: 2,
      startWeek: 1,
      endWeek: 2,
    },
    {
      id: "quadratics",
      title: "Quadratic equations",
      detail: "Find roots and graph parabolas",
      quarter: 2,
      startWeek: 3,
      endWeek: 4,
    },
    {
      id: "systems",
      title: "Systems of equations",
      detail: "Use substitution and elimination",
      quarter: 2,
      startWeek: 5,
      endWeek: 6,
    },
    {
      id: "polynomials",
      title: "Polynomials",
      detail: "Factor expressions",
      quarter: 2,
      startWeek: 7,
      endWeek: 8,
    },
  ],
};
const reorder = {
  studying: { id: "systems", title: "" },
  deferred: { id: "quadratics", title: "" },
  studyingWeeks: 2,
  deferredWeeks: 2,
  returnQuarter: 2,
  returnWeek: 5,
};
const miss = (question, extras = {}) => ({
  subject: "math",
  question,
  answer: "",
  explanation: "",
  resolved: false,
  ...extras,
});
const forecast = (overrides) =>
  nextTestForecast({
    profile: changeTeacherOrder(profile, reorder, today),
    mistakes: [],
    subject: "math",
    today,
    testDate: "2026-11-16",
    ...overrides,
  });

test("both pacing modes honor the saved teacher reorder, including the new return week", () => {
  for (const automatic of [false, true]) {
    const paced = changeTeacherOrder({ ...profile, automatic }, reorder, today);
    const near = forecast({
      profile: { ...paced, currentTopic: "Quadratic equations" },
    });
    assert.deepEqual(
      near.topics.map(({ id }) => id),
      ["slope", "systems"],
    );
    assert.match(
      near.topics[1].pacing,
      /Teacher moved earlier · Quarter 2, weeks 3–4/,
    );
    const later = forecast({ profile: paced, testDate: "2026-11-23" });
    assert.deepEqual(
      later.topics.map(({ id }) => id),
      ["systems", "quadratics"],
    );
    assert.match(
      later.topics[1].pacing,
      /rescheduled unit · Quarter 2, weeks 5–6/,
    );
  }
});

test("an unrelated subject needs a matching packet or an explicitly chosen curriculum", () => {
  const subjects = [{ id: "math", name: "Algebra" }];
  const courseSubject = forecastSubject(profile.course, subjects);
  const selection = { courseSubject, subject: "math" };
  const mismatch = forecast(selection);
  assert.equal(mismatch.subjectMismatch, true);
  assert.match(mismatch.message, /not linked to your saved course, Algebra I/);
  assert.deepEqual(mismatch.topics, []);

  const packet = {
    id: "packet",
    subject: "math",
    testDate: "2026-11-16",
    topics: ["Teacher review topics"],
  };
  assert.equal(forecast({ ...selection, packet }).topics[0].title, "Teacher review topics");
  assert.ok(forecast({ courseSubject, subject: courseSubject }).topics.length);

  const linked = { ...profile, subjectId: "math" };
  const linkedSubject = forecastSubject(linked.course, subjects, linked.subjectId);
  assert.equal(linkedSubject, "math");
  assert.ok(forecast({ profile: linked, ...selection, courseSubject: linkedSubject }).topics.length);
  assert.equal(forecastSubject(linked.course, [], linked.subjectId), null);
});

test("the plan revisits weak in-scope topics instead of predicting out-of-scope or resolved mistakes", () => {
  const mistakes = [
    miss("How does slope and rate of change appear in a graph?"),
    miss("Find the roots of quadratic equations"),
    miss("Solve by substitution or elimination"),
    miss("When do systems of equations have no solution?"),
    miss("Question 7", { unit: "Systems of equations" }),
    miss("Use systems of equations", { resolved: true }),
    miss("Use systems of equations", { subject: "science" }),
  ];
  const before = structuredClone(mistakes);
  const { topics, days } = forecast({ mistakes });
  assert.deepEqual(mistakes, before);
  assert.deepEqual(
    topics.map(({ id, mistakeCount }) => [id, mistakeCount]),
    [
      ["systems", 3],
      ["slope", 1],
    ],
  );
  assert.equal(days[0].topic.id, "systems");
  assert.deepEqual(
    days.map(({ date }) => date),
    [
      "2026-11-09",
      "2026-11-10",
      "2026-11-11",
      "2026-11-12",
      "2026-11-13",
      "2026-11-14",
      "2026-11-15",
    ],
  );
  const systems = days.filter(({ topic }) => topic.id === "systems");
  const slope = days.filter(({ topic }) => topic.id === "slope");
  assert.ok(systems.length > slope.length);
  assert.ok(systems[0].minutes > slope[0].minutes);
});

test("an unresolved mistake without an explanation still counts toward its topic", () => {
  const { topics } = forecast({
    mistakes: [
      {
        id: "imported",
        subject: "math",
        question: "When do systems of equations have no solution?",
        answer: "When the lines are parallel.",
        resolved: false,
      },
    ],
  });
  assert.equal(topics[0].id, "systems");
  assert.equal(topics[0].mistakeCount, 1);
});

test("newer bank entries break equal-count ties, and ambiguous matches are not counted twice", () => {
  const ambiguous = forecast({
    profile: {
      ...profile,
      units: [
        { ...profile.units[0], title: "Slope" },
        { ...profile.units[1], title: "Intercept" },
      ],
    },
    mistakes: [miss("Slope and intercept")],
  });
  assert.deepEqual(
    ambiguous.topics.map(({ mistakeCount }) => mistakeCount),
    [0, 0],
  );
  const equallyWeak = forecast({
    mistakes: [miss("Slope and rate of change"), miss("Systems of equations")],
  });
  assert.deepEqual(
    equallyWeak.topics.map(({ id, mistakeCount }) => [id, mistakeCount]),
    [
      ["systems", 1],
      ["slope", 1],
    ],
  );
});

test("same-day plans are usable, while long lead times start two weeks before the test", () => {
  assert.deepEqual(
    forecast({ testDate: today }).days.map(({ date }) => date),
    [today],
  );
  const later = forecast({ testDate: "2026-12-07" });
  assert.equal(later.startLater, true);
  assert.equal(later.days.length, 14);
  assert.equal(later.days[0].date, "2026-11-23");
  assert.equal(later.days.at(-1).date, "2026-12-06");
});

test("a saved current topic takes precedence when its mapped week is outside the forecast window", () => {
  const options = {
    profile: { ...profile, currentTopic: "Systems of equations" },
    mistakes: [miss("Use substitution or elimination")],
  };
  const near = forecast(options);
  assert.equal(near.topics[0].id, "systems");
  assert.equal(near.topics[0].pacing, "Your saved current topic");
  assert.equal(near.topics[0].mistakeCount, 1);
  assert.equal(near.days[0].topic.id, "systems");

  const later = forecast({ ...options, testDate: "2026-11-23" });
  const systems = later.topics.filter(({ id }) => id === "systems");
  assert.equal(systems.length, 1);
  assert.match(systems[0].pacing, /^On pacing/);
});

test("symbol-bearing topic names stay distinct in the forecast and Mistake bank", () => {
  const { topics } = forecast({
    profile: {
      ...profile,
      currentTopic: "C++",
      units: [{ ...profile.units[2], id: "csharp", title: "C#" }],
    },
    mistakes: [
      miss("How does C ++ handle inheritance?"),
      miss("What is a C# interface?"),
    ],
  });
  assert.deepEqual(
    topics.map(({ title, mistakeCount }) => [title, mistakeCount]),
    [["C++", 1]],
  );
  assert.equal(topics[0].pacing, "Your saved current topic");
});

test("operator spacing does not duplicate mapped topics or prevent mistake matching", () => {
  const { topics } = forecast({
    profile: {
      ...profile,
      currentTopic: "y = mx + b",
      units: [
        { ...profile.units[1], id: "formula", title: "y=mx+b", detail: "" },
      ],
    },
    mistakes: [miss("Graph y = mx + b.")],
  });
  assert.deepEqual(
    topics.map(({ id, mistakeCount }) => [id, mistakeCount]),
    [["formula", 1]],
  );
  assert.match(topics[0].pacing, /^On pacing/);
});

test("invalid dates, unmapped pacing and a saved current topic have explicit outcomes", () => {
  for (const testDate of ["2026-11-08", "2026-11-31", ""]) {
    assert.match(forecast({ testDate }).message, /today or later/);
  }
  assert.match(forecast({ testDate: "2027-10-01" }).message, /outside/);
  assert.match(
    forecast({ profile: { ...profile, units: [] } }).message,
    /No topics are mapped/,
  );
  const current = forecast({
    profile: { ...profile, units: [], currentTopic: "Slope" },
    mistakes: [miss("Slope")],
  });
  assert.equal(current.topics[0].pacing, "Your saved current topic");
  assert.equal(current.topics[0].mistakeCount, 1);
  assert.equal(
    forecastSubject("Algebra I", [{ id: "math", name: "algebra i" }]),
    "math",
  );
  assert.equal(
    forecastSubject("Algebra I", [{ id: "math", name: "Mathematics" }]),
    null,
  );
});
