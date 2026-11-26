export function localDay(date = new Date()) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}
export function nextReview(interval, rating, pro) {
  if (rating === "again") return 0;
  if (!pro) return 1;
  return rating === "hard"
    ? Math.max(1, Math.round(interval * 1.2))
    : rating === "easy"
      ? Math.max(4, Math.round(interval * 2.5))
      : Math.max(1, Math.round(interval * 1.8));
}
export function isCardDue(due, day) {
  // Compare calendar dates without assuming four-digit review years.
  return (
    typeof due === "string" &&
    Number(due.replaceAll("-", "")) <= Number(day.replaceAll("-", ""))
  );
}
export function nextCardIndex(index, count, ratedCardStays) {
  if (count <= 1) return 0;
  const position = index % count;
  return ratedCardStays ? (position + 1) % count : position % (count - 1);
}
export function appendQuizMistakes(existing, missed) {
  if (!missed.length) return existing;
  const concept = (m) => JSON.stringify([m.subject, m.question, m.answer]);
  const question = (m) =>
    JSON.stringify([concept(m), [...(m.options ?? [])].sort()]);
  const open = new Set();
  const withoutChoices = new Map();
  existing.forEach((m, i) => {
    if (m.resolved) return;
    open.add(question(m));
    if (!m.options?.length) withoutChoices.set(concept(m), i);
  });
  let next = existing;
  for (const m of missed) {
    const key = question(m);
    if (open.has(key)) continue;
    open.add(key);
    if (next === existing) next = [...existing];
    const base = concept(m);
    const i = withoutChoices.get(base);
    if (i === undefined) next.push(m);
    else {
      // Keep the student's original entry and attach this quiz's recall choices.
      next[i] = { ...next[i], options: m.options };
      withoutChoices.delete(base);
    }
  }
  return next;
}
export function recentNotes(notes) {
  return [...notes]
    .reverse()
    .sort(
      (a, b) =>
        String(b.updated ?? "").localeCompare(String(a.updated ?? "")) ||
        (b.editedAt ?? 0) - (a.editedAt ?? 0),
    )
    .slice(0, 2);
}
export const TUTOR_MESSAGES_PER_DAY = { free: 50, pro: 500 };
export function aiAllowance(kind, pro, uid, max = false) {
  if (max) return { counter: "", limit: Infinity };
  // Unprefixed counters retain the browser's existing Free usage.
  const counter = pro ? `pro:${uid ?? ""}:${kind}` : kind;
  const limit =
    kind === "tutor"
      ? TUTOR_MESSAGES_PER_DAY[pro ? "pro" : "free"]
      : pro
        ? 100
        : 5;
  return { counter, limit };
}
export function remaining(usage, { counter, limit }, date = localDay()) {
  return Math.max(0, limit - (usage[date]?.[counter] || 0));
}
export function recordAIUse(
  usage,
  { counter },
  date = localDay(),
  stored = {},
) {
  const counts = { ...usage[date] };
  for (const [key, value] of Object.entries(stored[date] || {})) {
    counts[key] = Math.max(counts[key] || 0, value);
  }
  return { [date]: { ...counts, [counter]: (counts[counter] || 0) + 1 } };
}
export function weightedAverage(grades) {
  const total = grades.reduce((n, g) => n + g.weight, 0);
  return total
    ? grades.reduce((n, g) => n + g.score * g.weight, 0) / total
    : null;
}
export function requiredFinal(grades, target, remainingWeight) {
  const gap = grades.reduce((sum, g) => sum + (target - g.score) * g.weight, 0);
  return remainingWeight > 0 ? target + gap / remainingWeight : null;
}
export function projectedCourseGrade(grades, remainingWeight, expectedScore) {
  const percent = (n) => Number.isFinite(n) && n >= 0 && n <= 100;
  if (
    !grades.length ||
    !percent(remainingWeight) ||
    !remainingWeight ||
    !percent(expectedScore) ||
    grades.some((g) => !percent(g.score) || !percent(g.weight) || !g.weight)
  )
    return null;
  const totalWeight = grades.reduce((n, g) => n + g.weight, remainingWeight);
  if (Math.abs(totalWeight - 100) >= 0.01) return null;
  return (
    grades.reduce(
      (points, g) => points + g.score * g.weight,
      expectedScore * remainingWeight,
    ) / totalWeight
  );
}
export function revisionSchedule(subjects, attempts, start = localDay()) {
  const base = new Date(start + "T12:00:00");
  return subjects.flatMap((subject, index) => {
    const relevant = attempts.filter((a) => a.subject === subject.id);
    const rate = relevant.length
      ? relevant.reduce((n, a) => n + a.correct / a.total, 0) / relevant.length
      : 0.5;
    const offsets = rate < 0.6 ? [0, 1, 3, 7] : [1, 4, 9];
    return offsets
      .map((offset, i) => {
        const d = new Date(base);
        d.setDate(d.getDate() + offset + (index % 2));
        const date = localDay(d);
        if (subject.exam && date > subject.exam) return null;
        return {
          subject: subject.id,
          title:
            (rate < 0.6 ? "Rebuild" : "Review") +
            " " +
            subject.name +
            " · session " +
            (i + 1),
          date,
          minutes: rate < 0.6 ? 30 : 20,
          done: false,
        };
      })
      .filter(Boolean);
  });
}
