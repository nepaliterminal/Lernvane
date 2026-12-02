import type { Card, Mistake, Question, Quiz } from "./model";

export type GradedItem = {
  number: number;
  prompt: string;
  options: string[];
  labels?: string[];
  studentAnswer: string;
  correctAnswer: string;
  wrong: boolean | null;
};
export type GradedTest = {
  title: string;
  score: { earned: number; total: number } | null;
  items: GradedItem[];
};
type UnitLike = { id: string; title: string; detail?: string };
type PracticeSource = { title: string; lesson?: string; questions: Question[] };

const itemStart = /^\s*(?:q(?:uestion)?\s*)?(\d{1,3})\s*[.):]\s*(.*)$/iu;
const optionLine = /^\s*\(?([a-f])[.)]\s+(.+)$/iu;
const studentLine =
  /^\s*(?:my answer|your answer|student answer|answer|ans)\s*[:=]\s*(.*)$/iu;
const correctLine =
  /^\s*(?:correct(?:ion|ed)?(?: answer)?|answer key|key|should be|right answer|teacher)\s*[:=-]\s*(.+)$/iu;
const arrowLine = /^\s*(?:→|->|=>)\s*(.+)$/u;
// Teacher marks. A plain X or × only counts at the start or end of a line,
// where it cannot be a variable or a multiplication sign.
const wrongMarks = [
  /[✗✘❌✕]/u,
  /(?:^|\s)[X×](?:\s|$)(?=\s*$)|^\s*[X×]\s/u,
  /^\s*(?:incorrect|wrong|redo|see me)[.!]*\s*$/iu,
  /(?:^|\s)[-−]\s?\d+(?:\.\d+)?\s*(?:pts?|points?|marks?)\.?\s*$/iu,
  /^\s*[-−]\s?\d+(?:\.\d+)?\s*$/u,
  /\(\s*0\s*\/\s*\d+\s*\)\s*$/u,
];
const rightMarks = [/[✓✔☑✅]/u, /^\s*correct[.!]*\s*$/iu];
// A line holding only a teacher's word, such as "Wrong" or "See me".
const markNote = /^\s*(?:incorrect|wrong|redo|see me|correct)[.!]*\s*$/iu;
const scoreLine =
  /\b(?:score|grade|total|marks?)\b\s*[:=]?\s*(\d{1,3}(?:\.\d+)?)\s*(?:\/|out of)\s*(\d{1,3}(?:\.\d+)?)/iu;
// Marks are only removed from the end of a line, so fractions in parentheses
// and words like "incorrect" inside questions and choices survive.
// A mark on a choice, with the score written after it: "2/5 ✗ (0/2)", "2/5 ✗ -1 pt".
const markedScore =
  /\s*[✗✘❌✕✓✔☑✅][\s✗✘❌✕✓✔☑✅]*(?:\(\s*\d+(?:\.\d+)?\s*\/\s*\d+\s*\)|[-−]\s?\d+(?:\.\d+)?\s*(?:pts?|points?|marks?)\.?)?\s*$/iu;
const allMarkSymbols = /[✗✘❌✕✓✔☑✅]/gu;
const trailingMark =
  /(?:^|\s)(?:\(\s*\d+(?:\.\d+)?\s*\/\s*\d+\s*\)|[-−]\s?\d+(?:\.\d+)?\s*(?:pts?|points?|marks?)\.?|[X×])\s*$/iu;

const clean = (text: string) => text.replace(/\s+/g, " ").trim();
// Answer choices keep a trailing "(6/8)": there it is content, not a score.
const trailingX = /(?:^|\s)[X×]\s*$/u;
function stripMarks(text: string, scores = true) {
  const mark = scores ? trailingMark : trailingX;
  let out = clean(text.replace(allMarkSymbols, " "));
  for (let next = out; (next = clean(out.replace(mark, ""))) !== out; )
    out = next;
  return out;
}
const normal = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}.\/-]+/gu, " ")
    .trim();

function numberValue(text: string) {
  const t = text.replace(/\s+/g, "");
  const fraction = /^(-?\d+)\/(\d+)$/u.exec(t);
  if (fraction && Number(fraction[2]))
    return Number(fraction[1]) / Number(fraction[2]);
  return /^-?\d*\.?\d+$/u.test(t) ? Number(t) : null;
}
const sameAnswer = (a: string, b: string) => {
  const x = numberValue(a),
    y = numberValue(b);
  return (
    normal(a) === normal(b) ||
    (x !== null && y !== null && Math.abs(x - y) < 1e-9)
  );
};

