import type { Card } from "./model";

type Pair = Pick<Card, "id" | "front" | "back">;
function normalized(text: string) {
  const value = text
    // Unshape Arabic presentation forms, not case-sensitive units or exponents.
    .replace(/[\uFB50-\uFDFF\uFE70-\uFEFC]/gu, (form) => form.normalize("NFKC"))
    .normalize("NFC")
    .replace(/\r\n?/g, "\n")
    .replace(/\u00a0/g, " ")
    .trimEnd();
  return value.includes("\n") ? value : value.trimStart();
}

function shuffle<T>(items: T[], random: () => number) {
  const result = items.slice();
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export function makeMatchRound(cards: Pair[], random = Math.random) {
  const unique = new Map<string, Pair>();
  const fronts = new Map<string, number>();
  const backs = new Map<string, number>();
  for (const card of cards) {
    const front = normalized(card.front),
      back = normalized(card.back);
    const key = JSON.stringify([front, back]);
    if (!front || !back || unique.has(key)) continue;
    unique.set(key, card);
    fronts.set(front, (fronts.get(front) || 0) + 1);
    backs.set(back, (backs.get(back) || 0) + 1);
  }
  const eligible = [...unique.values()].filter(
    (card) =>
      fronts.get(normalized(card.front)) === 1 &&
      backs.get(normalized(card.back)) === 1,
  );
  const prompts = shuffle(eligible, random).slice(0, 4);
  return { prompts, answers: shuffle(prompts, random) };
}
