import React, { lazy, useEffect, useId, useRef, useState } from "react";
import {
  ArrowRight,
  CalendarDays,
  Coffee,
  Headphones,
  Target,
  Timer,
  X,
} from "lucide-react";
import { useFocusTimer } from "./FocusTimer";
import LazyStudyTool from "./LazyStudyTool";
import { LAZY_MINUTES, lazyPlan } from "./lazyMode";
import type { State } from "./model";
import "./lazy-mode.css";

const HandsFreeStudy = lazy(() => import("./HandsFreeStudy.tsx"));

type Destination = { subject: string; noteId?: string };

const formatDate = (date: string) =>
  new Intl.DateTimeFormat(undefined, {
    weekday: "long",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(date + "T00:00:00Z"));
const when = (days: number) =>
  days === 0 ? "today" : days === 1 ? "tomorrow" : `in ${days} days`;

function PlanTimer({
  subject,
  openFocus,
}: {
  subject: string;
  openFocus: () => void;
}) {
  const { timer, seconds, occupied, starting, toggle } = useFocusTimer();
  const running = timer.deadline !== null;
  const ownTimer = occupied && timer.planSubject === subject;
  const otherTimer = occupied && !ownTimer;
  let label = `Start a ${LAZY_MINUTES}-minute timer`;
  if (starting) label = "Starting…";
  else if (otherTimer) label = "Open existing timer";
  else if (ownTimer) label = running ? "Pause timer" : "Resume timer";
  return (
    <div className="lazy-timer">
      {occupied && (
        <strong role="timer">
          {timer.mode === "break" ? "Break" : "Focus"} ·{" "}
          {String(Math.floor(seconds / 60)).padStart(2, "0")}:
          {String(seconds % 60).padStart(2, "0")}
          {!running && " paused"}
        </strong>
      )}
      <button
        className={occupied ? "" : "primary"}
        disabled={starting}
        onClick={() => {
          if (otherTimer) openFocus();
          else if (ownTimer) void toggle();
          else void toggle({ subject, minutes: LAZY_MINUTES });
        }}
      >
        <Timer size={16} aria-hidden="true" />
        {label}
      </button>
    </div>
  );
}

export default function LazyMode({
  s,
  set,
  go,
  today,
  selectedSubject,
}: {
  s: State;
  set: (update: (old: State) => State) => void;
  go: (page: string, destination?: Destination) => void;
  today: string;
  selectedSubject?: string;
}) {
  const heading = useId();
  const [mode, setMode] = useState<"closed" | "plan" | "listen">(
    s.focusTimer?.planSubject !== undefined ? "plan" : "closed",
  );
  const title = useRef<HTMLHeadingElement>(null);
  const openedBy = useRef<"plan" | "listen">("plan");
  const planButton = useRef<HTMLButtonElement>(null);
  const listenButton = useRef<HTMLButtonElement>(null);
  const previous = useRef(mode);
  useEffect(() => {
    if (previous.current === "closed" && mode !== "closed")
      title.current?.focus();
    if (previous.current !== "closed" && mode === "closed") {
      (openedBy.current === "plan"
        ? planButton
        : listenButton
      ).current?.focus();
    }
    previous.current = mode;
  }, [mode]);
  const [subject, setSubject] = useState("");
  const [date, setDate] = useState("");
  useEffect(() => {
    setSubject("");
  }, [selectedSubject]);

  if (mode === "closed")
    return (
      <section className="lazy-launch" aria-label="Lazy mode">
        <span className="lazy-icon" aria-hidden="true">
          <Coffee size={20} />
        </span>
        <div>
          <strong>Don’t feel like studying?</strong>
          <p>Get a {LAZY_MINUTES}-minute plan or listen while you get ready.</p>
        </div>
        <div className="lazy-launch-actions">
          <button
            ref={planButton}
            className="primary"
            onClick={() => {
              openedBy.current = "plan";
              setMode("plan");
            }}
          >
            <Coffee size={16} aria-hidden="true" /> Lazy mode
          </button>
          <button
            ref={listenButton}
            onClick={() => {
              openedBy.current = "listen";
              setMode("listen");
            }}
          >
            <Headphones size={16} aria-hidden="true" /> Hands-free
          </button>
        </div>
      </section>
    );

  const plan = lazyPlan(s, today, selectedSubject);
  const close = (
    <button
      className="icon-button"
      aria-label="Close lazy mode"
      onClick={() => setMode("closed")}
    >
      <X size={18} />
    </button>
  );
  return (
    <section className="panel lazy-mode" aria-labelledby={heading}>
      <header className="lazy-head">
        <span className="lazy-icon" aria-hidden="true">
          <Coffee size={20} />
        </span>
        <div>
          <p className="eyebrow">Lazy mode</p>
          <h2 id={heading} tabIndex={-1} ref={title}>
            {plan
              ? `${plan.test.title} · ${when(plan.test.days)}`
              : "When’s your next test?"}
          </h2>
          {plan && (
            <p className="muted small">
              <CalendarDays size={13} aria-hidden="true" />{" "}
              {formatDate(plan.test.date)}
              {plan.test.subjectName &&
              plan.test.title !== `${plan.test.subjectName} test`
                ? ` · ${plan.test.subjectName}`
                : ""}
            </p>
          )}
        </div>
        {close}
      </header>

      {!plan?.packet && (
        <button
          className="text-link"
          onClick={() =>
            go(
              "Curriculum coach",
              selectedSubject ? { subject: selectedSubject } : undefined,
            )
          }
        >
          Add a review packet <ArrowRight size={14} aria-hidden="true" />
        </button>
      )}

      {!plan &&
        (s.subjects.length ? (
          <form
            className="lazy-form"
            onSubmit={(event) => {
              event.preventDefault();
              const id = subject || selectedSubject || s.subjects[0].id;
              set((old) => ({
                ...old,
                subjects: old.subjects.map((x) =>
                  x.id === id ? { ...x, exam: date } : x,
                ),
              }));
            }}
          >
            <p className="muted">
              Tell Lernvane the subject and date. That’s the only work.
            </p>
            <label className="field">
              Subject
              <select
                value={subject || selectedSubject || s.subjects[0].id}
                onChange={(event) => setSubject(event.target.value)}
              >
                {s.subjects.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              Test date
              <input
                type="date"
                min={today}
                required
                value={date}
                onChange={(event) => setDate(event.target.value)}
              />
            </label>
            <button className="primary" type="submit">
              Show my plan <ArrowRight size={16} aria-hidden="true" />
            </button>
          </form>
        ) : (
          <div className="lazy-form">
            <p className="muted">
              Add the class your test is for, then come back here.
            </p>
            <button className="primary" onClick={() => go("Subjects")}>
              Add a subject <ArrowRight size={16} aria-hidden="true" />
            </button>
          </div>
        ))}

      {plan && (mode === "listen" ? (
        <LazyStudyTool fallback={<p className="small muted" role="status">Loading hands-free study…</p>}>
          <HandsFreeStudy
            key={JSON.stringify([plan.test.subject, plan.test.title, plan.test.date])}
            plan={plan}
            quizzes={s.quizzes}
            mistakes={s.mistakes}
          />
        </LazyStudyTool>
      ) : (
        <button className="lazy-listen" onClick={() => setMode("listen")}>
          <Headphones size={16} aria-hidden="true" /> Hands-free study
        </button>
      ))}

      {plan && (
        <div className="lazy-body">
          <section aria-label="What’s on the test">
            <h3>
              <Target size={16} aria-hidden="true" /> {plan.packet ? "From your review packet" : "Probably on the test"}
            </h3>
            {plan.packet && <p className="small muted">{plan.packet.title}</p>}
            {plan.topics.length ? (
              <ol className="lazy-topics">
                {plan.topics.map((topic) => (
                  <li key={topic.title}>
                    <strong>{topic.title}</strong>
                    <span>{topic.why}</span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="muted small">
                Lernvane needs a quiz, mistakes or your class pacing for{" "}
                {plan.test.subjectName || "this class"} to guess the topics.
                Your teacher’s review sheet always wins.
              </p>
            )}
          </section>
          <section aria-label={`${LAZY_MINUTES}-minute plan`}>
            <h3>
              <Timer size={16} aria-hidden="true" /> Your {LAZY_MINUTES}-minute
              plan
            </h3>
            <PlanTimer
              subject={plan.test.subject}
              openFocus={() => go("Focus")}
            />
            <ol className="lazy-steps">
              {plan.steps.map((step) => (
                <li key={step.kind}>
                  <span className="tag sage">{step.minutes} min</span>
                  <div>
                    <strong>{step.title}</strong>
                    {step.question && <p className="lazy-packet-text">{step.question}</p>}
                    {step.kind === "packet" && plan.packet && (
                      <details>
                        <summary>Show review packet text</summary>
                        <p className="lazy-packet-text">{plan.packet.text}</p>
                      </details>
                    )}
                    {step.items.length > 0 && (
                      <ul>
                        {step.items.map((item, i) => (
                          <li key={i}>
                            {item.options ? (
                              <>
                                <span>{item.prompt}</span>
                                <ol className="lazy-options">
                                  {item.options.map((option, j) => (
                                    <li key={j}>{option}</li>
                                  ))}
                                </ol>
                                <details>
                                  <summary>Show answer</summary>
                                  {item.answer}
                                </details>
                              </>
                            ) : (
                              <details>
                                <summary>{item.prompt}</summary>
                                {item.answer}
                              </details>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                    {step.kind === "topic" && step.noteId && (
                      <button
                        className="text-link"
                        onClick={() =>
                          go("Notes", {
                            subject: "all",
                            noteId: step.noteId,
                          })
                        }
                      >
                        Peek at your note first{" "}
                        <ArrowRight size={14} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          </section>
        </div>
      )}
    </section>
  );
}
