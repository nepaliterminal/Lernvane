import { starredQuestions } from "./packetQuestions.ts";
import { validCurriculum } from "./curriculum-schema.js";
import { isCardDue } from "./learning.js";
import { forecastSubject, nextTestForecast } from "./nextTestForecast.ts";
import { matchingPacket, workspacePackets } from "./reviewPacket.ts";
import type { State } from "./model.ts";

export const LAZY_MINUTES = 10;

type LazyState = Pick<
  State,
  | "curriculum"
  | "reviewPackets"
  | "subjects"
  | "assignments"
  | "mistakes"
  | "cards"
  | "attempts"
  | "quizzes"
  | "notes"
>;
export type LazyTest = {
  subject: string;
  subjectName: string;
  title: string;
  date: string;
  days: number;
};
export type LazyTopic = { title: string; why: string };
export type LazyStep = {
  kind: "mistakes" | "cards" | "topic" | "packet";
  title: string;
  minutes: number;
  items: {
    prompt: string;
    answer: string;
    options?: string[];
    choiceLabels?: string[];
    source?: string;
  }[];
  question?: string;
  noteId?: string;
};

const DAY = 86_400_000;
const testWords = /\b(test|quiz|exam|midterm)s?\b/i;
const dayNumber = (date: string) => {
  const ms = Date.parse(date + "T00:00:00Z");
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === date
    ? ms / DAY
    : NaN;
};
const key = (text: string) => text.trim().toLowerCase();

export function nextLazyTest(
  state: LazyState,
  today: string,
  subject?: string,
): LazyTest | null {
  const now = dayNumber(today);
  const name = (id: string) =>
    state.subjects.find((subject) => subject.id === id)?.name ?? "";
  const tests = [
    ...state.assignments
      .filter(
        (task) =>
          !task.done &&
          task.type !== "Revision" &&
          (testWords.test(task.type) || testWords.test(task.title)),
      )
      .map((task) => ({
        subject: task.subject,
        subjectName: name(task.subject),
        title: task.title,
        date: task.due,
        exact: true,
      })),
    ...state.subjects.map((subject) => ({
      subject: subject.id,
      subjectName: subject.name,
      title: `${subject.name} test`,
      date: subject.exam,
      exact: false,
    })),
    ...workspacePackets(state.reviewPackets, state.subjects).map((packet) => ({
      subject: packet.subject,
      subjectName: name(packet.subject),
      title: `${name(packet.subject)} test`,
      date: packet.testDate,
      exact: false,
    })),
  ]
    .map(({ exact, ...test }) => ({
      ...test,
      days: dayNumber(test.date) - now,
      exact,
    }))
    .filter((test) => test.days >= 0 && (!subject || test.subject === subject))
    .sort((a, b) => a.days - b.days || Number(b.exact) - Number(a.exact));
  if (!tests.length) return null;
  const { exact, ...test } = tests[0];
  return test;
}

function likelyTopics(state: LazyState, test: LazyTest, today: string) {
  const topics: LazyTopic[] = [];
  const add = (title: string, why: string) => {
    if (
      title.trim() &&
      !topics.some((topic) => key(topic.title) === key(title))
    )
      topics.push({ title: title.trim(), why });
  };
  const profile = state.curriculum;
  if (
    profile &&
    validCurriculum(profile) &&
    forecastSubject(profile.course, state.subjects, profile.subjectId) === test.subject
  ) {
    for (const topic of nextTestForecast({
      profile,
      today,
      testDate: test.date,
      mistakes: state.mistakes,
      subject: test.subject,
    }).topics)
      add(
        topic.title,
        topic.mistakeCount
          ? `On your class pacing · ${topic.mistakeCount} open mistake${topic.mistakeCount === 1 ? "" : "s"}`
          : "On your class pacing for the test weeks",
      );
  }
  const misses = new Map<string, { title: string; missed: number }>();
  for (const attempt of state.attempts) {
    if (attempt.subject !== test.subject) continue;
    for (const { topic, correct } of attempt.topics) {
      const entry = misses.get(key(topic)) ?? { title: topic, missed: 0 };
      if (!correct) entry.missed++;
      misses.set(key(topic), entry);
    }
  }
  for (const mistake of state.mistakes) {
    if (mistake.resolved || mistake.subject !== test.subject || !mistake.unit)
      continue;
    const entry = misses.get(key(mistake.unit)) ?? {
      title: mistake.unit,
      missed: 0,
    };
    entry.missed++;
    misses.set(key(mistake.unit), entry);
  }
  [...misses.values()]
    .filter((entry) => entry.missed > 0)
    .sort((a, b) => b.missed - a.missed)
    .forEach(({ title, missed }) =>
      add(title, `You missed it ${missed} time${missed === 1 ? "" : "s"}`),
    );
  for (const quiz of state.quizzes) {
    if (quiz.subject !== test.subject) continue;
    for (const question of quiz.questions)
      add(question.topic, `In your “${quiz.title}” quiz`);
  }
  return topics.slice(0, 3);
}