// 0.50 and 0.5 match; 1/2 and 0.5 do not, since the format may be the skill.
const decimal = /^-?\d*\.?\d+$/u;
const sameWritten = (a: string, b: string) =>
  normal(a) === normal(b) ||
  (decimal.test(a.trim()) && decimal.test(b.trim()) && Number(a) === Number(b));

function letterChoice(answer: string, options: string[], labels: string[]) {
  const letter = /^\(?([a-f])\)?\.?$/iu.exec(answer.trim());
  if (!letter) return answer;
  return options[labels.indexOf(letter[1].toLowerCase())] ?? answer;
}

export function parseGradedTest(text: string): GradedTest {
  const header: string[] = [];
  const blocks: { number: number; lines: string[] }[] = [];
  let score: GradedTest["score"] = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const found = scoreLine.exec(line);
    if (found && !score) {
      const earned = Number(found[1]),
        total = Number(found[2]);
      if (total > 0 && earned <= total) {
        score = { earned, total };
        if (!blocks.length) continue;
      }
    }
    const start = itemStart.exec(line);
    if (start) {
      blocks.push({ number: Number(start[1]), lines: [start[2]] });
      continue;
    }
    if (blocks.length) blocks[blocks.length - 1].lines.push(line);
    else header.push(line);
  }
  const items = blocks.map(({ number, lines }): GradedItem => {
    const prompt: string[] = [];
    const options: string[] = [];
    const labels: string[] = [];
    let studentAnswer = "",
      correctAnswer = "",
      wrong = false,
      right = false;
    for (const line of lines) {
      if (wrongMarks.some((m) => m.test(line))) wrong = true;
      else if (rightMarks.some((m) => m.test(line))) right = true;
      if (markNote.test(line)) continue;
      const correct = correctLine.exec(line) ?? arrowLine.exec(line);
      const student = studentLine.exec(line);
      const option = optionLine.exec(line);
      if (correct) correctAnswer = stripMarks(correct[1]);
      else if (student) studentAnswer = stripMarks(student[1]);
      else if (option) {
        const text = option[2].replace(markedScore, "");
        options.push(
          text === option[2]
            ? stripMarks(text, false)
            : clean(text.replace(allMarkSymbols, " ")),
        );
        labels.push(option[1].toLowerCase());
      } else if (!options.length) prompt.push(line);
    }
    studentAnswer = letterChoice(studentAnswer, options, labels);
    correctAnswer = letterChoice(correctAnswer, options, labels);
    let verdict: boolean | null = wrong ? true : right ? false : null;
    if (verdict === null && correctAnswer)
      verdict = !studentAnswer || !sameWritten(studentAnswer, correctAnswer);
    return {
      number,
      prompt: stripMarks(prompt.join(" ")),
      options,
      labels,
      studentAnswer,
      correctAnswer,
      wrong: verdict,
    };
  });
  return {
    title: stripMarks(header.find((l) => /\p{L}{3}/u.test(l)) ?? "").slice(
      0,
      120,
    ),
    score,
    items: items.filter((i) => i.prompt || i.options.length),
  };
}

const stop = new Set(
  "the and for are with that this from what which when where who why how into your you they them their there these those than then each every have has had was were will would could should does did not but its can all any one two use used using about over under between after before during write explain describe find show solve answer question correct choose circle label name list".split(
    " ",
  ),
);
export function keywords(text: string) {
  const words = new Set<string>();
  for (const [word] of text
    .toLowerCase()
    .matchAll(/\p{L}[\p{L}\p{M}-]{2,}/gu)) {
    if (stop.has(word)) continue;
    words.add(
      word.replace(/(?:ies)$/u, "y").replace(/(?<=\p{L}{3})(?:ing|ed|s)$/u, ""),
    );
  }
  return words;
}
function overlap(a: Set<string>, b: Set<string>) {
  let n = 0;
  for (const word of a) if (b.has(word)) n++;
  return n;
}

// Pick the curriculum unit sharing the most vocabulary with a question.
export function suggestUnit(text: string, units: UnitLike[], fallback = "") {
  const words = keywords(text);
  let best = fallback,
    bestScore = 0;
  for (const unit of units) {
    const title = keywords(unit.title);
    const detail = keywords(unit.detail ?? "");
    const score =
      (2 * overlap(words, title) + overlap(words, detail)) /
      Math.sqrt(title.size + detail.size || 1);
    if (score > bestScore) {
      best = unit.id;
      bestScore = score;
    }
  }
  return best;
}

