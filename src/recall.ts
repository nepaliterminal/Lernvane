import type { Mistake, Quiz } from "./model";

export const roundLimit = 5;

export function recallOptions(item: Mistake, quizzes: Quiz[]) {
  if (item.options?.length) return item.options;
  let choices: string[] | undefined;
  for (const quiz of quizzes) {
    if (quiz.subject !== item.subject) continue;
    for (const q of quiz.questions) {
      if (q.prompt !== item.question || q.options[q.answer] !== item.answer)
        continue;
      if (
        choices &&
        (choices.length !== q.options.length ||
          choices.some((c, i) => c !== q.options[i]))
      )
        return [];
      choices = q.options;
    }
  }
  return choices || [];
}

export function mistakeCardDraft(item: Mistake, quizzes: Quiz[]) {
  const choices = recallOptions(item, quizzes).map(
    (choice, i) => `${String.fromCharCode(65 + i)}. ${choice}`,
  );
  return {
    front: [item.question, ...choices].join("\n"),
    back: item.answer,
  };
}

export function pickRecallRound(items: Mistake[], random = Math.random) {
  const ids = items.filter((item) => !item.resolved).map((item) => item.id);
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  return ids.slice(0, roundLimit);
}
