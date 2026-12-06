import { today, uid, type Attempt, type Quiz } from "./model.ts";

export function quizOutcome(
  quiz: Quiz,
  answers: (number | null)[],
  libraryLesson?: NonNullable<Attempt["libraryLesson"]>,
) {
  const right = quiz.questions.reduce(
    (n, q, i) => n + Number(q.answer === answers[i]),
    0,
  );
  const wrong = quiz.questions.flatMap((q, i) =>
    q.answer === answers[i]
      ? []
      : [
          {
            id: uid(),
            subject: quiz.subject,
            question: q.prompt,
            answer: q.options[q.answer],
            options: q.options,
            explanation: q.explanation,
            resolved: false,
          },
        ],
  );
  const attempt: Attempt = {
    id: uid(),
    quiz: quiz.id,
    subject: quiz.subject,
    date: today(),
    correct: right,
    total: quiz.questions.length,
    topics: quiz.questions.map((q, i) => ({
      topic: q.topic,
      correct: q.answer === answers[i],
    })),
    ...(libraryLesson && {
      libraryLesson: {
        title: libraryLesson.title,
        subject: libraryLesson.subject,
      },
    }),
  };
  return { attempt, wrong };
}

export function attemptLabels(
  attempt: Attempt,
  quizTitle: string | undefined,
  workspaceSubject: string,
  catalogLesson?: NonNullable<Attempt["libraryLesson"]>,
) {
  const lesson =
    attempt.libraryLesson ?? (!quizTitle ? catalogLesson : undefined);
  return {
    title: lesson?.title || quizTitle || "Previous quiz",
    subject: lesson?.subject || workspaceSubject,
  };
}
