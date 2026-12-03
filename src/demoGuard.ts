import type { Card, State } from "./model.ts";

export const demoReadOnlyMessage =
  "The demo is view-only. Create a free account to add or edit your own subjects, notes and study material.";

// Practice progress (quiz attempts, card reviews, focus time, theme) may change in the demo;
// the sample material itself may not.
const practiceKeys = new Set<keyof State>([
  "attempts",
  "mistakes",
  "sessions",
  "focusTimer",
  "pendingFocusReward",
  "theme",
  "libraryUnit",
  "classicCardOffsets",
  "mockExam",
]);

const sameCardContent = (old: Card[], next: Card[]) =>
  old.length === next.length &&
  old.every(
    (card, index) =>
      card.id === next[index].id &&
      card.subject === next[index].subject &&
      card.front === next[index].front &&
      card.back === next[index].back,
  );

export function demoEditsMaterial(old: State, next: State) {
  const keys = new Set([...Object.keys(old), ...Object.keys(next)] as (keyof State)[]);
  for (const key of keys) {
    if (practiceKeys.has(key) || old[key] === next[key]) continue;
    if (key === "cards" && sameCardContent(old.cards, next.cards)) continue;
    return true;
  }
  return false;
}
