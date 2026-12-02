import type { lazyPlan } from "./lazyMode.ts";
import type { Mistake, Quiz } from "./model.ts";
import type { StudyUnit } from "./study-library/units.ts";

type Practice = { prompt: string; options?: string[]; answer: string };
type ImportedPractice = Practice & Pick<Mistake, "choiceLabels" | "source">;
type Stage =
  | {
      kind: "topics" | "question" | "answer" | "recall" | "done";
      text: string;
    }
  | { kind: "think"; duration: number };

const THINK_MS = 8_000;
const key = (text: string) => text.trim().toLowerCase();
const choiceLetter = (index: number) => String.fromCharCode(65 + index);
const printedChoice = /^\(?([a-z])[.):](?:\s+(.*))?$/i;
const answerLetter = /^\(?([a-z])\)?\.?$/i;
const choiceReference =
  /\b[A-Z]\b(?:(?:,\s*(?:(?:and|or)\s+)?|\s+(?:and|or)\s+|\s*&\s*)[A-Z]\b)+|\b[A-Z]\s+only\b|\b[Oo]nly\s+[A-Z]\b/g;
const aboveReference = /\b(?:all(?:\s*\/\s*none)?|none|both) of the above\b/i;

function referencedLetters(text: string) {
  return (text.match(choiceReference) ?? []).flatMap(
    (match) => match.match(/\b[A-Z]\b/g) ?? [],
  );
}

function resolveChoice({
  options,
  answer,
  answerIndex,
}: Practice & { answerIndex?: number }) {
  if (!options?.length || !answer?.trim()) return;
  const text = answer.trim();
  const fullMatch =
    answerIndex ?? options.findIndex((choice) => choice.trim() === text);
  const labels = options.map((choice) => printedChoice.exec(choice.trim()));
  const hasPrintedPrefixes = labels.every((label) => label !== null);
  const labeledOptions =
    hasPrintedPrefixes &&
    labels.every((label, i) =>
      i === 0 ? key(label[1]) === "a" : key(label[1]) > key(labels[i - 1][1]),
    )
      ? labels
      : null;
  const choices =
    labeledOptions?.map((label) => label[2]?.trim() ?? "") ?? options;
  function resolved(index: number) {
    const choice = choices[index];
    if (choice?.trim())
      return {
        answer: choice,
        options: choices,
        spokenIndex: !hasPrintedPrefixes || labeledOptions ? index : undefined,
      };
  }
  if (fullMatch !== -1) return resolved(fullMatch);
  if (labeledOptions) {
    const letter = answerLetter.exec(text);
    if (letter) {
      const index = labeledOptions.findIndex(
        (label) => key(label[1]) === key(letter[1]),
      );
      if (index !== -1) return resolved(index);
    }
  }
  const exact = choices.findIndex((choice) => choice.trim() === text);
  if (exact !== -1) return resolved(exact);
  const matches = choices.flatMap((choice, i) =>
    key(choice) === key(text) ? [i] : [],
  );
  if (matches.length === 1) return resolved(matches[0]);
}

function resolveImportedChoice({
  options = [],
  choiceLabels,
  answer,
}: ImportedPractice) {
  const text = answer.trim();
  if (!options.length && !choiceLabels?.length)
    return { answer: aboveReference.test(text) ? "" : text };

  const printed = options.map((option) => printedChoice.exec(option.trim()));
  const embeddedLabels =
    options.length >= 2 &&
    printed.every((match) => match !== null) &&
    printed.some(
      (match) => key(match[1]) === "a" || /[):]/.test(match[0].slice(0, 3)),
    ) &&
    new Set(printed.map((match) => key(match[1]))).size === options.length
      ? printed
      : undefined;
  const labels = choiceLabels ?? embeddedLabels?.map((match) => match[1]);
  const choices = (
    choiceLabels
      ? options
      : (embeddedLabels?.map((match) => match[2] ?? "") ?? options)
  ).map((option) => option.trim());
  const complete =
    choices.length >= 2 &&
    labels?.length === choices.length &&
    labels.every((label, i) => key(label) === key(choiceLetter(i))) &&
    choices.every(
      (choice) =>
        choice &&
        (answerLetter.test(choice) ||
          referencedLetters(choice).every((label) =>
            labels.some((printed) => key(printed) === key(label)),
          )),
    );

  let index = options.findIndex((option) => option.trim() === text);
  if (index === -1) index = choices.indexOf(text);
  if (index === -1) {
    const matches = choices.flatMap((choice, i) =>
      key(choice) === key(text) ? [i] : [],
    );
    if (matches.length > 1) return { answer: "" };
    if (matches.length === 1) index = matches[0];
  }
  const letter = answerLetter.exec(text);
  if (index === -1 && letter && labels?.length === choices.length) {
    const matches = labels.flatMap((label, i) =>
      key(label) === key(letter[1]) ? [i] : [],
    );
    if (matches.length === 1) index = matches[0];
  }
  const correct = choices[index] || (letter ? "" : text);
  if (complete && choices[index])
    return { answer: correct, options: choices, spokenIndex: index };
  return {
    answer:
      answerLetter.test(correct) ||
      referencedLetters(correct).length ||
      aboveReference.test(correct)
        ? ""
        : correct,
    options: undefined,
    spokenIndex: undefined,
  };
}

