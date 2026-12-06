type StudioTool = "tutor" | "guide" | "summary" | "essay" | "practice";
type ChatTurn = { role: string; text: string };
const contextLimit = 60000;
const historyHeading = "\n\nRecent conversation:\n";

function recentConversation(chat: ChatTurn[]) {
  const lines: string[] = [];
  let remaining = contextLimit - historyHeading.length;
  for (const { role, text } of chat.slice(-8).reverse()) {
    const prefix = role + ": ";
    const space = remaining - prefix.length - Number(lines.length > 0);
    if (space <= 0) break;
    lines.unshift(prefix + text.slice(-space));
    if (text.length >= space) break;
    remaining = space - text.length;
  }
  return lines.length ? historyHeading + lines.join("\n") : "";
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
    case "tutor": {
      const conversation = recentConversation(chat);
      const topics = weakContext.slice(0, contextLimit - conversation.length);
      return {
        kind: hintMode ? "tutor-hint" : tool,
        context:
          note.slice(0, contextLimit - topics.length - conversation.length) +
          topics +
          conversation,
        message,
      };
    }
  }
}

export type { StudioTool };
