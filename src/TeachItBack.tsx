import { useState } from "react";
import { ArrowRight, BookOpen, Pencil, Sparkles } from "lucide-react";
import AnswerMarkdown from "./AnswerMarkdown";

type Props = {
  topic: string;
  context: () => string;
  runAI: (kind: string, context: string, message: string) => Promise<string>;
  unavailable: boolean;
  editCurriculum: () => void;
};

export default function TeachItBack({
  topic,
  context,
  runAI,
  unavailable,
  editCurriculum,
}: Props) {
  const [draft, setDraft] = useState("");
  const [feedback, setFeedback] = useState("");
  const [reviewed, setReviewed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit() {
    if (!topic || busy || unavailable || !draft.trim()) return;
    setBusy(true);
    setError("");
    try {
      setFeedback(await runAI("teach-it-back", context(), draft.trim()));
      setReviewed(true);
    } catch (e) {
      setError((e as Error).message || "Could not get feedback. Please retry.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="teach-back">
      <div className="teach-back-brief">
        <span className="teach-back-icon">
          <BookOpen size={20} />
        </span>
        <div>
          <p className="eyebrow">This week’s focus</p>
          <h3>{topic || "Set this week’s topic"}</h3>
          <p>
            {topic
              ? "Explain it like you’re teaching a classmate. The coach will point out what’s accurate, what to fix, and what to explain next."
              : "Add a topic override or map a lesson to this week before you teach it back."}
          </p>
        </div>
      </div>
      {!topic ? (
        <button type="button" onClick={editCurriculum}>
          Update this week <ArrowRight size={15} />
        </button>
      ) : (
        <>
          <div aria-live="polite">
            {feedback && (
              <article className="teach-back-feedback">
                <h4>
                  <Sparkles size={16} />{" "}
                  {reviewed ? "Coach feedback" : "Previous feedback"}
                </h4>
                <AnswerMarkdown>{feedback}</AnswerMarkdown>
              </article>
            )}
          </div>
          {reviewed ? (
            <button type="button" onClick={() => setReviewed(false)}>
              <Pencil size={15} /> Revise and resend
            </button>
          ) : (
            <form
              className="curriculum-composer teach-back-composer"
              onSubmit={(e) => {
                e.preventDefault();
                void submit();
              }}
              aria-busy={busy}
            >
              <label htmlFor="teach-back-explanation">Your explanation</label>
              <textarea
                id="teach-back-explanation"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                maxLength={12000}
                rows={6}
                placeholder="Here’s how I’d explain it…"
                autoFocus={!!feedback}
                disabled={busy}
              />
              <div>
                <span className="small muted">
                  Try a key idea, why it works, and an example.
                </span>
                <button
                  className="primary"
                  disabled={busy || unavailable || !draft.trim()}
                >
                  <Sparkles size={15} />{" "}
                  {feedback ? "Send revision" : "Get feedback"}
                </button>
              </div>
            </form>
          )}
          {busy && <p role="status">Reviewing your explanation…</p>}
          {error && (
            <p className="curriculum-error" role="alert">
              {error} Your draft is still here.
            </p>
          )}
        </>
      )}
    </div>
  );
}
