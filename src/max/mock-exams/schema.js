export const maxQuestions = 100;
export function choiceIndex(index, options) {
  return (
    typeof index === "number" &&
    Number.isInteger(index) &&
    index >= 0 &&
    index < options.length
  );
}
export function validItem(value) {
  if (!value || typeof value !== "object") return false;
  const q = value;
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
export function validExam(value) {
  if (!value || typeof value !== "object") return false;
  const e = value;
  const { questions, answers } = e;
  return (
    typeof e.id === "string" &&
    typeof e.label === "string" &&
    typeof e.deadline === "number" &&
    Number.isSafeInteger(e.deadline) &&
    e.deadline > 0 &&
    typeof e.submitted === "boolean" &&
    (e.expired === undefined || (e.expired === true && !e.submitted)) &&
    Array.isArray(questions) &&
    questions.length > 0 &&
    questions.length <= maxQuestions &&
    questions.every(validItem) &&
    Array.isArray(answers) &&
    questions.length === answers.length &&
    answers.every((a, i) => a === null || choiceIndex(a, questions[i].options))
  );
}
