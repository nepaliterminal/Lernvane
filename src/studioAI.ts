type StudioTool = "tutor" | "guide" | "summary" | "essay" | "practice";
type ChatTurn = { role: string; text: string };

export function studioRequest(
  tool: Exclude<StudioTool, "practice">,
  note: string,
  message: string,
  chat: ChatTurn[],
  hintMode: boolean,
) {
  switch (tool) {
    case "summary":
    case "guide":
      return { kind: tool, context: note, message: "" };
    case "essay":
      return { kind: tool, context: "", message };
    case "tutor": {
      const history = chat
        .slice(-8)
        .map((turn) => turn.role + ": " + turn.text.slice(0, 2000))
        .join("\n");
      const conversation = history ? "\n\nRecent conversation:\n" + history : "";
      return {
        kind: hintMode ? "tutor-hint" : tool,
        context: note.slice(0, 60000 - conversation.length) + conversation,
        message,
      };
    }
  }
}

export type { StudioTool };