export function handsFreeStages(
  plan: NonNullable<ReturnType<typeof lazyPlan>>,
  quizzes: readonly Quiz[],
  {
    libraryUnits = [],
    mistakes = [],
  }: {
    libraryUnits?: readonly StudyUnit[];
    mistakes?: readonly Mistake[];
  } = {},
): Stage[] {
  const { test, topics, steps, packet } = plan;
  const when =
    test.days === 0
      ? "today"
      : test.days === 1
        ? "tomorrow"
        : `in ${test.days} days`;
  const coverage = topics.map(({ title }) => title);
  const covered = new Set((packet?.topics ?? coverage).map(key));
  function libraryUnitFor({ prompt, options, answer }: Practice) {
    if (!options?.length) return;
    return libraryUnits.find((unit) =>
      unit.questions.some(
        (question) =>
          question.prompt === prompt &&
          question.options[question.answer] === answer &&
          question.options.length === options.length &&
          question.options.every((choice, index) => choice === options[index]),
      ),
    );
  }
  const questions = quizzes
    .filter(({ subject }) => subject === test.subject)
    .flatMap(({ questions }) => questions)
    .map(({ prompt, options, answer, topic }) => ({
      prompt,
      options,
      answer: options[answer],
      answerIndex: answer,
      matchesCoverage: covered.has(key(topic)),
    }));
  const packetMistakes = packet
    ? mistakes
        .filter(
          (mistake) => mistake.subject === test.subject && !mistake.resolved,
        )
        .reverse()
        .map(({ question, options, answer, unit, source, choiceLabels }) => {
          const item = {
            prompt: question,
            options,
            answer,
            source,
            choiceLabels,
          };
          const topic = unit || libraryUnitFor(item)?.title || "";
          return { ...item, matchesCoverage: covered.has(key(topic)) };
        })
    : [];
  const concept = ({ prompt, answer }: Practice) =>
    JSON.stringify([key(prompt), answer.trim()]);
  const importedCardAnswers = new Map(
    [
      ...mistakes
        .filter(({ subject }) => subject === test.subject)
        .map(({ question, ...item }) => ({ ...item, prompt: question })),
      ...steps
        .filter(({ kind }) => kind === "mistakes")
        .flatMap(({ items }) => items),
    ]
      .filter(({ source }) => source !== undefined)
      .map((item) => [concept(item), resolveImportedChoice(item).answer]),
  );
  const candidates = [
    ...questions,
    ...packetMistakes,
    ...steps.flatMap(({ items, kind }) =>
      items.map((item) => ({
        ...item,
        answer:
          kind === "cards"
            ? (importedCardAnswers.get(concept(item)) ?? item.answer)
            : item.answer,
        matchesCoverage: false,
      })),
    ),
  ]
    .sort((a, b) => Number(b.matchesCoverage) - Number(a.matchesCoverage))
    .map((item) => {
      const choice =
        "source" in item && item.source !== undefined
          ? resolveImportedChoice(item)
          : resolveChoice(item);
      return {
        ...item,
        savedAnswer: item.answer,
        answer: choice?.answer ?? item.answer,
        options: choice?.options,
        spokenIndex: choice?.spokenIndex,
      };
    });
  const withChoices = new Set(
    candidates
      .filter(({ options, answer }) => options?.length && answer?.trim())
      .flatMap((item) => [
        concept(item),
        concept({ ...item, answer: item.savedAnswer }),
      ]),
  );
  const seen = new Set<string>();
  const practice = candidates
    .filter(({ prompt, options, answer }) => {
      if (!prompt.trim() || !answer?.trim()) return false;
      const pair = concept({ prompt, answer });
      if (!options?.length && withChoices.has(pair)) return false;
      const identity = JSON.stringify([
        pair,
        (options ?? []).map((choice) => choice.trim()).sort(),
      ]);
      if (seen.has(identity)) return false;
      seen.add(identity);
      return true;
    })
    .slice(0, 5);

  const topicIntro = packet
    ? "Topics from your review packet"
    : "Likely topics";
  const stages: Stage[] = [
    {
      kind: "topics",
      text: `Up next: ${test.title}, ${when}. ${coverage.length ? `${topicIntro}: ${coverage.join("; ")}.` : "There aren’t any likely topics saved yet."}`,
    },
  ];
  function addQuestion({
    prompt,
    options,
    answer,
    spokenIndex,
  }: Practice & { spokenIndex?: number }) {
    const unit = libraryUnitFor({ prompt, options, answer });
    const passage = unit?.subject === "ELA" ? unit.example : undefined;
    const choices = options?.length
      ? " " +
        options
          .map((text, i) =>
            spokenIndex === undefined ? text : `${choiceLetter(i)}: ${text}`,
          )
          .join(". ")
      : "";
    const spokenAnswer =
      spokenIndex === undefined
        ? answer
        : `${choiceLetter(spokenIndex)}: ${answer}`;
    stages.push(
      {
        kind: "question",
        text: passage
          ? `Passage: ${passage} Question: ${prompt}${choices}`
          : prompt + choices,
      },
      { kind: "think", duration: THINK_MS },
      { kind: "answer", text: `The answer is: ${spokenAnswer}` },
    );
  }
  if (practice.length) {
    stages.push({
      kind: "recall",
      text: "Answer each question in your head. You’ll have eight seconds before you hear the answer.",
    });
    practice.forEach(addQuestion);
  } else {
    stages.push(
      {
        kind: "recall",
        text: coverage.length
          ? `There are no saved questions with answers for this test. Instead, try to remember three things about ${coverage[0]}.`
          : "There are no saved questions with answers for this test yet. Think of one idea your teacher reviewed recently.",
      },
      { kind: "think", duration: THINK_MS },
    );
  }
  stages.push({ kind: "done", text: "That’s it. Good luck on your test!" });
  return stages;
}

