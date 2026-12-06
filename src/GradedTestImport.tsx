import { useEffect, useRef, useState } from "react";
import { Camera, ClipboardCheck, Layers, Sparkles, Target } from "lucide-react";
import { currentCurriculumUnits, type CurriculumProfile } from "./curriculum";
import { readCurriculumScreenshot } from "./curriculum-screenshot";
import {
  aiPracticeNotes,
  gradedMistakes,
  mistakeCards,
  parseGradedTest,
  practiceQuiz,
  suggestUnit,
  type GradedItem,
} from "./gradedTest";
import type { Card, Mistake, Quiz, Subject } from "./model";
import { today, uid } from "./model";
import { studyUnits } from "./study-library/units";
import "./graded-test.css";

// ELA library questions refer to a reading passage a quiz cannot show.
const practiceUnits = studyUnits.filter((u) => u.subject !== "ELA");

type Row = GradedItem & { key: string; include: boolean; unit: string };

export default function GradedTestImport({
  subjects,
  defaultSubject,
  curriculum,
  aiOn,
  file,
  addQuiz,
  addCards,
  aiPractice,
}: {
  subjects: Subject[];
  defaultSubject: string;
  curriculum?: CurriculumProfile;
  aiOn: boolean;
  file: (mistakes: Mistake[]) => number;
  addQuiz: (quiz: Quiz) => void;
  addCards: (cards: Card[]) => boolean;
  aiPractice: (
    notes: string,
    subject: string,
    title: string,
  ) => Promise<boolean>;
}) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState<string | null>(null);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [title, setTitle] = useState("");
  const [score, setScore] = useState("");
  const [subject, setSubject] = useState(defaultSubject);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [scanning, setScanning] = useState(false);
  const [filed, setFiled] = useState<{
    mistakes: Mistake[];
    test: string;
    added: number;
  } | null>(null);
  const [practiced, setPracticed] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const camera = useRef<HTMLInputElement>(null);
  const library = useRef<HTMLInputElement>(null);
  const controller = useRef<AbortController>();
  useEffect(() => () => controller.current?.abort(), []);
  useEffect(() => {
    if (!subjects.some((s) => s.id === subject))
      setSubject(
        subjects.find((s) => s.id === defaultSubject)?.id ??
          subjects[0]?.id ??
          "",
      );
  }, [subjects, subject, defaultSubject]);

  const units = curriculum?.units ?? [];
  const currentUnit = curriculum
    ? (currentCurriculumUnits(curriculum, today())[0]?.id ?? "")
    : "";
  const unitTitle = (id: string) => units.find((u) => u.id === id)?.title ?? "";

  function reset() {
    controller.current?.abort();
    setText(null);
    setRows(null);
    setFiled(null);
    setPracticed([]);
    setError("");
    setStatus("");
    setTitle("");
    setScore("");
  }

  async function read(input: HTMLInputElement) {
    const photo = input.files?.[0];
    input.value = "";
    if (!photo) return;
    const active = new AbortController();
    controller.current = active;
    setScanning(true);
    setError("");
    setStatus("Preparing the test reader…");
    try {
      const result = await readCurriculumScreenshot(
        photo,
        active.signal,
        setStatus,
        "test photo",
      );
      if (!active.signal.aborted) {
        setText(result);
        setStatus("");
      }
    } catch (e) {
      if (!active.signal.aborted) {
        setError(
          e instanceof Error
            ? e.message
            : "Could not read this photo. Try a clearer JPEG or PNG.",
        );
        setStatus("");
      }
    } finally {
      if (controller.current === active) {
        controller.current = undefined;
        setScanning(false);
      }
    }
  }

  function findMistakes() {
    const test = parseGradedTest(text ?? "");
    if (!test.items.length) {
      setError(
        "No numbered questions found. Make sure each question starts with its number (1., 2), Q3…), then try again.",
      );
      return;
    }
    setError("");
    const marked = test.items.some((i) => i.wrong !== null);
    setTitle(test.title || "Graded test " + today());
    setScore(test.score ? `${test.score.earned}/${test.score.total}` : "");
    setRows(
      test.items.map((item, i) => ({
        ...item,
        key: i + "-" + item.number,
        include: marked ? item.wrong === true : false,
        unit: suggestUnit(
          [item.prompt, item.correctAnswer, ...item.options].join(" "),
          units,
          currentUnit,
        ),
      })),
    );
  }

  const chosen = rows?.filter((r) => r.include) ?? [];
  const missing = chosen.filter(
    (r) => !r.prompt.trim() || !r.correctAnswer.trim(),
  );
  const edit = (key: string, patch: Partial<Row>) =>
    setRows(
      (old) => old && old.map((r) => (r.key === key ? { ...r, ...patch } : r)),
    );

  function save() {
    const test = title.trim() || "a graded test";
    const mistakes = gradedMistakes(
      chosen.map((r) => ({
        ...r,
        prompt: r.prompt.trim(),
        correctAnswer: r.correctAnswer.trim(),
        unit: unitTitle(r.unit),
      })),
      subject,
      test,
      uid,
    );
    const added = file(mistakes);
    setFiled({ mistakes, test, added });
    setRows(null);
    setText(null);
  }

  const quiz = filed
    ? practiceQuiz(filed.mistakes, practiceUnits, filed.test, uid)
    : null;
  const byUnit = filed
    ? Object.entries(
        filed.mistakes.reduce<Record<string, number>>((n, m) => {
          const key = m.unit || "No unit";
          n[key] = (n[key] ?? 0) + 1;
          return n;
        }, {}),
      )
    : [];

  return (
    <section className="graded-test" aria-labelledby="graded-test-title">
      <div className="graded-test-head">
        <span className="graded-test-icon">
          <ClipboardCheck size={20} aria-hidden="true" />
        </span>
        <div>
          <h2 id="graded-test-title">Got a test back?</h2>
          <p>
            Snap your graded test. Lernvane finds what you missed, files it
            under the right curriculum unit and builds practice for exactly
            those skills.
          </p>
        </div>
        <button
          aria-expanded={open}
          disabled={!subjects.length}
          onClick={() => {
            reset();
            setOpen(!open);
          }}
        >
          <Camera size={16} aria-hidden="true" />{" "}
          {open ? "Close" : "Import a graded test"}
        </button>
      </div>
      {!subjects.length && (
        <p className="small muted">Create a subject first to import a test.</p>
      )}
      {open && !rows && !filed && (
        <div className="graded-test-body">
          <ol className="graded-test-steps">
            <li>
              Photograph one page. Printed questions read best; your photo stays
              on this device.
            </li>
            <li>
              Check the text. Add “Answer:” and “Correct:” lines where the
              teacher’s handwriting was missed.
            </li>
            <li>Confirm what you got wrong and file it.</li>
          </ol>
          <div className="row">
            <button disabled={scanning} onClick={() => camera.current?.click()}>
              Take photo
            </button>
            <button
              disabled={scanning}
              onClick={() => library.current?.click()}
            >
              Choose photo
            </button>
            {text === null && !scanning && (
              <button onClick={() => setText("")}>Type or paste instead</button>
            )}
            {scanning && (
              <button
                onClick={() => {
                  controller.current?.abort();
                  setScanning(false);
                  setStatus("Reading canceled.");
                }}
              >
                Cancel
              </button>
            )}
          </div>
          <input
            hidden
            type="file"
            ref={camera}
            accept="image/jpeg,image/png,image/webp"
            capture="environment"
            onChange={(e) => read(e.currentTarget)}
          />
          <input
            hidden
            type="file"
            ref={library}
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => read(e.currentTarget)}
          />
          {status && (
            <p role="status" className="small">
              {status}
            </p>
          )}
          {error && (
            <p role="alert" className="graded-test-error">
              {error}
            </p>
          )}
          {text !== null && !scanning && (
            <>
              <label className="field">
                Test text
                <textarea
                  rows={8}
                  value={text}
                  maxLength={40000}
                  placeholder={
                    "Unit 3 Quiz\n1. Simplify 6/8 ✗\nAnswer: 3/5\nCorrect: 3/4"
                  }
                  onChange={(e) => setText(e.target.value)}
                />
              </label>
              <p className="small muted">
                Marks we recognize: ✗, X, “wrong”, “-1 pt”, ✓, and “Correct:” or
                “→” lines with the right answer.
              </p>
              <button
                className="primary"
                disabled={!text.trim()}
                onClick={findMistakes}
              >
                <Target size={16} aria-hidden="true" /> Find my mistakes
              </button>
            </>
          )}
        </div>
      )}
      {open && rows && (
        <div className="graded-test-body">
          <div className="graded-test-meta">
            <label className="field">
              Test name
              <input
                value={title}
                maxLength={200}
                onChange={(e) => setTitle(e.target.value)}
              />
            </label>
            <label className="field">
              Subject
              <select
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
              >
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
            {score && (
              <p className="graded-test-score">
                <span className="tiny-caps">Score on the page</span>
                <strong>{score}</strong>
              </p>
            )}
          </div>
          <p role="status" className="small">
            {rows.length} {rows.length === 1 ? "question" : "questions"} found ·{" "}
            {chosen.length} marked to revisit.
            {!rows.some((r) => r.wrong !== null) &&
              " No grading marks were read, so tick the ones you missed."}
          </p>
          <ul className="graded-test-items">
            {rows.map((r) => (
              <li key={r.key} className={r.include ? "missed" : ""}>
                <label className="graded-test-check">
                  <input
                    type="checkbox"
                    checked={r.include}
                    onChange={(e) => edit(r.key, { include: e.target.checked })}
                  />
                  <span>
                    Question {r.number}
                    {r.wrong === true
                      ? " · marked wrong"
                      : r.wrong === false
                        ? " · marked right"
                        : ""}
                  </span>
                </label>
                <label className="field">
                  Question
                  <textarea
                    rows={2}
                    value={r.prompt}
                    onChange={(e) => edit(r.key, { prompt: e.target.value })}
                  />
                </label>
                {r.options.length > 0 && (
                  <ul className="graded-test-options">
                    {r.options.map((o, i) => (
                      <li key={i}>
                        <span>
                          {r.labels?.[i] ?? String.fromCharCode(97 + i)})
                        </span>{" "}
                        {o}
                      </li>
                    ))}
                  </ul>
                )}
                {r.include && (
                  <div className="graded-test-answers">
                    <label className="field">
                      My answer
                      <input
                        value={r.studentAnswer}
                        onChange={(e) =>
                          edit(r.key, { studentAnswer: e.target.value })
                        }
                      />
                    </label>
                    <label className="field">
                      Correct answer
                      <input
                        value={r.correctAnswer}
                        aria-invalid={!r.correctAnswer.trim()}
                        placeholder="From your teacher’s correction"
                        onChange={(e) =>
                          edit(r.key, { correctAnswer: e.target.value })
                        }
                      />
                    </label>
                    <label className="field">
                      Curriculum unit
                      <select
                        value={r.unit}
                        onChange={(e) => edit(r.key, { unit: e.target.value })}
                      >
                        <option value="">
                          {units.length
                            ? "No unit"
                            : "Add units in Curriculum coach"}
                        </option>
                        {units.map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.title}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                )}
              </li>
            ))}
          </ul>
          {missing.length > 0 && (
            <p className="small graded-test-error">
              Add the question and correct answer for{" "}
              {missing.map((r) => "Q" + r.number).join(", ")}.
            </p>
          )}
          <div className="row">
            <button
              className="primary"
              disabled={!chosen.length || missing.length > 0 || !subject}
              onClick={save}
            >
              File {chosen.length} in Mistake bank
            </button>
            <button onClick={() => setRows(null)}>Back to text</button>
          </div>
        </div>
      )}
      {open && filed && (
        <div className="graded-test-body">
          <h3>
            {filed.added
              ? `Filed ${filed.added} new ${filed.added === 1 ? "mistake" : "mistakes"} from ${filed.test}`
              : `Already in your Mistake bank: ${filed.test}`}
          </h3>
          {filed.added > 0 && filed.added < filed.mistakes.length && (
            <p className="small muted">
              {filed.mistakes.length - filed.added} more were already in your
              Mistake bank.
            </p>
          )}
          <ul
            className="graded-test-units"
            aria-label="Mistakes by curriculum unit"
          >
            {byUnit.map(([unit, count]) => (
              <li key={unit}>
                <strong>{count}</strong> {unit}
              </li>
            ))}
          </ul>
          <p className="small muted">
            Now practice those exact skills before they come back on the next
            test.
          </p>
          <div className="row">
            {quiz && (
              <button
                className="primary"
                disabled={practiced.includes("quiz")}
                onClick={() => {
                  addQuiz(quiz);
                  setPracticed((p) => [...p, "quiz"]);
                }}
              >
                <Target size={16} aria-hidden="true" /> Retake as a{" "}
                {quiz.questions.length}-question quiz
              </button>
            )}
            <button
              disabled={practiced.includes("cards")}
              onClick={() => {
                if (addCards(mistakeCards(filed.mistakes, today(), uid)))
                  setPracticed((p) => [...p, "cards"]);
              }}
            >
              <Layers size={16} aria-hidden="true" />{" "}
              {practiced.includes("cards")
                ? "Flashcards added"
                : "Add as flashcards due today"}
            </button>
            {aiOn && (
              <button
                disabled={busy || practiced.includes("ai")}
                onClick={async () => {
                  setBusy(true);
                  setError("");
                  try {
                    const unit = units.find(
                      (u) => u.title === filed.mistakes[0]?.unit,
                    );
                    const saved = await aiPractice(
                      aiPracticeNotes(
                        filed.mistakes,
                        unit ? unit.title + ": " + unit.detail : "",
                      ),
                      filed.mistakes[0].subject,
                      "Fresh practice: " + filed.test,
                    );
                    if (saved) setPracticed((p) => [...p, "ai"]);
                  } catch (e) {
                    setError(
                      e instanceof Error
                        ? e.message
                        : "Could not create practice. Try again.",
                    );
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                <Sparkles size={16} aria-hidden="true" />{" "}
                {busy ? "Creating…" : "Generate new questions on these skills"}
              </button>
            )}
            <button onClick={reset}>Import another test</button>
          </div>
          {error && (
            <p role="alert" className="graded-test-error">
              {error}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
