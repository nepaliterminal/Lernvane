import { useEffect, useState } from "react";
import { resultKey, savedResults } from "./paidStudy.js";
import type { Quiz } from "./model";
import type { useCrams } from "./useCrams";

export type PaidOutput =
  | { kind: "tutor"; question: string; reply: string }
  | { kind: "quiz"; quiz: Quiz };
type Entry = { id: string; output: PaidOutput; paid: boolean; at: number };
export function paidResultsChanged() {
  window.dispatchEvent(new Event("cramly:paid-results"));
}

export default function PaidResults({
  uid,
  act,
  restoreQuiz,
}: {
  uid: string;
  act: ReturnType<typeof useCrams>["act"];
  restoreQuiz: (quiz: Quiz) => void;
}) {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [message, setMessage] = useState("");
  useEffect(() => {
    const load = () => setEntries(savedResults(localStorage, uid));
    load();
    window.addEventListener("storage", load);
    window.addEventListener("cramly:paid-results", load);
    return () => {
      window.removeEventListener("storage", load);
      window.removeEventListener("cramly:paid-results", load);
    };
  }, [uid]);
  if (!entries.length) return null;
  async function check(entry: Entry) {
    try {
      const { paid } = await act({
        action: "receipt",
        item: entry.output.kind,
        id: entry.id,
      });
      if (!paid) {
        setMessage(
          "No completed charge found. Refresh and check again if your request is still running.",
        );
        return;
      }
      localStorage.setItem(
        resultKey(uid, entry.id),
        JSON.stringify({ ...entry, paid: true }),
      );
      paidResultsChanged();
      setMessage("Purchase recovered.");
    } catch {
      setMessage("Could not check your receipt. Try again.");
    }
  }
  return (
    <section className="panel">
      <h2>Your paid study results</h2>
      <p>
        Saved on this device so you can return to a reply or quiz. Checking a
        receipt never spends crams.
      </p>
      {entries.map((entry) => (
        <details key={entry.id}>
          <summary>
            {entry.output.kind === "quiz"
              ? entry.output.quiz.title
              : entry.output.question.slice(0, 100)}
          </summary>
          {entry.paid ? (
            entry.output.kind === "tutor" ? (
              <p style={{ whiteSpace: "pre-wrap" }}>{entry.output.reply}</p>
            ) : (
              <button
                onClick={() => {
                  if (entry.output.kind === "quiz")
                    restoreQuiz(entry.output.quiz);
                }}
              >
                Open in Quizzes
              </button>
            )
          ) : (
            <button onClick={() => check(entry)}>Check receipt</button>
          )}
          <button
            onClick={() => {
              if (confirm("Remove this saved result from this device?")) {
                localStorage.removeItem(resultKey(uid, entry.id));
                paidResultsChanged();
              }
            }}
          >
            Remove saved result
          </button>
        </details>
      ))}
      <p role="status">{message}</p>
    </section>
  );
}
