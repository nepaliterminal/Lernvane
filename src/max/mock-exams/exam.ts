import type { Question, Quiz } from "../../model";

type Item = Pick<Question, "prompt" | "options" | "answer"> & {
  explanation?: string;
};
export type MockExam = {
  id: string;
  label: string;
  deadline: number;
  submitted: boolean;
  questions: Item[];
  answers: (number | null)[];
};
export const maxQuestions = 100;

function choiceIndex(index: unknown, options: string[]): index is number {
  return (
    typeof index === "number" &&
    Number.isInteger(index) &&
    index >= 0 &&
    index < options.length
  );
}

function validItem(value: unknown): value is Item {
  if (!value || typeof value !== "object") return false;
  const q = value as Partial<Item>;
  return (
    typeof q.prompt === "string" &&
    !!q.prompt.trim() &&
    Array.isArray(q.options) &&
    q.options.length >= 2 &&
    q.options.every((v) => typeof v === "string" && !!v.trim()) &&
    choiceIndex(q.answer, q.options) &&
    (q.explanation === undefined || typeof q.explanation === "string")
  );
}

export function validExam(value: unknown): value is MockExam {
  if (!value || typeof value !== "object") return false;
  const e = value as Partial<MockExam>;
  const { questions, answers } = e;
  return (
    typeof e.id === "string" &&
    typeof e.label === "string" &&
    typeof e.deadline === "number" &&
    Number.isSafeInteger(e.deadline) &&
    e.deadline > 0 &&
    typeof e.submitted === "boolean" &&
    Array.isArray(questions) &&
    questions.length > 0 &&
    questions.length <= maxQuestions &&
    questions.every(validItem) &&
    Array.isArray(answers) &&
    questions.length === answers.length &&
    answers.every((a, i) => a === null || choiceIndex(a, questions[i].options))
  );
}

export function examBank(quizzes: Quiz[], subject: string) {
  const bank = new Map<string, Item>();
  for (const quiz of quizzes) {
    if (subject !== "all" && quiz.subject !== subject) continue;
    for (const q of quiz.questions) {
      if (!validItem(q)) continue;
      const key = q.prompt.trim().toLowerCase().replace(/\s+/gu, " ");
      if (!bank.has(key)) bank.set(key, q);
    }
  }
  return [...bank.values()];
}

export function startExam(
  bank: Item[],
  count: number,
  minutes: number,
  label: string,
  now: number,
): MockExam {
  if (
    !(
      Number.isInteger(count) &&
      count > 0 &&
      count <= Math.min(bank.length, maxQuestions) &&
      Number.isInteger(minutes) &&
      minutes >= 1 &&
      minutes <= 180
    )
  )
    throw Error("Choose a valid exam length and time limit.");
  const pool = [...bank];
  for (let i = 0; i < count; i++) {
    const j = i + Math.floor(Math.random() * (pool.length - i));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const questions = pool
    .slice(0, count)
    .map(({ prompt, options, answer, explanation }) => ({
      prompt,
      options: [...options],
      answer,
      explanation,
    }));
  return {
    id: crypto.randomUUID(),
    label,
    deadline: now + minutes * 60000,
    submitted: false,
    questions,
    answers: Array(count).fill(null),
  };
}

export function finished(exam: MockExam, now: number) {
  return exam.submitted || now >= exam.deadline;
}

export function chooseAnswer(
  exam: MockExam,
  index: number,
  answer: number,
  now: number,
) {
  const q = exam.questions[index];
  if (finished(exam, now) || !q || !choiceIndex(answer, q.options)) return exam;
  const answers = [...exam.answers];
  answers[index] = answer;
  return { ...exam, answers };
}

export function grade(exam: MockExam) {
  const correct = exam.questions.filter(
    (q, i) => q.answer === exam.answers[i],
  ).length;
  const skipped = exam.answers.filter((a) => a === null).length;
  const percent = Math.round((100 * correct) / exam.questions.length);
  const letter =
    percent >= 90
      ? "A"
      : percent >= 80
        ? "B"
        : percent >= 70
          ? "C"
          : percent >= 60
            ? "D"
            : "F";
  return { correct, skipped, percent, letter };
}
