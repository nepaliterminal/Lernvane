import { today, uid, type Attempt, type Quiz } from "./model.ts";
import { resolveQuestionTopic, type MissedQuestion } from "./quizDebrief.ts";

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
      topic: resolveQuestionTopic(
        {
          topic: q.topic,
          prompt: q.prompt,
          answer: q.options[q.answer],
          explanation: q.explanation,
        },
        quiz.title,
      ),
      correct: q.answer === answers[i],
    })),
    ...(libraryLesson && {
      libraryLesson: {
        title: libraryLesson.title,
        subject: libraryLesson.subject,
      },
    }),
  };
  const missed: MissedQuestion[] = quiz.questions.flatMap((q, i) =>
    q.answer === answers[i]
      ? []
      : [
          {
            id: q.id,
            topic: resolveQuestionTopic(
              {
                topic: q.topic,
                prompt: q.prompt,
                answer: q.options[q.answer],
                explanation: q.explanation,
              },
              quiz.title,
            ),
            prompt: q.prompt,
            options: q.options,
            answerIndex: q.answer,
            chosenIndex: answers[i] ?? null,
            explanation: q.explanation,
          },
        ],
  );
  return { attempt, wrong, missed };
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
