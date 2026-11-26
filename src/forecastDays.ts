import type { Card } from "./model";
import { utcDay } from "./examCountdown.ts";

export function reviewForecast(
  cards: Pick<Card, "due" | "subject">[],
  subject: string,
  today: string,
) {
  const start = utcDay(today);
  const days = Array.from({ length: 7 }, (_, i) => ({
    date: new Date((start + i) * 86_400_000),
    count: 0,
  }));
  let overdue = 0;
  for (const card of cards) {
    if (subject !== "all" && card.subject !== subject) continue;
    const offset = utcDay(card.due) - start;
    if (offset < 0) overdue++;
    if (offset < days.length) days[Math.max(0, offset)].count++;
  }
  return { days, overdue };
}
