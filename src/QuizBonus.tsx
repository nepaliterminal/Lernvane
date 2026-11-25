import { useState } from "react";
import type { useCrams } from "./useCrams";
import { REWARDS } from "./cramCatalog.js";

export default function QuizBonus({
  id,
  act,
}: {
  id: string;
  act: ReturnType<typeof useCrams>["act"];
}) {
  const [question, setQuestion] = useState<{
    prompt: string;
    token: string;
  } | null>(null);
  const [answer, setAnswer] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [done, setDone] = useState(false);
  async function submit() {
    setBusy(true);
    try {
      const { bonus } = await act(
        question
          ? {
              action: "quiz-finished",
              id,
              token: question.token,
              answer: Number(answer),
            }
          : { action: "quiz-start", id },
      );
      setQuestion(null);
      setAnswer("");
      if (bonus.status === "question") {
        setQuestion(bonus);
        setMessage("");
      } else if (bonus.status === "incorrect") {
        setMessage("Not quite. Try another bonus question.");
      } else {
        setDone(true);
        setMessage(
          bonus.status === "earned"
            ? `You earned ${bonus.earned} crams!`
            : "You’ve already earned this quiz bonus or reached today’s limit.",
        );
      }
    } catch (e) {
      setQuestion(null);
      setMessage(
        e instanceof Error ? e.message : "Could not check this quiz bonus.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      {question && (
        <label>
          {question.prompt}
          <input
            required
            type="number"
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
          />
        </label>
      )}
      {!done && (
        <button disabled={busy}>
          {question
            ? "Check answer"
            : `Try a bonus question for ${REWARDS.quiz} crams`}
        </button>
      )}
      <p role="status">{message}</p>
    </form>
  );
}
