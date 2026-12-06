type StudioTool = "tutor" | "guide" | "summary" | "essay" | "practice";
type ChatTurn = { role: string; text: string };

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
      const history = chat
        .slice(-8)
        .map((turn) => turn.role + ": " + turn.text.slice(0, 2000))
        .join("\n");
      const conversation = history ? "\n\nRecent conversation:\n" + history : "";
      const topics = weakContext.slice(0, 60000 - conversation.length);
      return {
        kind: hintMode ? "tutor-hint" : tool,
        context: note.slice(0, 60000 - topics.length - conversation.length) + topics + conversation,
        message,
      };
    }
  }
}

export type { StudioTool };
