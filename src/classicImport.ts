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
    if (item.subject !== subject || /^(classic:|classic-quiz-)/.test(item.id))
      continue;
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
  const offsets = new Map(Object.entries(state.classicCardOffsets ?? {}));
  const offsetKey = (deck: ClassicDeck) =>
    JSON.stringify([subject.id, deck.id]);
  const startIndex = (deck: ClassicDeck) => {
    const n = offsets.get(offsetKey(deck)) ?? 0;
    return Number.isSafeInteger(n) &&
      n >= 0 &&
      n <= (deck.flashcards?.length ?? 0)
      ? n
      : 0;
  };
  // Reserve legacy matches from prior imports before checking newly added decks.
  for (const deck of decks) {
    const start = startIndex(deck);
    for (let i = 0; i < start; i++) {
      if (!cardIds.has(`classic:${deck.id}:card:${i}`))
        hasOldCard(cardKey(deck.flashcards![i]));
    }
  }
  let advanced = false;
  for (const deck of decks) {
    const previous = startIndex(deck);
    let offset = previous;
    (deck.flashcards ?? []).forEach((card, index) => {
      if (index < offset) return;
      const id = `classic:${deck.id}:card:${index}`;
      const exists = cardIds.has(id) || hasOldCard(cardKey(card));
      if (exists) {
        if (index === offset) offset++;
        return;
      }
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
      if (index === offset) offset++;
    });
    if (offset !== previous) {
      advanced = true;
      offsets.set(offsetKey(deck), offset);
    }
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
    state:
      changed || advanced
        ? {
            ...state,
            classicCardOffsets: Object.fromEntries(offsets),
            cards: [...state.cards, ...cards],
            quizzes: [...state.quizzes, ...quizzes],
          }
        : state,
    message: deferred
      ? `${message} Free card limit: ${deferred} still in Classic. Make room and import again.`
      : message,
  };
}