export function lazyPlan(state: LazyState, today: string, subject?: string) {
  const test = nextLazyTest(state, today, subject);
  if (!test) return null;
  const packet = matchingPacket(
    workspacePackets(state.reviewPackets, state.subjects),
    test.subject,
    test.date,
  );
  if (packet) {
    const coverage = nextTestForecast({
      packet,
      subject: test.subject,
      today,
      testDate: test.date,
      mistakes: state.mistakes,
    }).topics;
    const topics = coverage.slice(0, 3).map(({ title, mistakeCount, pacing }) => ({
      title,
      why: pacing.startsWith("★") ? pacing : mistakeCount
        ? `In your review packet · ${mistakeCount} open mistake${mistakeCount === 1 ? "" : "s"}`
        : "In your review packet",
    }));
    const [firstStar] = starredQuestions(packet.text);
    if (firstStar) {
      const steps: LazyStep[] = [
        { kind: "packet", title: "★ Try your starred question", minutes: 7, items: [], question: firstStar },
        { kind: "topic", title: "Check your work and explain the tricky step aloud", minutes: 3, items: [] },
      ];
      return { test, topics, steps, packet };
    }
    const steps: LazyStep[] = [
      { kind: "topic", title: `Recall the key ideas for “${topics[0].title}” without looking`, minutes: 3, items: [] },
      { kind: "packet", title: "Try a matching packet question, then check your work", minutes: LAZY_MINUTES - 3, items: [] },
    ];
    return { test, topics, steps, packet };
  }
  const topics = likelyTopics(state, test, today);
  const mistakes = state.mistakes
    .filter((mistake) => !mistake.resolved && mistake.subject === test.subject)
    .slice(-2)
    .reverse();
  const cards = state.cards
    .filter((card) => card.subject === test.subject)
    .map((card, i) => ({ card, i }))
    .sort(
      (a, b) =>
        Number(isCardDue(b.card.due, today)) -
          Number(isCardDue(a.card.due, today)) ||
        a.card.interval - b.card.interval ||
        a.i - b.i,
    )
    .slice(0, 5)
    .map(({ card }) => card);
  const notes = state.notes
    .filter((note) => note.subject === test.subject)
    .sort((a, b) => b.updated.localeCompare(a.updated));
  const steps: LazyStep[] = [];
  if (mistakes.length)
    steps.push({
      kind: "mistakes",
      title: `Fix ${mistakes.length === 1 ? "the question" : `the ${mistakes.length} questions`} you got wrong`,
      minutes: 2 * mistakes.length,
      items: mistakes.map((mistake) => ({
        prompt: mistake.question,
        answer: mistake.answer,
        options: mistake.options?.length ? mistake.options : undefined,
        ...(mistake.source !== undefined ? { source: mistake.source } : {}),
        ...(mistake.choiceLabels ? { choiceLabels: mistake.choiceLabels } : {}),
      })),
    });
  if (cards.length)
    steps.push({
      kind: "cards",
      title: `Flip ${cards.length} flashcard${cards.length === 1 ? "" : "s"}`,
      minutes: 3,
      items: cards.map((card) => ({ prompt: card.front, answer: card.back })),
    });
  const top = topics[0]?.title;
  const note =
    (top &&
      notes.find((note) =>
        key(note.title + " " + note.body).includes(key(top)),
      )) ||
    notes[0];
  steps.push({
    kind: "topic",
    title: top
      ? `Say 3 facts about ${top} out loud`
      : `Write down 3 things you think are on the test`,
    minutes: LAZY_MINUTES - steps.reduce((sum, step) => sum + step.minutes, 0),
    items: [],
    noteId: note?.id,
  });
  return { test, topics, steps, packet };
}
