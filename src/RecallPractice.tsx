import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowRight, RotateCcw } from "lucide-react";
import type { Mistake, Quiz } from "./model";
import { pickRecallRound, recallOptions, roundLimit } from "./recall";
import "./recall.css";

export default function RecallPractice({
  items,
  quizzes,
  subjectName,
  resolve,
  children,
}: {
  items: Mistake[];
  quizzes: Quiz[];
  subjectName: (id: string) => string;
  resolve: (id: string) => void;
  children: ReactNode;
}) {
  const [round, setRound] = useState<string[] | null>(null);
  const [ratings, setRatings] = useState<Map<string, boolean>>(() => new Map());
  const heading = useRef<HTMLHeadingElement>(null);
  const pending = (round || []).filter(
    (id) => !ratings.has(id) && items.some((m) => m.id === id),
  );
  const current = items.find((m) => m.id === pending[0]);
  const count = Math.min(roundLimit, items.length);
  const active = round !== null;
  const didStart = useRef(false);
  useEffect(() => {
    if (didStart.current) heading.current?.focus();
  }, [current?.id, active]);

  function rate(understood: boolean) {
    if (!current) return;
    setRatings((old) => new Map(old).set(current.id, understood));
    if (understood) resolve(current.id);
  }
  if (!active)
    return (
      <>
        <section className="recall-intro" aria-labelledby="recall-title">
          <div>
            <span className="recall-label">
              <RotateCcw size={15} aria-hidden="true" /> Lernvane Pro
            </span>
            <h2 id="recall-title" ref={heading} tabIndex={-1}>
              Mistake recall
            </h2>
            <p>
              {count
                ? "Try your missed questions again before you see the answers."
                : "Miss a quiz question or add a learning moment to start a recall round."}
            </p>
          </div>
          {count > 0 && (
            <button
              onClick={() => {
                didStart.current = true;
                setRatings(new Map());
                setRound(pickRecallRound(items));
              }}
            >
              Practice {count} {count === 1 ? "question" : "questions"}{" "}
              <ArrowRight size={16} aria-hidden="true" />
            </button>
          )}
        </section>
        {children}
      </>
    );
  const understood = [...ratings.values()].filter(Boolean).length;
  return (
    <section className="panel recall-session" aria-labelledby="round-title">
      <div className="recall-session-head">
        <span className="recall-label">
          <RotateCcw size={15} aria-hidden="true" /> Pro · Mistake recall
        </span>
        {current && <button onClick={() => setRound(null)}>End round</button>}
      </div>
      <h2 id="round-title" ref={heading} tabIndex={-1}>
        {current ? current.question : "Round complete"}
      </h2>
      {current ? (
        <>
          <p className="muted">
            {subjectName(current.subject)} · Question {ratings.size + 1} of{" "}
            {ratings.size + pending.length}
          </p>
          <RecallQuestion
            key={current.id}
            item={current}
            options={recallOptions(current, quizzes)}
            rate={rate}
          />
        </>
      ) : (
        <>
          <p>
            {ratings.size} reviewed · {understood} marked understood ·{" "}
            {ratings.size - understood} kept for practice
          </p>
          <button className="primary" onClick={() => setRound(null)}>
            Back to mistake bank
          </button>
        </>
      )}
    </section>
  );
}

function RecallQuestion({
  item,
  options,
  rate,
}: {
  item: Mistake;
  options: string[];
  rate: (understood: boolean) => void;
}) {
  const [answer, setAnswer] = useState("");
  const [revealed, reveal] = useState(false);
  return (
    <div className="recall-question">
      {options.length > 0 && (
        <ol
          type="A"
          aria-label={
            item.options?.length
              ? "Original answer choices"
              : "Matching quiz choices"
          }
        >
          {options.map((option, index) => (
            <li key={index}>{option}</li>
          ))}
        </ol>
      )}
      <label className="field">
        Your answer (optional)
        <textarea
          rows={3}
          value={answer}
          onChange={(e) => setAnswer(e.target.value)}
          readOnly={revealed}
          placeholder="Type what you remember, or say it aloud."
        />
      </label>
      {revealed ? (
        <>
          <div className="answer-block" role="status">
            <strong>Correct answer</strong>
            <p>{item.answer}</p>
            {item.explanation && <p>{item.explanation}</p>}
          </div>
          <p>
            How did you do? Only “Mark understood” moves this question out of
            your practice list.
          </p>
          <div className="row wrap">
            <button onClick={() => rate(false)}>Keep practicing</button>
            <button className="primary" onClick={() => rate(true)}>
              Mark understood
            </button>
          </div>
        </>
      ) : (
        <button className="primary" onClick={() => reveal(true)}>
          Reveal answer
        </button>
      )}
    </div>
  );
}
