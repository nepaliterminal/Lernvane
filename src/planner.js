export function moveAssignment(assignments, original, due) {
  const current = assignments.find((a) => a.id === original.id);
  if (!current)
    return "This assignment was deleted. Close the dialog to continue.";
  if (current.due === due) return assignments;
  if (current.due !== original.due)
    return "The due date changed. Reopen the assignment to reschedule it.";
  return assignments.map((a) => (a === current ? { ...a, due } : a));
}
