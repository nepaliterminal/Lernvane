import { makeStudyQuestion } from "./curriculum-question";
import type { StudyUnit } from "./units";

export function reading(
  grade: number,
  index: number,
  title: string,
  strategy: string,
  passage: string,
  claim: string,
  overreach: string,
  evidence: string,
  sideDetail: string,
  reasoning: string,
  transfer: string,
  transferAnswer: string,
  transferTrap: string,
): StudyUnit {
  const id = "grade-" + grade + "-ela-" + (index + 1);
  const q = (
    n: number,
    prompt: string,
    correct: string,
    wrong: string[],
    explanation: string,
  ) => makeStudyQuestion(id, title, n, prompt, correct, wrong, explanation);
  return {
    id,
    grade,
    subject: "ELA",
    title,
    challenge: index === 0,
    lesson: strategy,
    exampleTitle: "Read closely",
    example: passage,
    questions: [
      q(
        0,
        "Which interpretation best fits the passage?",
        claim,
        [
          overreach,
          "The passage gives too little information to infer anything.",
        ],
        reasoning,
      ),
      q(
        1,
        "Which detail most directly supports this reading: “" + claim + "”?",
        evidence,
        [sideDetail, "The order of the words in the title alone."],
        reasoning,
      ),
      q(
        2,
        "An editor proposes this summary: “" +
          overreach +
          "” Which response uses the passage most carefully?",
        reasoning,
        [
          "The summary must be correct because one detail is consistent with it.",
          "A summary must reproduce every sentence to be accurate.",
        ],
        evidence + " supports a narrower reading. " + claim,
      ),
      q(
        3,
        "Which claim would require evidence beyond the passage?",
        overreach,
        [claim, evidence],
        reasoning,
      ),
    ],
    followUp: q(
      4,
      transfer,
      transferAnswer,
      [
        transferTrap,
        "Neither interpretation can be considered without knowing the author's biography.",
      ],
      strategy + " " + transferAnswer,
    ),
  };
}
