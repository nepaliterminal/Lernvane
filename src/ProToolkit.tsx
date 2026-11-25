import { ArrowUpRight, ChevronDown } from "lucide-react";
import type { State } from "./model";

export default function ProToolkit({
  state,
  open,
}: {
  state: State;
  open: (page: string) => void;
}) {
  const tools = [
    {
      page: "Notes",
      goal: "Study from a page",
      detail: state.notes.length
        ? "Open a note to scan a worksheet or read your text in Focus reader."
        : "Create a note, then scan a worksheet to make flashcards and a quiz.",
    },
    {
      page: "Flashcards",
      goal: "Test your recall",
      detail: state.cards.length
        ? "Try Written recall, or print a practice sheet with an optional answer key."
        : "Add a card to try Written recall or print your own practice sheet.",
    },
    {
      page: "Mistake bank",
      goal: "Retry what you missed",
      detail: state.mistakes.some((m) => !m.resolved)
        ? "Start a recall round with the mistakes you still want to practice."
        : "Add a learning moment to practice now. Missed quiz questions also appear here.",
    },
    {
      page: "Planner",
      goal: "Make time before an exam",
      detail:
        "Track subject exam dates, plan revision sessions, or export upcoming work to your calendar.",
    },
  ];
  return (
    <details className="pro-report pro-toolkit">
      <summary>
        <span>
          Explore your Pro tools
          <small>Find the right workspace for what you want to do.</small>
        </span>
        <ChevronDown size={18} aria-hidden="true" />
      </summary>
      <div className="pro-toolkit-grid">
        {tools.map(({ page, goal, detail }) => (
          <div key={page}>
            <h3>{goal}</h3>
            <p>{detail}</p>
            <button onClick={() => open(page)}>
              Open {page}
              <ArrowUpRight size={14} aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>
    </details>
  );
}
