import type { Attempt, Question, StudyPlan } from "./model";

export type MissedQuestion = {
  id: string;
  topic: string;
  prompt: string;
  options: string[];
  answerIndex: number;
  chosenIndex: number | null;
  explanation?: string;
};

export type TargetedQuestion = {
  concept: string;
  prompt: string;
  options: string[];
  answerIndex: number;
  answer: string;
  explanation: string;
};

export type DebriefFocus = {
  concept: string;
  missedCount: number;
  totalMissed: number;
  prompt: string;
  chosen?: string;
  answer: string;
  takeaway: string;
  nextQuestion: TargetedQuestion;
};

const PRONOUN_SUBJECTS = new Set([
  "it",
  "they",
  "this",
  "that",
  "these",
  "those",
  "there",
  "which",
  "who",
  "you",
  "we",
  "one",
]);

const GENERIC_ANSWERS = new Set(["yes", "no", "true", "false", "all of the above", "none of the above"]);

function normalizeKey(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^(?:personalized:\s*|a |an |the )/, "");
}

function formatConcept(value: string) {
  const cleaned = value
    .trim()
    .replace(/^["'“”]+|["'“”.,;:!?]+$/g, "")
    .replace(/\s+/g, " ");
  if (!cleaned) return "";
  return cleaned[0].toUpperCase() + cleaned.slice(1);
}

function isSpecificConcept(candidate: string, fallbackKey: string) {
  const key = normalizeKey(candidate);
  if (!key || key === "general" || key === fallbackKey) return false;
  if (PRONOUN_SUBJECTS.has(key) || GENERIC_ANSWERS.has(key)) return false;
  if (/^[+-]?\d+(?:[.,:/-]\d+)*%?$/.test(key)) return false;
  return candidate.trim().length <= 60;
}

function subjectFromPrompt(prompt: string) {
  const match = prompt
    .trim()
    .match(
      /^(?:what|where|how|why|when)\s+(?:does|do|is|are|did|can|will)\s+(?:the\s+|a\s+|an\s+)?([^?.,;:]{3,48}?)(?:\s+(?:use|build|make|produce|absorb|take|happen|occur|do|work|mean|cause|create|convert|release|store|contain|need|form|affect|increase|decrease|reduce|help|allow|require|depend|control|transport|carry|supply|protect|occur|act|serve)\b|\?|$)/i,
    );
  return match ? formatConcept(match[1]) : "";
}

function subjectFromExplanation(explanation: string) {
  const match = explanation
    .trim()
    .match(
      /^(?:the\s+|a\s+|an\s+)?([A-Za-z][A-Za-z0-9\s-]{2,44}?)\s+(?:is|are|uses?|builds?|makes?|absorbs?|takes?|happens?|occurs?|produces?|releases?|converts?|increases?|reduces?|means|refers to)\b/i,
    );
  return match ? formatConcept(match[1]) : "";
}

export function resolveQuestionTopic(
  question: {
    topic?: string;
    prompt?: string;
    question?: string;
    answer?: string;
    explanation?: string;
  },
  fallbackTitle = "",
) {
  const fallbackKey = normalizeKey(fallbackTitle);
  const explicit = formatConcept(question.topic ?? "");
  if (explicit && isSpecificConcept(explicit, fallbackKey)) return explicit;

  const prompt = (question.prompt ?? question.question ?? "").trim();
  const fromPrompt = subjectFromPrompt(prompt);
  if (fromPrompt && isSpecificConcept(fromPrompt, fallbackKey)) return fromPrompt;

  const answer = formatConcept(question.answer ?? "");
  if (
    answer &&
    answer.split(/\s+/).length <= 4 &&
    answer.length <= 40 &&
    isSpecificConcept(answer, fallbackKey)
  ) {
    return answer;
  }

  const fromExplanation = subjectFromExplanation(question.explanation ?? "");
  if (fromExplanation && isSpecificConcept(fromExplanation, fallbackKey)) {
    return fromExplanation;
  }

  return fallbackTitle.trim() || "General";
}

const POSITIONAL_CHOICE =
  /\b(?:all|none|both|neither)\s+of\s+the\s+(?:above|below|preceding|following)\b|\b(?:above|below)\b|\bboth\s+[a-d]\s+and\s+[a-d]\b/i;

function rotateChoices(options: string[], answerIndex: number) {
  if (
    options.length < 2 ||
    options.some((option) => POSITIONAL_CHOICE.test(option))
  ) {
    return { options: [...options], answerIndex };
  }
  const shift = 1;
  const rotated = [...options.slice(shift), ...options.slice(0, shift)];
  const answer = options[answerIndex];
  return {
    options: rotated,
    answerIndex: rotated.indexOf(answer),
  };
}

function buildTargetedQuestion(
  lead: MissedQuestion,
  concept: string,
  quizTitle: string,
  quizQuestions: Question[],
): TargetedQuestion {
  const conceptNormalized = normalizeKey(concept);
  const leadPromptKey = normalizeKey(lead.prompt);
  const sibling = quizQuestions.find(
    (q) =>
      normalizeKey(q.prompt) !== leadPromptKey &&
      normalizeKey(
        resolveQuestionTopic(
          {
            topic: q.topic,
            prompt: q.prompt,
            answer: q.options[q.answer],
            explanation: q.explanation,
          },
          quizTitle,
        ),
      ) === conceptNormalized &&
      q.options.length >= 2,
  );
  if (sibling) {
    const rotated = rotateChoices(sibling.options, sibling.answer);
    return {
      concept,
      prompt: sibling.prompt,
      options: rotated.options,
      answerIndex: rotated.answerIndex,
      answer: sibling.options[sibling.answer],
      explanation: (sibling.explanation ?? "").trim(),
    };
  }

  const answer = lead.options[lead.answerIndex];
  const rotated = rotateChoices(lead.options, lead.answerIndex);
  const detailMatch = lead.prompt.match(
    /^Which (?:term fits this description|concept matches this role or example)\?\s*(.+)$/i,
  );
  const answerMatchesConcept = normalizeKey(answer) === conceptNormalized;
  const prompt = detailMatch
    ? answerMatchesConcept
      ? "Quick check: Which concept matches this idea? " + detailMatch[1].trim()
      : `Quick check (${concept}): Which choice matches this idea? ${detailMatch[1].trim()}`
    : `Apply what you reviewed: ${lead.prompt}`;

  return {
    concept,
    prompt,
    options: rotated.options,
    answerIndex: rotated.answerIndex,
    answer,
    explanation: (lead.explanation ?? "").trim(),
  };
}

export function buildDebriefFocus(
  missed: MissedQuestion[],
  quizTitle = "",
  quizQuestions: Question[] = [],
): DebriefFocus | null {
  if (!missed.length) return null;
  const resolved = missed.map((item) => ({
    item,
    concept: resolveQuestionTopic(
      {
        topic: item.topic,
        prompt: item.prompt,
        answer: item.options[item.answerIndex],
        explanation: item.explanation,
      },
      quizTitle,
    ),
  }));
  const counts = new Map<string, { concept: string; items: MissedQuestion[] }>();
  for (const { item, concept } of resolved) {
    const key = normalizeKey(concept) || concept.toLowerCase();
    const entry = counts.get(key) ?? { concept, items: [] };
    entry.items.push(item);
    counts.set(key, entry);
  }
  const top = [...counts.values()].sort(
    (a, b) => b.items.length - a.items.length,
  )[0];
  const lead = top.items[0];
  const answer = lead.options[lead.answerIndex];
  const chosen =
    lead.chosenIndex !== null && lead.chosenIndex >= 0
      ? lead.options[lead.chosenIndex]
      : undefined;
  const takeaway =
    (lead.explanation ?? "").trim() || `Review why "${answer}" answers this question.`;

  return {
    concept: top.concept,
    missedCount: top.items.length,
    totalMissed: missed.length,
    prompt: lead.prompt,
    chosen,
    answer,
    takeaway,
    nextQuestion: buildTargetedQuestion(lead, top.concept, quizTitle, quizQuestions),
  };
}

export function topicBreakdown(answers: Attempt["topics"]) {
  const rows = new Map<
    string,
    { topic: string; right: number; total: number }
  >();
  for (const answer of answers) {
    const topic = answer.topic.trim() || "General";
    const row = rows.get(topic) ?? { topic, right: 0, total: 0 };
    row.right += Number(answer.correct);
    row.total++;
    rows.set(topic, row);
  }
  return [...rows.values()].sort(
    (a, b) =>
      b.total - b.right - (a.total - a.right) || a.topic.localeCompare(b.topic),
  );
}

export function reviewPlan(
  attempt: Attempt,
  topic: string,
  day: string,
): StudyPlan {
  return {
    id: "debrief:" + attempt.id,
    subject: attempt.subject,
    title: "Review " + topic,
    minutes: 10,
    date: day,
    done: false,
  };
}
