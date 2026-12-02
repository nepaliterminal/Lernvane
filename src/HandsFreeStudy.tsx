import { useEffect, useId, useRef, useState } from "react";
import { Headphones, Pause, Play, SkipForward, Square } from "lucide-react";
import {
  handsFreeStages,
  startHandsFree,
  type HandsFreeStatus,
} from "./handsFreeStudy";
import type { lazyPlan } from "./lazyMode";
import type { Mistake, Quiz } from "./model";
import { readAloud } from "./max/tutors/speech";
import { studyUnits } from "./study-library/units";
import "./hands-free-study.css";

export default function HandsFreeStudy({
  plan,
  quizzes,
  mistakes,
}: {
  plan: NonNullable<ReturnType<typeof lazyPlan>>;
  quizzes: readonly Quiz[];
  mistakes: readonly Mistake[];
}) {
  const heading = useId();
  const [speed, setSpeed] = useState(1);
  const [status, setStatus] = useState<HandsFreeStatus>({ state: "idle" });
  const player = useRef<ReturnType<typeof startHandsFree> | null>(null);
  useEffect(() => () => player.current?.stop(), []);

  const supported = Boolean(
    window.speechSynthesis && window.SpeechSynthesisUtterance,
  );
  const active = status.state === "playing" || status.state === "paused";
  const paused = status.state === "paused";
  function start() {
    player.current?.stop();
    player.current = startHandsFree(
      handsFreeStages(plan, quizzes, { readingUnits: studyUnits, mistakes }),
      (text, finish) =>
        readAloud(
          text,
          window.speechSynthesis,
          (chunk) => {
            const utterance = new SpeechSynthesisUtterance(chunk);
            utterance.rate = speed;
            return utterance;
          },
          finish,
        ),
      setStatus,
    );
  }
  function stop() {
    player.current?.stop();
    player.current = null;
    setStatus({ state: "idle" });
  }

  return (
    <section className="hands-free" aria-labelledby={heading}>
      <h3 id={heading}>
        <Headphones size={20} aria-hidden="true" /> Hands-free study
      </h3>
      <p className="muted">
        Listen to likely test topics while you eat or get ready. Then answer
        practice questions in your head and hear the answers.
      </p>
      {!supported ? (
        <p>
          This browser can’t read aloud. You can still use the study plan below.
        </p>
      ) : (
        <>
          <div className="hands-free-controls">
            <button
              className="primary"
              onClick={() => (active ? player.current?.togglePause() : start())}
            >
              {status.state === "playing" ? (
                <>
                  <Pause size={18} aria-hidden="true" /> Pause
                </>
              ) : (
                <>
                  <Play size={18} aria-hidden="true" />{" "}
                  {paused ? "Resume" : "Start"}
                </>
              )}
            </button>
            <button disabled={!active} onClick={() => player.current?.skip()}>
              <SkipForward size={18} aria-hidden="true" /> Skip
            </button>
            <button disabled={!active} onClick={stop}>
              <Square size={17} aria-hidden="true" /> Stop
            </button>
            <label className="hands-free-speed">
              Speed
              <select
                value={speed}
                disabled={active}
                onChange={(event) => setSpeed(Number(event.target.value))}
              >
                <option value={0.8}>0.8×</option>
                <option value={1}>1×</option>
                <option value={1.25}>1.25×</option>
                <option value={1.5}>1.5×</option>
              </select>
            </label>
          </div>
          <div className="hands-free-caption">
            {status.state === "playing" || status.state === "paused" ? (
              <>
                <strong>
                  {paused
                    ? "Paused"
                    : {
                        topics: "Next test",
                        question: "Question",
                        think: "Think of your answer…",
                        answer: "Answer",
                        recall: "Quick recall",
                        done: "Wrapping up",
                      }[status.stage.kind]}
                </strong>
                {status.stage.kind !== "think" && <p>{status.stage.text}</p>}
              </>
            ) : status.state === "error" ? (
              <p role="alert">{status.message}</p>
            ) : (
              <p role="status">
                {status.state === "finished"
                  ? "Quick review complete."
                  : "Ready when you are."}
              </p>
            )}
          </div>
        </>
      )}
    </section>
  );
}
