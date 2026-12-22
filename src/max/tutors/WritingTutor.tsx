import { useEffect, useMemo, useState } from "react";
import AnswerMarkdown from "../../AnswerMarkdown";
import { defaultRubric, gradeEssay, homework, type TutorAI } from "./requests";

type TutorDraft = {
  source: string;
  detail: string;
  answer: string;
};
const tutorDrafts = new Map<string, TutorDraft>();

type RubricCriterion = {
  criterion: string;
  score: string;
  evidence: string;
  feedback: string;
};
type RubricRevision = {
  criterion: string;
  original: string;
  rewrite: string;
  why: string;
};
type StructuredRubric = {
  summary: string;
  total?: string;
  criteria: RubricCriterion[];
  revisions: RubricRevision[];
};

function parseEssayRubric(raw: string): StructuredRubric | null {
  const trimmed = raw.trim();
  const stripped = trimmed.replace(/^```(?:json)?\s*([\s\S]*?)\s*```$/i, "$1");
  let data: any;
  try {
    data = JSON.parse(stripped);
  } catch {
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start < 0 || end <= start) return null;
    try {
      data = JSON.parse(trimmed.slice(start, end + 1));
    } catch {
      return null;
    }
  }
  if (!Array.isArray(data?.criteria) || !data.criteria.length) return null;
  const criteria: RubricCriterion[] = data.criteria
    .filter((c: any) => c && typeof c.criterion === "string")
    .map((c: any) => ({
      criterion: String(c.criterion).trim(),
      score: String(c.score ?? "").trim(),
      evidence: String(c.evidence ?? "").trim(),
      feedback: String(c.feedback ?? "").trim(),
    }));
  if (!criteria.length) return null;
  const revisions: RubricRevision[] = Array.isArray(data.revisions)
    ? data.revisions
        .filter((r: any) => r && (r.original || r.rewrite))
        .map((r: any) => ({
          criterion: String(r.criterion ?? "").trim(),
          original: String(r.original ?? "").trim(),
          rewrite: String(r.rewrite ?? "").trim(),
          why: String(r.why ?? "").trim(),
        }))
    : [];
  return {
    summary: typeof data.summary === "string" ? data.summary.trim() : "",
    total: typeof data.total === "string" && data.total.trim() ? data.total.trim() : undefined,
    criteria,
    revisions,
  };
}

export default function WritingTutor({
  kind,
  ai,
}: {
  kind: "homework" | "essay";
  ai: TutorAI;
}) {
  const essay = kind === "essay";
  const saved = tutorDrafts.get(kind);
  const [source, setSource] = useState(saved?.source ?? "");
  const [detail, setDetail] = useState(
    saved?.detail ?? (essay ? defaultRubric : ""),
  );
  const [answer, setAnswer] = useState(saved?.answer ?? "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    tutorDrafts.set(kind, { source, detail, answer });
  }, [kind, source, detail, answer]);

  const rubric = useMemo(
    () => (essay && answer ? parseEssayRubric(answer) : null),
    [essay, answer],
  );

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
          {rubric ? (
            <div className="rubric-report">
              {rubric.summary && <p>{rubric.summary}</p>}
              {rubric.total && (
                <p className="rubric-total">
                  <strong>Total:</strong> {rubric.total}
                </p>
              )}
              <div className="rubric-cards">
                {rubric.criteria.map((c, idx) => (
                  <article className="rubric-card" key={idx}>
                    <header className="rubric-card-head">
                      <strong>{c.criterion}</strong>
                      {c.score && <span className="tag sage">{c.score}</span>}
                    </header>
                    {c.evidence && (
                      <blockquote className="rubric-evidence">
                        {c.evidence}
                      </blockquote>
                    )}
                    {c.feedback && <p className="rubric-feedback">{c.feedback}</p>}
                  </article>
                ))}
              </div>
              {rubric.revisions.length > 0 && (
                <div className="rubric-revisions">
                  <h5>Suggested revisions</h5>
                  {rubric.revisions.map((r, idx) => (
                    <article className="rubric-card" key={idx}>
                      {r.criterion && <span className="tag peach">{r.criterion}</span>}
                      {r.original && (
                        <p className="small muted">
                          <strong>Original:</strong> {r.original}
                        </p>
                      )}
                      {r.rewrite && (
                        <p>
                          <strong>Suggested rewrite:</strong> {r.rewrite}
                        </p>
                      )}
                      {r.why && <p className="small muted">{r.why}</p>}
                    </article>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <AnswerMarkdown>{answer}</AnswerMarkdown>
          )}
        </section>
      )}
    </form>
  );
}
