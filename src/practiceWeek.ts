import type { Attempt } from "./model";
import { localDay } from "./learning.js";

export function practiceWeek(
  attempts: Attempt[],
  today: string,
  subject: string,
) {
  function offset(days: number) {
    const d = new Date(today + "T12:00:00");
    d.setDate(d.getDate() + days);
    return localDay(d);
  }
  function period(start: string, end: string) {
    let quizzes = 0,
      correct = 0,
      questions = 0;
    for (const a of attempts) {
      if (
        (subject !== "all" && a.subject !== subject) ||
        !(a.date >= start && a.date <= end) ||
        !Number.isInteger(a.total) ||
        a.total < 1 ||
        !Number.isInteger(a.correct) ||
        a.correct < 0 ||
        a.correct > a.total
      )
        continue;
      quizzes++;
      correct += a.correct;
      questions += a.total;
    }
    return {
      start,
      end,
      quizzes,
      correct,
      questions,
      accuracy: questions ? Math.round((100 * correct) / questions) : null,
    };
  }
  return {
    current: period(offset(-6), today),
    previous: period(offset(-13), offset(-7)),
  };
}
