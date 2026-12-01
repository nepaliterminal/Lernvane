import { useEffect, useRef, type ReactNode } from "react";
import { CalendarPlus, ChartNoAxesCombined, ChevronLeft } from "lucide-react";
import { today, type Attempt, type StudyPlan } from "./model";
import { topicBreakdown, reviewPlan } from "./quizDebrief";
import "./debrief.css";

export default function QuizDebrief({
  attempt,
  bonus,
  title,
  plans,
  add,
  openPlanner,
  close,
}: {
  attempt: Attempt;
  bonus: ReactNode;
  title: string;
  plans: StudyPlan[];
  add: (plan: StudyPlan) => void;
  openPlanner: (plan: StudyPlan) => void;
  close: () => void;
}) {
  const head = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    head.current?.focus();
  }, [attempt.id]);
  const topics = topicBreakdown(attempt.topics);
  const first = topics.find((t) => t.right < t.total);
  const plan = first && reviewPlan(attempt, first.topic, today());
  const saved = plan && plans.find((p) => p.id === plan.id);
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
      {topics.length > 0 && (
        <div className="panel">
          <h3>How you did by topic</h3>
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
      <div className="panel">
        <h3>{first ? "What to review next" : "What’s next"}</h3>
        {first && plan ? (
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
    </section>
  );
}