export function gradedMistakes(
  items: (GradedItem & { unit?: string })[],
  subject: string,
  test: string,
  createId: () => string,
): Mistake[] {
  return items.map((item) => ({
    id: createId(),
    subject,
    question: item.prompt.slice(0, 2000),
    answer: (
      item.options.includes(item.correctAnswer)
        ? item.correctAnswer
        : letterChoice(item.correctAnswer, item.options, item.labels ?? [])
    ).slice(0, 2000),
    ...(item.options.length >= 2 ? { options: item.options.slice(0, 6) } : {}),
    explanation: item.studentAnswer
      ? `On ${test} I answered “${item.studentAnswer}”.`
      : `Missed on ${test}.`,
    resolved: false,
    ...(item.unit ? { unit: item.unit.slice(0, 300) } : {}),
    ...(item.studentAnswer
      ? { studentAnswer: item.studentAnswer.slice(0, 2000) }
      : {}),
    source: test.slice(0, 200),
  }));
}

// A retake of the missed questions plus library questions on the same skills.
export function targetedPractice(
  mistakes: Mistake[],
  library: PracticeSource[],
  createId: () => string,
  limit = 12,
): Question[] {
  const questions: Question[] = [];
  const answers = [
    ...new Set(mistakes.map((m) => m.answer.trim()).filter(Boolean)),
  ];
  for (const m of mistakes) {
    if (!m.answer.trim() || !m.question.trim()) continue;
    const topic = m.unit || m.source || "Graded test";
    let options = m.options?.length ? [...m.options] : [];
    if (!options.includes(m.answer)) {
      const others = answers
        .filter(
          (a, i) =>
            !sameAnswer(a, m.answer) &&
            answers.findIndex((b) => sameAnswer(a, b)) === i,
        )
        .slice(0, 3);
      if (others.length < 2) continue;
      options = [...others];
      options.splice(m.id.length % (others.length + 1), 0, m.answer);
    }
    questions.push({
      id: createId(),
      prompt: m.question,
      options,
      answer: options.indexOf(m.answer),
      explanation: m.studentAnswer
        ? `You first answered “${m.studentAnswer}”. The answer is “${m.answer}”.`
        : `The answer is “${m.answer}”.`,
      topic,
    });
  }
  const words = keywords(
    mistakes.map((m) => [m.unit, m.question, m.answer].join(" ")).join(" "),
  );
  const ranked = library
    .map((unit) => ({
      unit,
      score: overlap(words, keywords(unit.title + " " + (unit.lesson ?? ""))),
    }))
    .filter((x) => x.score >= 2)
    .sort((a, b) => b.score - a.score)
    .slice(0, 2);
  for (const { unit } of ranked)
    for (const q of unit.questions) {
      if (questions.length >= limit) break;
      questions.push({
        ...q,
        id: createId(),
        topic: mistakes[0]?.unit || q.topic,
      });
    }
  return questions.slice(0, limit);
}

export function practiceQuiz(
  mistakes: Mistake[],
  library: PracticeSource[],
  test: string,
  createId: () => string,
): Quiz | null {
  const questions = targetedPractice(mistakes, library, createId);
  if (!questions.length || !mistakes.length) return null;
  return {
    id: createId(),
    title: ("Fix-it: " + test).slice(0, 200),
    subject: mistakes[0].subject,
    questions,
  };
}

export function mistakeCards(
  mistakes: Mistake[],
  day: string,
  createId: () => string,
): Card[] {
  return mistakes.map((m) => ({
    id: createId(),
    subject: m.subject,
    front: m.question,
    back: m.answer,
    due: day,
    interval: 0,
    reviews: 0,
  }));
}

export function aiPracticeNotes(mistakes: Mistake[], unitDetail = "") {
  return [
    "Targeted practice from a graded test. Write NEW questions that check the same skills; do not repeat these exact questions.",
    unitDetail && "Curriculum unit: " + unitDetail,
    ...mistakes.map(
      (m, i) =>
        `${i + 1}. ${m.question}\nCorrect answer: ${m.answer}` +
        (m.studentAnswer
          ? `\nStudent's wrong answer: ${m.studentAnswer}`
          : "") +
        (m.unit ? `\nUnit: ${m.unit}` : ""),
    ),
  ]
    .filter(Boolean)
    .join("\n\n");
}
