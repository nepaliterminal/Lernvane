import type { Attempt, StudyPlan } from "./model";

export function topicBreakdown(answers: Attempt["topics"]) {
  const rows = new Map<
    string,
    { topic: string; right: number; total: number }
  >();
  for (const answer of answers) {
    const topic = answer.topic.trim() || "General";
    const row = rows.get(topic) ?? { topic, right: 0, total: 0 };
    row.right += Number(answer.correct);
    row.total++;
    rows.set(topic, row);
  }
  return [...rows.values()].sort(
    (a, b) =>
      b.total - b.right - (a.total - a.right) || a.topic.localeCompare(b.topic),
  );
}

export function reviewPlan(
  attempt: Attempt,
  topic: string,
  day: string,
): StudyPlan {
  return {
    id: "debrief:" + attempt.id,
    subject: attempt.subject,
    title: "Review " + topic,
    minutes: 10,
    date: day,
    done: false,
  };
}
