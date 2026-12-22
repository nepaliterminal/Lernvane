import AnswerMarkdown from "../../AnswerMarkdown";
import { useEffect, useMemo, useState } from "react";
import type { MaxToolProps } from "../../maxTools";
import { readStudyFile } from "../../studyFile";
import { today, uid } from "../../model";
import {
  formatTeacherWorksheet,
  parseTeacherWorksheet,
  replacementRequest,
  splitWorksheet,
  teacherLimits,
  worksheetRequest,
  type TeacherWorksheet,
} from "./worksheet";

type TeacherSessionDraft = {
  source: string;
  count: number;
  output: string;
  structured: TeacherWorksheet | null;
  saved: boolean;
  saveSubject: string;
};
const teacherDrafts = new Map<string, TeacherSessionDraft>();

type Props = Pick<
  MaxToolProps,
  "settings" | "runAI" | "go" | "s" | "set" | "subject"
>;
export default function Teacher({
  settings,
  runAI,
  go,
  s,
  set,
  subject,
}: Props) {
  const initial = teacherDrafts.get(subject);
  const [source, setSource] = useState(initial?.source ?? "");
  const [count, setCount] = useState(initial?.count ?? 6);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [output, setOutput] = useState(initial?.output ?? "");
  const [structured, setStructured] = useState<TeacherWorksheet | null>(
    initial?.structured ?? null,
  );
  const [saved, setSaved] = useState(initial?.saved ?? false);
  const [saveSubject, setSaveSubject] = useState(initial?.saveSubject ?? subject);
  useEffect(() => {
    teacherDrafts.set(subject, {
      source,
      count,
      output,
      structured,
      saved,
      saveSubject,
    });
  }, [subject, source, count, output, structured, saved, saveSubject]);
  const cloud = settings.provider !== "offline";
  async function upload(file?: File) {
    if (!file) return;
    setBusy("Reading test…");
    setError("");
    try {
      const text = (await readStudyFile(file, teacherLimits)).trim();
      if (!text) throw Error("This file is empty. Choose a different test.");
      setSource(text);
      setOutput("");
      setSaved(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not read this test.");
    } finally {
      setBusy("");
    }
  }
  async function generate() {
    setBusy("Writing practice…");
    setError("");
    setStructured(null);
    setOutput("");
    try {
      let accepted: TeacherWorksheet | null = null;
      const firstText = await runAI(
        "teacher-practice",
        source.trim(),
        worksheetRequest(count),
      );
      const first = parseTeacherWorksheet(firstText, count);
      let lastErrors: string[] = [];
      if ("worksheet" in first) {
        accepted = first.worksheet;
      } else {
        lastErrors = first.errors;
        if (first.partial && first.partial.invalid.length < count) {
          // Replace only the invalid question(s) instead of discarding valid work.
          setBusy(
            `Replacing ${first.partial.invalid.length} question${first.partial.invalid.length === 1 ? "" : "s"}…`,
          );
          const patchText = await runAI(
            "teacher-practice",
            source.trim(),
            replacementRequest(first.partial.invalid, first.errors),
          );
          const patch = parseTeacherWorksheet(
            patchText,
            first.partial.invalid.length,
          );
          if ("worksheet" in patch) {
            const byId = new Map(first.partial.valid.map((q) => [q.id, q]));
            first.partial.invalid.forEach((oldQ, idx) => {
              const replacement = patch.worksheet.questions[idx];
              if (replacement) byId.set(oldQ.id, { ...replacement, id: oldQ.id });
            });
            const merged = Array.from({ length: count }, (_, i) => byId.get(i + 1)).filter(
              (q): q is NonNullable<typeof q> => Boolean(q),
            );
            if (merged.length === count) {
              const formatted = formatTeacherWorksheet(first.partial.style, merged);
              accepted = { style: first.partial.style, questions: merged, ...formatted };
            }
          } else {
            lastErrors = patch.errors;
          }
        } else {
          setBusy("Checking math & retrying…");
          const retryText = await runAI(
            "teacher-practice",
            source.trim(),
            worksheetRequest(count, first.errors),
          );
          const retry = parseTeacherWorksheet(retryText, count);
          if ("worksheet" in retry) accepted = retry.worksheet;
          else lastErrors = retry.errors;
        }
      }
      if (!accepted) {
        throw Error(
          "Could not verify the requested practice set (" +
            (lastErrors[0] || "validation failed") +
            "). Please try again.",
        );
      }
      setStructured(accepted);
      setOutput(accepted.markdown);
      setSaved(false);
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Could not generate practice. Try again.",
      );
    } finally {
      setBusy("");
    }
  }
  const sheet = useMemo(
    () =>
      structured
        ? { paper: structured.paper, key: structured.key }
        : splitWorksheet(output),
    [output, structured],
  );
  return (
    <div className="mock-stack">
      <div>
        <span className="eyebrow">Teacher mode</span>
        <h3>Practice the way your teacher asks</h3>
        <p>
          Use a past test as a style sample. Get new questions with similar
          wording, difficulty and formats, plus a separate answer key.
        </p>
      </div>
      <label className="field">
        Upload a past test
        <input
          type="file"
          accept=".pdf,.txt,.md"
          disabled={!!busy}
          onChange={(e) => {
            const file = e.currentTarget.files?.[0];
            e.currentTarget.value = "";
            void upload(file);
          }}
        />
        <small>
          Text files, Markdown or selectable-text PDFs · 10 MB max · up to 40
          PDF pages
        </small>
      </label>
      <label className="field">
        Review or paste the test text
        <textarea
          rows={6}
          maxLength={teacherLimits.characters}
          value={source}
          disabled={!!busy}
          onChange={(e) => {
            setSource(e.target.value);
            setStructured(null);
            setOutput("");
            setSaved(false);
          }}
          placeholder="Paste a few representative questions, including their format or marks."
        />
      </label>
      {cloud ? (
        <p className="small muted">
          Remove names and personal details. Generating practice sends this
          reviewed text to an external AI service.
        </p>
      ) : (
        <div className="notice">
          Turn on Lernvane AI to use teacher mode.{" "}
          <button onClick={() => go("Settings")}>Open settings</button>
        </div>
      )}
      <div className="mock-controls">
        <label className="field">
          Questions
          <select
            value={count}
            disabled={!!busy}
            onChange={(e) => setCount(Number(e.target.value))}
          >
            {[3, 6, 10].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        <button
          className="primary"
          disabled={!cloud || !!busy || !source.trim()}
          onClick={generate}
        >
          Generate practice
        </button>
      </div>
      {busy && <p role="status">{busy}</p>}
      {error && <p role="alert">{error}</p>}
      {output && (
        <section
          className="mock-sheet mock-stack"
          aria-label="Generated practice"
        >
          <div>
            <span className="eyebrow">Practice paper</span>
            <h3>
              Your teacher-style practice
              {structured ? ` · ${structured.questions.length} questions` : ""}
            </h3>
          </div>
          {sheet.key ? (
            <>
              <AnswerMarkdown>{sheet.paper}</AnswerMarkdown>
              <details key={output} className="mock-review">
                <summary>Show answer key</summary>
                <AnswerMarkdown>{sheet.key}</AnswerMarkdown>
              </details>
            </>
          ) : (
            <details key={output} className="mock-review">
              <summary>Show full worksheet (may include answers)</summary>
              <AnswerMarkdown>{sheet.paper}</AnswerMarkdown>
            </details>
          )}
          <p className="small muted">
            AI-generated practice. Check solutions against your class materials.
          </p>
          {s.subjects.length > 0 && (
            <div className="mock-controls">
              <label className="field">
                Save to subject
                <select
                  value={saveSubject}
                  onChange={(e) => setSaveSubject(e.target.value)}
                  disabled={saved}
                >
                  <option value="all">Choose subject</option>
                  {s.subjects.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name}
                    </option>
                  ))}
                </select>
              </label>
              <button
                disabled={
                  saved || !s.subjects.some((v) => v.id === saveSubject)
                }
                onClick={() => {
                  const guide = {
                    id: uid(),
                    title: "Teacher-style practice",
                    subject: saveSubject,
                    body: output,
                    updated: today(),
                  };
                  set((old) => ({ ...old, guides: [...old.guides, guide] }));
                  setSaved(true);
                }}
              >
                {saved
                  ? "Saved to study guides"
                  : "Save practice to study guides"}
              </button>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
