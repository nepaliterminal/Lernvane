export const battleDurationMs = 90_000;
export const maxBattleQuestions = 5;

export function battleQuestions(questions) {
  if (
    !Array.isArray(questions) ||
    !questions.length ||
    questions.length > maxBattleQuestions
  )
    return null;
  const cleanText = (value, max) =>
    typeof value === "string" &&
    !value.includes("\0") &&
    value.trim().length > 0 &&
    value.length <= max;
  const clean = [];
  for (const q of questions) {
    if (
      !cleanText(q?.prompt, 500) ||
      !Array.isArray(q.options) ||
      q.options.length < 2 ||
      q.options.length > 6 ||
      !q.options.every((value) => cleanText(value, 220)) ||
      !Number.isInteger(q.answer) ||
      q.answer < 0 ||
      q.answer >= q.options.length
    )
      return null;
    const options = q.options.map((value) => value.trim());
    if (new Set(options).size !== options.length) return null;
    clean.push({ prompt: q.prompt.trim(), options, answer: q.answer });
  }
  return clean;
}

export function battleScore(questions, picks) {
  if (
    !Array.isArray(picks) ||
    picks.length !== questions.length ||
    !picks.every(
      (pick, i) =>
        Number.isInteger(pick) &&
        pick >= 0 &&
        pick < questions[i].options.length,
    )
  )
    return null;
  return questions.reduce(
    (score, q, i) => score + Number(q.answer === picks[i]),
    0,
  );
}

export function rankRacers(racers) {
  let rank = 0;
  return [...racers]
    .sort(
      (a, b) =>
        b.score - a.score ||
        a.elapsedMs - b.elapsedMs ||
        a.racer.localeCompare(b.racer),
    )
    .map((entry, index, sorted) => {
      const previous = sorted[index - 1];
      const tied =
        previous?.score === entry.score &&
        previous.elapsedMs === entry.elapsedMs;
      if (!tied) rank = index + 1;
      return { ...entry, rank };
    });
}
