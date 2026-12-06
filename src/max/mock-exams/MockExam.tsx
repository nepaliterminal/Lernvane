import { useEffect, useMemo, useState } from "react";
import { Clock3 } from "lucide-react";
import type { MaxToolProps } from "../../maxTools";
import { countLabel } from "../../countLabel";
import {
  chooseAnswer,
  examBank,
  finished,
  grade,
  maxQuestions,
  startExam,
  validExam,
  type MockExam,
} from "./exam";

type Props = Pick<MaxToolProps, "s" | "set" | "go" | "subject">;

export default function MockExamPanel({ s, set, subject, go }: Props) {
  const questions = useMemo(
    () => examBank(s.quizzes, subject),
    [s.quizzes, subject],
  );
  const limit = Math.min(maxQuestions, questions.length);
  const [length, setLength] = useState("full");
  const [minutes, setMinutes] = useState(45);
  const label =
    s.subjects.find((v) => v.id === subject)?.name ?? "All subjects";
  const count = length === "full" ? limit : Math.min(Number(length), limit);
  if (validExam(s.mockExam))
    return <ExamPaper key={s.mockExam.id} exam={s.mockExam} set={set} />;

  return (
    <div className="mock-stack">
      <div>
        <span className="eyebrow">Exam setup</span>
        <h3>Rehearse under exam conditions</h3>
        <p>
          Draw a shuffled paper from your saved quizzes. The clock keeps running
          if you leave, and answers stay hidden until you finish.
        </p>
      </div>
      <div className="mock-bank">
        <strong>{label}</strong>
        <span>
          {questions.length} distinct{" "}
          {questions.length === 1 ? "question" : "questions"} available
        </span>
      </div>
      {limit === 0 ? (
        <div>
          <p>Generate a quiz from your notes to build your first paper.</p>
          <button onClick={() => go("Notes")}>Open notes</button>
        </div>
      ) : (
        <>
          <div className="mock-controls">
            <label className="field">
              Paper length
              <select
                value={length}
                onChange={(e) => setLength(e.target.value)}
              >
                <option value="full">
                  {questions.length <= maxQuestions
                    ? "Full bank"
                    : "Full paper"}{" "}
                  · {countLabel(limit, "question")}
                </option>
                {[10, 25, 50]
                  .filter((n) => n < limit)
                  .map((n) => (
                    <option key={n} value={n}>
                      {n} questions
                    </option>
                  ))}
                {length !== "full" && Number(length) >= limit && (
                  <option value={length}>{countLabel(limit, "question")}</option>
                )}
              </select>
            </label>
            <label className="field">
              Time limit
              <select
                value={minutes}
                onChange={(e) => setMinutes(Number(e.target.value))}
              >
                {[5, 15, 30, 45, 60, 90, 120, 180].map((m) => (
                  <option key={m} value={m}>
                    {m} minutes
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div>
            <button
              className="primary"
              onClick={() => {
                const exam = startExam(
                  questions,
                  count,
                  minutes,
                  label,
                  Date.now(),
                );
                set((old) =>
                  validExam(old.mockExam) ? old : { ...old, mockExam: exam },
                );
              }}
            >
              Start timed exam
            </button>
          </div>
        </>
      )}
    </div>
  );
}

function ExamPaper({ exam, set }: { exam: MockExam; set: Props["set"] }) {
  const [index, setIndex] = useState(0);
  const [confirm, setConfirm] = useState(false);
  const [now, setNow] = useState(Date.now);
  const done = finished(exam, now);
  useEffect(() => {
    if (done) return;
    const tick = () => setNow(Date.now());
    const timer = window.setInterval(tick, 1000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [done]);
  function update(change: (current: MockExam) => MockExam | undefined) {
    set((old) =>
      old.mockExam?.id === exam.id
        ? { ...old, mockExam: change(old.mockExam) }
        : old,
    );
  }
  const total = exam.questions.length;
  const { correct, skipped, percent, letter } = grade(exam);
  if (done)
    return (
      <div className="mock-stack">
        <div className="mock-result">
          <span className="eyebrow">
            {exam.submitted ? "Exam submitted" : "Time expired"} · {exam.label}
          </span>
          <h3>
            Predicted grade: {letter} <small>({percent}%)</small>
          </h3>
          <p>
            {correct} of {total} correct · {skipped} unanswered
          </p>
        </div>
        <p className="small muted">
          Practice estimate only, based on this paper’s rounded score. A ≥ 90%,
          B ≥ 80%, C ≥ 70%, D ≥ 60%; otherwise F. Unanswered questions count as
          incorrect. Your teacher’s grading may differ.
        </p>
        <div>
          <h3>Review your paper</h3>
          {exam.questions.map((q, i) => (
            <details className="mock-review" key={i}>
              <summary>
                {i + 1}. {q.prompt}{" "}
                <strong>
                  —{" "}
                  {exam.answers[i] === null
                    ? "Unanswered"
                    : exam.answers[i] === q.answer
                      ? "Correct"
                      : "Incorrect"}
                </strong>
              </summary>
              <p>
                Your answer: {q.options[exam.answers[i] ?? -1] ?? "No answer"}
              </p>
              <p>Correct answer: {q.options[q.answer]}</p>
              {q.explanation && <p>{q.explanation}</p>}
            </details>
          ))}
        </div>
        <div>
          <button onClick={() => update(() => undefined)}>
            Clear result &amp; start another exam
          </button>
        </div>
      </div>
    );
  const remaining = Math.max(0, Math.ceil((exam.deadline - now) / 1000));
  const q = exam.questions[index];
  return (
    <div className="mock-stack">
      <div className="mock-bank">
        <div>
          <span className="eyebrow">{exam.label}</span>
          <h3>
            Question {index + 1} of {total}
          </h3>
        </div>
        <span className="mock-clock" role="timer" aria-label="Time remaining">
          <Clock3 size={16} aria-hidden="true" />
          {Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, "0")}
        </span>
      </div>
      <fieldset className="mock-options">
        <legend>{q.prompt}</legend>
        {q.options.map((option, i) => (
          <label key={i}>
            <input
              type="radio"
              name={"mock-" + exam.id + "-" + index}
              checked={exam.answers[index] === i}
              onChange={() =>
                update((current) => chooseAnswer(current, index, i, Date.now()))
              }
            />
            {option}
          </label>
        ))}
      </fieldset>
      <div className="mock-controls">
        <button disabled={index === 0} onClick={() => setIndex(index - 1)}>
          Previous
        </button>
        <label className="field">
          <span className="mock-sr">Jump to question</span>
          <select
            value={index}
            onChange={(e) => setIndex(Number(e.target.value))}
          >
            {exam.answers.map((a, i) => (
              <option key={i} value={i}>
                Question {i + 1}
                {a === null ? "" : " · answered"}
              </option>
            ))}
          </select>
        </label>
        <button
          disabled={index === total - 1}
          onClick={() => setIndex(index + 1)}
        >
          Next
        </button>
      </div>
      {confirm ? (
        <div className="mock-stack">
          <p role="status">
            Submit now? {skipped} unanswered. You won’t be able to change your
            answers.
          </p>
          <div className="mock-controls">
            <button onClick={() => setConfirm(false)}>Keep working</button>
            <button
              className="primary"
              onClick={() => {
                const t = Date.now();
                setNow(t);
                update((current) =>
                  finished(current, t)
                    ? current
                    : { ...current, submitted: true },
                );
              }}
            >
              Submit paper
            </button>
          </div>
        </div>
      ) : (
        <div className="mock-bank">
          <span>
            {total - skipped} of {total} answered
          </span>
          <button onClick={() => setConfirm(true)}>Finish exam</button>
        </div>
      )}
    </div>
  );
}
