import test from "node:test";
import assert from "node:assert/strict";
import { moveAssignment, shiftPlannerMonth } from "../src/planner.js";

test("month navigation keeps the selected day within the displayed month", () => {
  assert.equal(shiftPlannerMonth("2026-12-12", 1), "2027-01-12");
  assert.equal(shiftPlannerMonth("2027-01-12", -1), "2026-12-12");
  assert.equal(shiftPlannerMonth("2027-01-31", 1), "2027-02-28");
  assert.equal(shiftPlannerMonth("2028-03-31", -1), "2028-02-29");
  assert.equal(shiftPlannerMonth("2026-03-08", 1), "2026-04-08");
});

const assignment = {
  id: "essay",
  due: "2026-12-31",
  title: "Essay",
  subject: "English",
  done: false,
};
const due = "2027-01-04";

test("rescheduling changes only the due date and preserves later edits", () => {
  const current = { ...assignment, done: true, title: "Final essay" };
  const other = { ...assignment, id: "draft" };
  const assignments = [other, current];
  const moved = moveAssignment(assignments, assignment, due);
  assert.deepEqual(moved, [other, { ...current, due }]);
  assert.equal(moved[0], other);
  assert.equal(current.due, assignment.due);
  assert.equal(moveAssignment(moved, assignment, due), moved);
});

test("a deleted or differently rescheduled assignment cannot be replaced", () => {
  assert.match(moveAssignment([], assignment, due), /deleted/);
  const changed = [{ ...assignment, due: "2027-01-02" }];
  assert.match(moveAssignment(changed, assignment, due), /changed/);
  assert.equal(changed[0].due, "2027-01-02");
});
