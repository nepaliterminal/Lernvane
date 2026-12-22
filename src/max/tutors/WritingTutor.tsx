import { useState } from "react";
import AnswerMarkdown from "../../AnswerMarkdown";
import { defaultRubric, gradeEssay, homework, type TutorAI } from "./requests";

export default function WritingTutor({
  kind,
  ai,
}: {
  kind: "homework" | "essay";
  ai: TutorAI;
}) {
  const essay = kind === "essay";
  const [source, setSource] = useState("");
  const [detail, setDetail] = useState(essay ? defaultRubric : "");
  const [answer, setAnswer] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      onSubmit={async (event) => {
        event.preventDefault();
        if (busy) return;
        setBusy(true);
        setError("");
        setAnswer("");
        try {
          setAnswer(
            await (essay
              ? gradeEssay(ai, source, detail)
              : homework(ai, source, detail)),
          );
        } catch (e) {
          setError(
            e instanceof Error
              ? e.message
              : "The tutor could not finish. Try again.",
          );
        } finally {
          setBusy(false);
        }
      }}
    >
      <h3>{essay ? "Grade a draft" : "Work through a problem"}</h3>
      <p>
        {essay
          ? "Use the sample rubric or paste your teacher’s. See how each criterion scores and how to revise specific passages."
          : "Start with the full question. If you’re stuck, include your last step so the tutor can pick up there."}
      </p>
      <label className="field">
        {essay ? "Essay draft" : "Homework problem"}
        <textarea
          required
          maxLength={40000}
          rows={essay ? 8 : 4}
          value={source}
          disabled={busy}
          onChange={(e) => setSource(e.target.value)}
        />
      </label>
      <label className="field">
        {essay ? "Grading rubric" : "Your work so far (optional)"}
        <textarea
          required={essay}
          maxLength={10000}
          rows={essay ? 5 : 3}
          value={detail}
          disabled={busy}
          onChange={(e) => setDetail(e.target.value)}
        />
      </label>
      <div className="row wrap">
        <button
          className="primary"
          disabled={busy || !source.trim() || (essay && !detail.trim())}
        >
          {busy ? "Working…" : essay ? "Grade my draft" : "Show the steps"}
        </button>
        {(source || answer || error || detail !== (essay ? defaultRubric : "")) && (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setSource("");
              setDetail(essay ? defaultRubric : "");
              setAnswer("");
              setError("");
            }}
          >
            Clear draft
          </button>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      {answer && (
        <section
          className="answer-block"
          aria-label={essay ? "Practice grade" : "Worked solution"}
        >
          <h4>
            {essay
              ? "Practice grade · not an official mark"
              : "Worked solution"}
          </h4>
          <AnswerMarkdown>{answer}</AnswerMarkdown>
        </section>
      )}
    </form>
  );
}
