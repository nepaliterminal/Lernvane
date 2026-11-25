import { localDay } from "./learning.js";

export function shiftPlannerMonth(day, offset) {
  const selected = new Date(day + "T12:00:00");
  const last = new Date(selected);
  last.setMonth(last.getMonth() + offset + 1, 0);
  last.setDate(Math.min(selected.getDate(), last.getDate()));
  return localDay(last);
}

export function moveAssignment(assignments, original, due) {
  const current = assignments.find((a) => a.id === original.id);
  if (!current)
    return "This assignment was deleted. Close the dialog to continue.";
  if (current.due === due) return assignments;
  if (current.due !== original.due)
    return "The due date changed. Reopen the assignment to reschedule it.";
  return assignments.map((a) => (a === current ? { ...a, due } : a));
}
