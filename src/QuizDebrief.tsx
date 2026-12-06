import { useEffect, useRef, useState, type ReactNode } from "react";
import { CalendarPlus, ChartNoAxesCombined, ChevronLeft } from "lucide-react";
import { today, type Attempt, type Question, type StudyPlan } from "./model";
import {
  buildDebriefFocus,
  reviewPlan,
  topicBreakdown,
  type MissedQuestion,
} from "./quizDebrief";
import "./debrief.css";

export default function QuizDebrief({
  attempt,
  bonus,
  title,
  missed = [],
  questions = [],
  plans,
  add,
  openPlanner,
  close,
}: {
  attempt: Attempt;
  bonus: ReactNode;
  title: string;
  missed?: MissedQuestion[];
  questions?: Question[];
  plans: StudyPlan[];
  add: (plan: StudyPlan) => void;
  openPlanner: (plan: StudyPlan) => void;
  close: () => void;
}) {
  const head = useRef<HTMLHeadingElement>(null);
  const [picked, setPicked] = useState<number | null>(null);
  useEffect(() => {
    head.current?.focus();
    setPicked(null);
  }, [attempt.id]);
  const topics = topicBreakdown(attempt.topics);
  const first = topics.find((t) => t.right < t.total);
  const focus = buildDebriefFocus(missed, title, questions);
  const reviewTopic = focus?.concept ?? first?.topic;
  const plan = reviewTopic ? reviewPlan(attempt, reviewTopic, today()) : undefined;
  const saved = plan && plans.find((p) => p.id === plan.id);
  const next = focus?.nextQuestion;
  const answeredRight = next && picked !== null && picked === next.answerIndex;
  return (
    <section className="quiz-debrief" aria-labelledby="debrief-title">
      <button className="text-link" onClick={close}>
        <ChevronLeft size={16} aria-hidden="true" /> Back to quizzes
      </button>
      <header>
        <span>
          <ChartNoAxesCombined size={17} aria-hidden="true" /> Lernvane Pro · Quiz
          debrief
        </span>
        <h2 ref={head} tabIndex={-1} id="debrief-title">
          {title}
        </h2>
        <p>
          <strong>
            {attempt.correct} / {attempt.total}
          </strong>{" "}
          correct ·{" "}
          {new Date(attempt.date + "T12:00:00").toLocaleDateString(undefined, {
            dateStyle: "medium",
          })}
        </p>
      </header>
      {bonus}
      <div className="panel">
        <h3>
          {focus
            ? `Missed concept: ${focus.concept}`
            : first
              ? "What to review next"
              : "What’s next"}
        </h3>
        {focus && plan ? (
          <>
            <p className="debrief-lead">
              <strong>{focus.prompt}</strong>
            </p>
            <p className="debrief-takeaway">
              {focus.chosen ? (
                <>
                  You chose <strong>{focus.chosen}</strong>.{" "}
                </>
              ) : null}
              Correct answer: <strong>{focus.answer}</strong>. {focus.takeaway}
            </p>
            {next && (
              <div className="debrief-next">
                <h4>Targeted next question</h4>
                <p>{next.prompt}</p>
                <div className="debrief-choices" role="group" aria-label="Targeted next question choices">
                  {next.options.map((option, index) => {
                    const selected = picked === index;
                    const state =
                      picked === null
                        ? ""
                        : index === next.answerIndex
                          ? " is-right"
                          : selected
                            ? " is-wrong"
                            : "";
                    return (
                      <button
                        key={option}
                        type="button"
                        className={`debrief-choice${state}`}
                        aria-pressed={selected}
                        onClick={() => setPicked(index)}
                      >
                        {option}
                      </button>
                    );
                  })}
                </div>
                {picked !== null && (
                  <p className="debrief-feedback" role="status">
                    {answeredRight
                      ? `Got it — ${next.explanation || next.answer}`
                      : `Not quite. The right answer is ${next.answer}.${next.explanation ? " " + next.explanation : ""}`}
                  </p>
                )}
              </div>
            )}
            {saved ? (
              <button onClick={() => openPlanner(saved)}>
                {saved.done ? "Open completed review" : "View scheduled review"}
              </button>
            ) : (
              <button className="primary" onClick={() => add(plan)}>
                <CalendarPlus size={16} aria-hidden="true" /> Plan a 10-minute
                review today
              </button>
            )}
          </>
        ) : first && plan ? (
          <>
            <p>
              Start with <strong>{first.topic}</strong>: you missed{" "}
              {first.total - first.right} of {first.total} on this attempt.
            </p>
            {saved ? (
              <button onClick={() => openPlanner(saved)}>
                {saved.done ? "Open completed review" : "View scheduled review"}
              </button>
            ) : (
              <button className="primary" onClick={() => add(plan)}>
                <CalendarPlus size={16} aria-hidden="true" /> Plan a 10-minute
                review today
              </button>
            )}
          </>
        ) : (
          <p>
            {attempt.correct === attempt.total
              ? "You answered every question correctly. Try another quiz when you’re ready."
              : "This attempt has no topic-level results to review."}
          </p>
        )}
      </div>
      {topics.length > 0 && (
        <div className="panel">
          <h3>How you did by concept</h3>
          <ul>
            {topics.map((t) => (
              <li key={t.topic}>
                <span>{t.topic}</span>
                <strong>
                  {t.right} of {t.total} correct
                </strong>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
