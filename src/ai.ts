import { generateStudySet, requestCramlyAI } from "../docs/generator.js";
export type AISettings = {
  provider: "cloud" | "offline";
};
export type StudySet = {
  flashcards: { front: string; back: string }[];
  quiz: {
    question: string;
    choices: string[];
    answerIndex: number;
    explanation: string;
    topic?: string;
  }[];
  source: string;
  reason?: string;
};
export const defaultSettings: AISettings = {
  provider: "cloud",
};
let active = 0;
const queue: {
  pro: boolean;
  run: () => Promise<any>;
  resolve: (v: any) => void;
  reject: (e: any) => void;
}[] = [];
function drain() {
  while (active < 2 && queue.length) {
    queue.sort((a, b) => Number(b.pro) - Number(a.pro));
    const item = queue.shift()!;
    active++;
    item
      .run()
      .then(item.resolve, item.reject)
      .finally(() => {
        active--;
        drain();
      });
  }
}
export function priority<T>(pro: boolean, run: () => Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    queue.push({ pro, run, resolve, reject });
    drain();
  });
}
export async function textAI(
  kind: string,
  context: string,
  message: string,
  settings: AISettings,
  token?: string,
) {
  if (settings.provider === "offline")
    throw Error("Turn on Lernvane AI in Settings to use this tool.");
  const { text } = await requestCramlyAI({
    kind,
    context: context.slice(0, 60000),
    message: message.slice(0, 12000),
  }, token);
  return text as string;
}
export async function studyAI(
  notes: string,
  settings: AISettings,
  pro: boolean,
  difficulty = "standard",
  weakTopics: string[] = [],
  token?: string,
) {
  return priority<StudySet>(pro, () =>
    generateStudySet(notes.slice(0, 60000), {
      limit: pro ? 20 : 8,
      provider: settings.provider,
      difficulty,
      weakTopics: weakTopics.slice(0, 5).map((topic) => topic.slice(0, 200)),
      token,
    }),
  );
}
