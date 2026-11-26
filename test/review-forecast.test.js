import test from "node:test";
import assert from "node:assert/strict";
import { reviewForecast } from "../src/forecastDays.ts";

const count = (forecast) => forecast.days.map((d) => d.count);
test("forecast counts each current due date once, scoped to the subject", () => {
  const cards = [
    ["a", "2025-12-10"],
    ["a", "2025-12-31"],
    ["a", "2026-01-01"],
    ["a", "2026-01-06"],
    ["a", "2026-01-06"],
    ["a", "2026-01-07"],
    ["b", "2025-12-30"],
    ["b", "2026-01-03"],
    ["a", "10000-01-01"],
    ["a", "2025-11-31"],
    ["a", ""],
  ].map(([subject, due]) => Object.freeze({ subject, due }));
  Object.freeze(cards);
  const a = reviewForecast(cards, "a", "2025-12-31");
  assert.equal(a.overdue, 1);
  assert.deepEqual(count(a), [2, 1, 0, 0, 0, 0, 2]);
  const all = reviewForecast(cards, "all", "2025-12-31");
  assert.equal(all.overdue, 2);
  assert.deepEqual(count(all), [3, 1, 0, 1, 0, 0, 2]);
  assert.deepEqual(
    count(reviewForecast(cards, "empty", "2025-12-31")),
    Array(7).fill(0),
  );
});

test("the same seven civil days span leap day and daylight-saving boundaries", () => {
  for (const [start, end] of [
    ["2024-02-26", "2024-03-03"],
    ["2026-03-06", "2026-03-12"],
    ["2026-10-30", "2026-11-05"],
  ]) {
    const forecast = reviewForecast([{ subject: "a", due: end }], "all", start);
    assert.equal(forecast.days[6].date.toISOString().slice(0, 10), end);
    assert.deepEqual(count(forecast), [0, 0, 0, 0, 0, 0, 1]);
  }
});
