import type { lazyPlan } from "./lazyMode.ts";
import type { Mistake, Quiz } from "./model.ts";
import type { StudyUnit } from "./study-library/units.ts";

type Practice = { prompt: string; options?: string[]; answer: string };
type Stage =
  | {
      kind: "topics" | "question" | "answer" | "recall" | "done";
      text: string;
    }
  | { kind: "think"; duration: number };

const THINK_MS = 8_000;
const key = (text: string) => text.trim().toLowerCase();

export function handsFreeStages(
  plan: NonNullable<ReturnType<typeof lazyPlan>>,
  quizzes: readonly Quiz[],
  {
    readingUnits = [],
    mistakes = [],
  }: {
    readingUnits?: readonly StudyUnit[];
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
  const questions = quizzes
    .filter(({ subject }) => subject === test.subject)
    .flatMap(({ questions }) => questions)
    .sort(
      (a, b) =>
        Number(covered.has(key(b.topic))) - Number(covered.has(key(a.topic))),
    )
    .map(({ prompt, options, answer }) => ({
      prompt,
      options,
      answer: options[answer],
    }));
  const packetMistakes = packet
    ? mistakes
        .filter(
          (mistake) => mistake.subject === test.subject && !mistake.resolved,
        )
        .reverse()
        .sort(
          (a, b) =>
            Number(covered.has(key(b.unit ?? ""))) -
            Number(covered.has(key(a.unit ?? ""))),
        )
        .map(({ question, options, answer }) => ({
          prompt: question,
          options,
          answer,
        }))
    : [];
  const seen = new Set<string>();
  const practice = [
    ...questions,
    ...packetMistakes,
    ...steps.flatMap(({ items }) => items),
  ]
    .filter(({ prompt, options, answer }) => {
      if (!prompt.trim() || !answer?.trim()) return false;
      const identity = JSON.stringify([
        key(prompt),
        answer.trim(),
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
  function addQuestion({ prompt, options, answer }: Practice) {
    const passage =
      options &&
      readingUnits.find(
        (unit) =>
          unit.subject === "ELA" &&
          unit.questions.some(
            (question) =>
              question.prompt === prompt &&
              question.options[question.answer] === answer &&
              question.options.length === options.length &&
              question.options.every(
                (choice, index) => choice === options[index],
              ),
          ),
      )?.example;
    const choices = options?.length
      ? " " +
        options
          .map((option, i) => `${String.fromCharCode(65 + i)}: ${option}`)
          .join(". ")
      : "";
    stages.push(
      {
        kind: "question",
        text: passage
          ? `Passage: ${passage} Question: ${prompt}${choices}`
          : prompt + choices,
      },
      { kind: "think", duration: THINK_MS },
      { kind: "answer", text: `The answer is: ${answer}` },
    );
  }
  if (practice.length) {
    stages.push({
      kind: "recall",
      text: "Answer each question in your head. You’ll have eight seconds before you hear the answer.",
    });
    practice.forEach(addQuestion);
  } else if (coverage.length) {
    stages.push(
      {
        kind: "recall",
        text: `There are no saved questions with answers for this test. Instead, try to remember three things about ${coverage[0]}.`,
      },
      { kind: "think", duration: THINK_MS },
    );
  } else {
    stages.push({
      kind: "recall",
      text: "There are no saved questions with answers for this test yet. Think of one idea your teacher reviewed recently.",
    });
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
