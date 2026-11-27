export function makeStudyQuestion(
  id: string,
  topic: string,
  index: number,
  prompt: string,
  correct: string,
  distractors: string[],
  explanation: string,
) {
  const answer = (id.length + index) % (distractors.length + 1);
  const options = [...distractors];
  options.splice(answer, 0, correct);
  return { id: id + "-" + index, topic, prompt, options, answer, explanation };
}