export type HandsFreeStatus =
  | { state: "idle" | "finished" }
  | { state: "playing" | "paused"; stage: Stage }
  | { state: "error"; message: string };

type Reader = (text: string, finish: (error?: string) => void) => () => void;

export function startHandsFree(
  stages: readonly Stage[],
  read: Reader,
  update: (status: HandsFreeStatus) => void,
) {
  let index = 0;
  let active = true;
  let paused = false;
  let remaining: number | undefined;
  let deadline = 0;
  let cancel: (() => void) | undefined;
  let version = 0;

  function interrupt() {
    version++;
    cancel?.();
    cancel = undefined;
  }
  function advance() {
    interrupt();
    index++;
    remaining = undefined;
    play();
  }
  function play() {
    const stage = stages[index];
    if (!stage) {
      active = false;
      update({ state: "finished" });
      return;
    }
    update({ state: paused ? "paused" : "playing", stage });
    if (paused) return;
    const run = ++version;
    if (stage.kind === "think") {
      const delay = remaining ?? stage.duration;
      deadline = Date.now() + delay;
      const timer = setTimeout(advance, delay);
      cancel = () => clearTimeout(timer);
    } else {
      const stopReading = read(stage.text, (message) => {
        if (run !== version) return;
        cancel = undefined;
        if (message) {
          interrupt();
          active = false;
          update({ state: "error", message });
        } else {
          advance();
        }
      });
      if (run === version) cancel = stopReading;
    }
  }
  play();
  return {
    togglePause() {
      if (!active) return;
      paused = !paused;
      if (paused) {
        if (stages[index]?.kind === "think") {
          remaining = Math.max(0, deadline - Date.now());
        }
        interrupt();
      }
      play();
    },
    skip() {
      if (!active) return;
      // Skip a whole question during its prompt or thinking time.
      if (stages[index + 1]?.kind === "think") index++;
      if (stages[index + 1]?.kind === "answer") index++;
      advance();
    },
    stop() {
      active = false;
      interrupt();
    },
  };
}
