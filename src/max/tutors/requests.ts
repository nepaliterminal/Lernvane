import type { MaxToolProps } from "../../maxTools";

export type TutorAI = MaxToolProps["runAI"];
export const defaultRubric = [
  "Thesis: 5 points — a specific, defensible central claim.",
  "Evidence: 5 points — relevant, well-explained support.",
  "Organization: 5 points — a coherent sequence and clear transitions.",
  "Clarity: 5 points — precise language and readable sentences.",
].join("\n");

export function homework(ai: TutorAI, problem: string, attempt: string) {
  if (!problem.trim()) throw Error("Enter the problem first.");
  return ai(
    "tutor",
    "Problem:\n" +
      problem.trim() +
      (attempt.trim() ? "\n\nMy work so far:\n" + attempt.trim() : ""),
    "Help me solve this homework problem. If important information is missing, ask for it instead of guessing. Otherwise give a short plan, then a numbered worked solution showing each operation or piece of evidence and why it applies. If I included my work, identify the first step I should revisit. End by checking the answer and giving me one similar step to try. Use Markdown, with fenced code blocks for column arithmetic or other spacing-sensitive work.",
  );
}

export function gradeEssay(ai: TutorAI, essay: string, rubric: string) {
  if (!essay.trim() || !rubric.trim())
    throw Error("Enter both an essay and a rubric.");
  return ai(
    "tutor",
    "Rubric:\n" + rubric.trim() + "\n\nEssay draft:\n" + essay.trim(),
    "Give me a practice grade against the supplied rubric, not an official grade. For each criterion, use its actual scale, quote evidence from my draft, explain the rating and respect any weights. Give a total only if the rubric defines how to calculate one. Then show targeted revisions of up to three weak passages: quote the original, suggest a rewrite that preserves my voice and facts, and explain which criterion improves. Do not invent sources or rewrite the whole essay. Use Markdown.",
  );
}

export type Turn = { question: string; answer: string };
export function askVoiceTutor(
  ai: TutorAI,
  question: string,
  material: string,
  turns: Turn[],
) {
  if (!question.trim()) throw Error("Type or dictate a question first.");
  const history = turns
    .slice(-4)
    .map(
      ({ question, answer }) =>
        "Student: " +
        question.slice(0, 2000) +
        "\nTutor: " +
        answer.slice(0, 2000),
    )
    .join("\n");
  return ai(
    "tutor",
    [
      "Study material:\n" + material.slice(0, 40000),
      "Recent conversation:\n" + history,
    ].join("\n\n"),
    "Answer my question as a voice tutor. Use a few short sentences that work when read aloud, without tables or markdown. Finish with one check for understanding.\nQuestion: " +
      question.trim(),
  );
}
