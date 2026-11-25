import type { Mistake, Quiz } from "./model";

export const roundLimit = 5;

export function recallOptions(item: Mistake, quizzes: Quiz[]) {
  if (item.options?.length) return item.options;
  for (const quiz of quizzes) {
    if (quiz.subject !== item.subject) continue;
    const question = quiz.questions.find(
      (q) => q.prompt === item.question && q.options[q.answer] === item.answer,
    );
    if (question) return question.options;
  }
  return [];
}

export function pickRecallRound(items: Mistake[], random = Math.random) {
  const ids = items.filter((item) => !item.resolved).map((item) => item.id);
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  return ids.slice(0, roundLimit);
}
