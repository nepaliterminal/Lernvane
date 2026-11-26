import type { StudyPlan, Subject } from "./model";

export function utcDay(date: string) {
  const ms = Date.parse(date + "T00:00:00Z");
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === date
    ? ms / 86400000
    : NaN;
}

export function examCountdowns(
  subjects: Subject[],
  plans: StudyPlan[],
  today: string,
) {
  const now = utcDay(today);
  const exams = new Map<
    string,
    { subject: Subject; days: number; sessions: number; minutes: number }
  >();
  for (const subject of subjects) {
    const days = utcDay(subject.exam) - now;
    if (days >= 0)
      exams.set(subject.id, { subject, days, sessions: 0, minutes: 0 });
  }
  for (const plan of plans) {
    const exam = exams.get(plan.subject);
    if (
      !exam ||
      plan.done ||
      plan.date < today ||
      plan.date > exam.subject.exam ||
      !Number.isFinite(utcDay(plan.date)) ||
      !Number.isFinite(plan.minutes) ||
      plan.minutes <= 0
    )
      continue;
    exam.sessions++;
    exam.minutes += plan.minutes;
  }
  return [...exams.values()].sort(
    (a, b) => a.days - b.days || a.subject.name.localeCompare(b.subject.name),
  );
}
