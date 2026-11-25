import type { Card, Quiz, State } from "./model";

type ClassicDeck = {
  id: string;
  title: string;
  flashcards?: { front: string; back: string }[];
  quiz?: {
    question: string;
    choices: string[];
    answerIndex: number;
    explanation?: string;
  }[];
};

function cardKey({ front, back }: Pick<Card, "front" | "back">) {
  return JSON.stringify([front, back]);
}
function quizKey({ title, questions }: Pick<Quiz, "title" | "questions">) {
  return JSON.stringify([
    title,
    questions.map((q) => [
      q.prompt,
      q.options,
      q.answer,
      q.explanation || "",
      q.topic,
    ]),
  ]);
}

// Older imports used random IDs. Match each identical existing row at most once.
function oldMatches<T extends { id: string; subject: string }>(
  items: T[],
  subject: string,
  signature: (item: T) => string,
) {
  const counts = new Map<string, number>();
  for (const item of items) {
    if (item.subject !== subject || /^(classic:|classic-quiz-)/.test(item.id)) continue;
    const key = signature(item);
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  return (key: string) => {
    const count = counts.get(key) || 0;
    if (count) counts.set(key, count - 1);
    return count > 0;
  };
}

export function importClassicDecks(
  state: State,
  decks: ClassicDeck[],
  pro: boolean,
  date: string,
) {
  const subject = state.subjects[0];
  if (!subject) return { state, message: "Create a subject first." };
  const cardIds = new Set(state.cards.map((c) => c.id));
  const quizIds = new Set(state.quizzes.map((q) => q.id));
  const hasOldCard = oldMatches(state.cards, subject.id, cardKey);
  const hasOldQuiz = oldMatches(state.quizzes, subject.id, quizKey);
  const cards: Card[] = [];
  const quizzes: Quiz[] = [];
  let deferred = 0;
  for (const deck of decks) {
    (deck.flashcards ?? []).forEach((card, index) => {
      const id = `classic:${deck.id}:card:${index}`;
      if (cardIds.has(id) || hasOldCard(cardKey(card))) return;
      cardIds.add(id);
      if (!pro && state.cards.length + cards.length >= 100) {
        deferred++;
        return;
      }
      cards.push({
        id,
        subject: subject.id,
        front: card.front,
        back: card.back,
        due: date,
        interval: 0,
        reviews: 0,
      });
    });
    const id = `classic-quiz-${deck.id}`;
    if (!deck.quiz?.length || quizIds.has(id)) continue;
    const quiz = {
      id,
      subject: subject.id,
      title: deck.title || "Imported study set",
      questions: deck.quiz.map((q, index) => ({
        id: `${id}:${index}`,
        prompt: q.question,
        options: q.choices,
        answer: q.answerIndex,
        explanation: q.explanation || "",
        topic: deck.title || "Imported",
      })),
    };
    if (!hasOldQuiz(quizKey(quiz))) quizzes.push(quiz);
    quizIds.add(id);
  }
  const changed = cards.length > 0 || quizzes.length > 0;
  const message = changed
    ? `Added ${cards.length} ${cards.length === 1 ? "card" : "cards"} and ${quizzes.length} ${quizzes.length === 1 ? "quiz" : "quizzes"} to ${subject.name}.`
    : "No new cards or quizzes added.";
  return {
    state: changed
      ? {
          ...state,
          cards: [...state.cards, ...cards],
          quizzes: [...state.quizzes, ...quizzes],
        }
      : state,
    message: deferred
      ? `${message} Free card limit: ${deferred} still in Classic. Make room and import again.`
      : message,
  };
}
