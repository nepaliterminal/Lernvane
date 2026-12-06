type StudioTool = "tutor" | "guide" | "summary" | "essay" | "practice";
type ChatTurn = { role: string; text: string };
const contextLimit = 60000;
const latestExchangeMinimumBudget = 2000;
const historyHeading = "\n\nRecent conversation:\n";

function tutorContext(note: string, weakContext: string, chat: ChatTurn[]) {
  const turns = chat.slice(-8);
  const lines: string[] = [];
  let latestStudent = turns.length - 1;
  while (latestStudent >= 0 && turns[latestStudent].role !== "You")
    latestStudent--;
  let reserved = 0;
  if (latestStudent >= 0) {
    const exchange = turns.slice(latestStudent, latestStudent + 2);
    const overhead = exchange.reduce(
      (length, { role }) => length + role.length + 2,
      historyHeading.length + exchange.length - 1,
    );
    const textLength = exchange.reduce((length, { text }) => length + text.length, 0);
    const budget = Math.min(
      textLength,
      Math.max(
        latestExchangeMinimumBudget,
        exchange[0].text.length,
        contextLimit - overhead - note.length,
      ),
    );
    let remaining = budget;
    for (const [offset, { role, text }] of exchange.entries()) {
      const space = offset === exchange.length - 1
        ? remaining
        : textLength > budget && text.length
          ? Math.max(1, Math.floor(budget * text.length / textLength))
          : text.length;
      lines[latestStudent + offset] = role + ": " + text.slice(text.length - space);
      remaining -= space;
    }
    reserved = overhead + budget;
  }
  const material = note.slice(0, contextLimit - reserved);
  const topics = weakContext.slice(0, contextLimit - reserved - material.length);
  let remaining = contextLimit - material.length - topics.length -
    (reserved || historyHeading.length);
  for (let index = turns.length - 1; index >= 0; index--) {
    if (lines[index] !== undefined) continue;
    const { role, text } = turns[index];
    const prefix = role + ": ";
    const space = remaining - prefix.length - Number(lines.length > 0);
    if (space <= 0) break;
    lines[index] = prefix + text.slice(-space);
    if (text.length >= space) break;
    remaining = space - text.length;
  }
  const conversation = lines.length
    ? historyHeading + lines.filter(Boolean).join("\n")
    : "";
  return material + topics + conversation;
}

export function studioRequest(
  tool: Exclude<StudioTool, "practice">,
  note: string,
  message: string,
  chat: ChatTurn[],
  hintMode: boolean,
  weakTopics: string[] = [],
) {
  const weakContext = weakTopics.length
    ? "\nStudent weak topics: " + weakTopics.join(", ")
    : "";
  switch (tool) {
    case "summary":
      return { kind: tool, context: note, message: "" };
    case "guide":
      return { kind: tool, context: note + weakContext, message: "" };
    case "essay":
      return { kind: tool, context: weakContext, message };
    case "tutor":
      return {
        kind: hintMode ? "tutor-hint" : tool,
        context: tutorContext(note, weakContext, chat),
        message,
      };
  }
}

export type { StudioTool };
