type StudioTool = "tutor" | "guide" | "summary" | "essay" | "practice";
type ChatTurn = { role: string; text: string };
const contextLimit = 60000;
const historyHeading = "\n\nRecent conversation:\n";

function tutorContext(note: string, weakContext: string, chat: ChatTurn[]) {
  const turns = chat.slice(-8);
  const lines: string[] = [];
  let latestStudent = turns.length - 1;
  while (latestStudent >= 0 && turns[latestStudent].role !== "You")
    latestStudent--;
  let reserved = 0;
  if (latestStudent >= 0) {
    const { role, text } = turns[latestStudent];
    lines[latestStudent] = role + ": " + text;
    reserved = historyHeading.length + lines[latestStudent].length;
  }
  const material = note.slice(0, contextLimit - reserved);
  const topics = weakContext.slice(0, contextLimit - reserved - material.length);
  let remaining = contextLimit - material.length - topics.length -
    (reserved || historyHeading.length);
  for (let index = turns.length - 1; index >= 0; index--) {
    if (index === latestStudent) continue;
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
