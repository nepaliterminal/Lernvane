import type { Mistake } from "./model";

export const roundLimit = 5;

export function pickRecallRound(items: Mistake[], random = Math.random) {
  const ids = items.filter((item) => !item.resolved).map((item) => item.id);
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  return ids.slice(0, roundLimit);
}
