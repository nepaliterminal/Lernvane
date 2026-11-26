import type { Card, State } from "./model";

export function blankSelection(text: string, start: number, end: number) {
  const selected = text.slice(start, end);
  const back = selected.trim();
  if (!back || /[\r\n]/.test(back)) return null;
  const from = start + selected.indexOf(back);
  const to = from + back.length;
  const before = text.slice(0, from).split("\n").pop() || "";
  const after = text.slice(to).split("\n", 1)[0];
  if (!before.trim() && !after.trim()) return null;
  return { front: (before + "____" + after).trim(), back };
}

export function addDraftCard(state: State, card: Card) {
  if (!card.front.trim() || !card.back.trim())
    return { state, error: "Enter both a question and an answer." };
  if (!state.subjects.some((s) => s.id === card.subject))
    return { state, error: "This subject no longer exists." };
  if (
    state.cards.some(
      (c) =>
        c.subject === card.subject &&
        c.front.trim() === card.front &&
        c.back.trim() === card.back,
    )
  )
    return { state, error: "This flashcard already exists in this subject." };
  return { state: { ...state, cards: [...state.cards, card] } };
}
