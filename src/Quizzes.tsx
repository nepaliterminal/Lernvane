import { useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  ArrowRight,
  Check,
  ChevronLeft,
  Clock,
  GraduationCap,
  Plus,
  Trash2,
  X,
  Zap,
  Lock,
} from "lucide-react";
import { Attempt, Quiz, Question, uid } from "./model";
import { appendQuizMistakes } from "./learning.js";
import type { StudyLibraryData } from "./study-library/StudyLibrary";
import QuizDebrief from "./QuizDebrief.tsx";
import { resolveQuestionTopic, type MissedQuestion } from "./quizDebrief";
import { countLabel } from "./countLabel";
import { quizOutcome } from "./quizOutcome";
import QuizBonus from "./QuizBonus";
import {
  useApp,
  subjectName,
  Empty,
  Tag,
  Section,
  subjectField,
  confirmEdit,
} from "./WorkspaceUI";

export function LibraryPage({
  unitId,
  library,
}: {
  unitId?: string;
  library: StudyLibraryData;
}) {
  const { s, set, go, quizExit } = useApp();
  const { findStudyUnit, StudyLibrary } = library;
  const unit = findStudyUnit(unitId);
  const [mode, setMode] = useState<
    "lesson" | "practice" | "follow-up" | "result"
  >("lesson");
  const [result, setResult] = useState<{
    correct: number;
    total: number;
    practiceAgain: boolean;
    completedPractice?: boolean;
  }>();
  function open(id: string) {
    set((old) => ({ ...old, libraryUnit: id }));
    go("Study Library", { subject: "all", unitId: id });
  }

  const grade = Number(s.curriculum?.grade);
  const initialGrade =
    findStudyUnit(s.libraryUnit)?.grade ??
    (Number.isInteger(grade) && grade >= 5 && grade <= 12 ? grade : 5);
  if (!unit)
    return (
      <StudyLibrary
        attempts={s.attempts}
        initialGrade={initialGrade}
        open={open}
      />
    );

  const currentUnit = unit;
  const notepad = (
    <details className="library-notepad">
      <summary>Lesson notepad</summary>
      <label className="field">
        Your working notes
        <textarea
          rows={5}
          value={s.libraryNotes?.[unit.id] ?? ""}
          onChange={(event) => {
            const value = event.target.value;
            set((old) => ({
              ...old,
              libraryNotes: { ...old.libraryNotes, [currentUnit.id]: value },
            }));
          }}
        />
      </label>
      <small>Saved with this lesson in your workspace.</small>
    </details>
  );
  const quiz: Quiz = {
    id: currentUnit.id,
    title: currentUnit.title,
    subject:
      s.subjects.find(
        (subject) =>
          subject.name.toLowerCase() === currentUnit.subject.toLowerCase(),
      )?.id ?? "",
    questions:
      mode === "follow-up" ? [currentUnit.followUp] : currentUnit.questions,
  };
  if (mode === "practice" || mode === "follow-up") {
    return (
      <>
        <QuizRunner
          key={mode}
          quiz={quiz}
          exam={false}
          minutes={0}
          reference={
            mode === "practice" && unit.subject === "ELA"
              ? unit.example
              : undefined
          }
          cancel={() => {
            quizExit.requestLeave(() =>
              setMode(mode === "follow-up" ? "result" : "lesson"),
            );
          }}
          finish={(answers) => {
            if (mode === "follow-up") {
              setResult({
                correct: Number(answers[0] === currentUnit.followUp.answer),
                total: 1,
                practiceAgain: false,
              });
            } else {
              const { attempt, wrong } = quizOutcome(
                quiz,
                answers,
                currentUnit,
              );
              set((old) => ({
                ...old,
                attempts: [...old.attempts, attempt],
                mistakes: appendQuizMistakes(old.mistakes, wrong),
              }));
              setResult({
                correct: attempt.correct,
                total: attempt.total,
                practiceAgain: wrong.length > 0,
                completedPractice: true,
              });
            }
            setMode("result");
          }}
        />
        {notepad}
      </>
    );
  }
  return (
    <>
      <div className="toolbar">
        <button onClick={() => go("Study Library")}>Back to library</button>
      </div>
      <Section title={unit.title}>
        <p className="eyebrow">
          Grade {unit.grade} · {unit.subject}
        </p>
        {mode === "result" && result ? (
          <>
            <h3>
              Score: {result.correct}/{result.total}
            </h3>
            {result.practiceAgain && (
              <p>Missed questions are saved to your Mistake bank.</p>
            )}
            {result.completedPractice && (
              <button className="primary" onClick={() => setMode("follow-up")}>
                Try the follow-up question
              </button>
            )}
            <button onClick={() => setMode("lesson")}>Review lesson</button>
          </>
        ) : (
          <>
            <p>{unit.lesson}</p>
            <h3 className="lesson-example">{unit.exampleTitle}</h3>
            <p>{unit.example}</p>
            <button className="primary" onClick={() => setMode("practice")}>
              Start practice
            </button>
          </>
        )}
      </Section>
      {notepad}
    </>
  );
}

export function Quizzes() {
  const {
    s,
    set,
    subject,
    pro,
    form,
    notify,
    go,
    wallet,
    walletAction,
    quizExit,
  } = useApp();
  const [active, setActive] = useState<{
    quiz: Quiz;
    exam: boolean;
    minutes: number;
  } | null>(null);
  const [result, setResult] = useState<
    (Attempt & { bonusId?: string; missed?: MissedQuestion[] }) | null
  >(null);
  const [adaptive, setAdaptive] = useState(false);
  const quizzes = s.quizzes.filter(
    (x) => subject === "all" || x.subject === subject,
  );
  function questionForm(quiz?: Quiz) {
    if (!s.subjects.length) {
      notify("Create a subject first.");
      return;
    }
    form({
      title: quiz ? "Add a question" : "Create a manual quiz",
      fields: [
        ...(!quiz
          ? [
              { name: "title", label: "Quiz title" },
              subjectField(s, subject === "all" ? undefined : subject),
            ]
          : []),
        { name: "prompt", label: "Question", type: "textarea" },
        ...["a", "b", "c", "d"].map((x, i) => ({
          name: x,
          label: "Option " + (i + 1),
        })),
        {
          name: "answer",
          label: "Correct answer",
          options: [0, 1, 2, 3].map((i) => ({
            value: String(i),
            label: "Option " + (i + 1),
          })),
        },
        { name: "explanation", label: "Explanation", type: "textarea" },
        { name: "topic", label: "Topic" },
      ],
      save: (d) => {
        const q: Question = {
          id: uid(),
          prompt: d.prompt,
          options: [d.a, d.b, d.c, d.d],
          answer: Number(d.answer),
          explanation: d.explanation,
          topic: d.topic,
        };
        set((old) => ({
          ...old,
          quizzes: quiz
            ? old.quizzes.map((x) =>
                x.id === quiz.id ? { ...x, questions: [...x.questions, q] } : x,
              )
            : [
                ...old.quizzes,
                {
                  id: uid(),
                  title: d.title,
                  subject: d.subject,
                  questions: [q],
                },
              ],
        }));
      },
    });
  }
  function start(quiz: Quiz, exam = false, minutes = 10) {
    const norm = (t: string) => t.trim().toLowerCase();
    const rateForTopic = (topic: string) => {
      const target = norm(topic);
      if (!target) return null;
      let right = 0;
      let total = 0;
      for (const a of s.attempts) {
        for (const t of a.topics) {
          if (norm(t.topic) === target) {
            total++;
            if (t.correct) right++;
          }
        }
      }
      return total ? Math.round((right / total) * 100) : null;
    };
    const rateFor = (q: Question) => {
      const resolved = resolveQuestionTopic(
        {
          topic: q.topic,
          prompt: q.prompt,
          answer: q.options[q.answer],
          explanation: q.explanation,
        },
        quiz.title,
      );
      return rateForTopic(resolved) ?? rateForTopic(q.topic) ?? 50;
    };
    const questions =
      adaptive && pro
        ? [...quiz.questions].sort((a, b) => rateFor(a) - rateFor(b))
        : quiz.questions;
    setResult(null);
    setActive({ quiz: { ...quiz, questions }, exam, minutes });
  }
  function complete(quiz: Quiz, answers: (number | null)[]) {
    const { attempt, wrong, missed } = quizOutcome(quiz, answers);
    set((old) => ({
      ...old,
      attempts: [...old.attempts, attempt],
      mistakes: appendQuizMistakes(old.mistakes, wrong),
    }));
    setResult({
      ...attempt,
      missed,
      bonusId:
        answers.length && answers.every((answer) => answer !== null)
          ? quiz.id
          : undefined,
    });
    setActive(null);
  }
  if (active)
    return (
      <QuizRunner
        key={active.quiz.id + String(active.exam)}
        {...active}
        finish={(answers) => complete(active.quiz, answers)}
        cancel={() => {
          quizExit.requestLeave(() => setActive(null));
        }}
      />
    );
  const bonus =
    wallet && result?.bonusId ? (
      <QuizBonus key={result.bonusId} id={result.bonusId} act={walletAction} />
    ) : null;
  if (pro && result && (subject === "all" || subject === result.subject)) {
    const resultQuiz = s.quizzes.find((q) => q.id === result.quiz);
    return (
      <QuizDebrief
        attempt={result}
        bonus={bonus}
        title={resultQuiz?.title ?? "Quiz result"}
        missed={result.missed}
        questions={resultQuiz?.questions}
        plans={s.plans}
        add={(plan) =>
          set((old) =>
            old.plans.some((p) => p.id === plan.id)
              ? old
              : { ...old, plans: [...old.plans, plan] },
          )
        }
        openPlanner={(plan) =>
          go("Planner", { day: plan.date, subject: plan.subject })
        }
        close={() => setResult(null)}
      />
    );
  }
  const latest = new Map(s.attempts.map((a) => [a.quiz, a]));
  return (
    <>
      <div className="toolbar">
        <div className="row">
          <button onClick={() => go("Class pacing")}>Quiz Battle</button>
          <button
            onClick={() =>
              pro
                ? setAdaptive(!adaptive)
                : notify("Adaptive practice is in Pro.")
            }
          >
            <Zap size={15} />
            {adaptive && pro ? "Weak topics first" : "Adaptive order"}
            {!pro && <Lock size={12} />}
          </button>
          <button
            onClick={() => {
              if (!pro) {
                notify("The exam simulator is a Pro feature.");
                return;
              }
              if (!quizzes.length) {
                notify("Create a quiz first.");
                return;
              }
              form({
                title: "Set up your exam",
                fields: [
                  {
                    name: "quiz",
                    label: "Question bank",
                    options: quizzes.map((q) => ({
                      value: q.id,
                      label:
                        q.title +
                        " · " +
                        countLabel(q.questions.length, "question"),
                    })),
                  },
                  {
                    name: "minutes",
                    label: "Time limit in minutes",
                    type: "number",
                    value: 10,
                    min: 1,
                    max: 180,
                  },
                ],
                save: (d) =>
                  start(
                    quizzes.find((x) => x.id === d.quiz)!,
                    true,
                    Number(d.minutes),
                  ),
              });
            }}
          >
            <Clock size={15} />
            Exam simulator{!pro && <Lock size={12} />}
          </button>
        </div>
        <button className="primary" onClick={() => questionForm()}>
          <Plus size={16} />
          Create quiz
        </button>
      </div>
      {!pro && result && (
        <div className="result-banner">
          <GraduationCap size={30} />
          <div>
            <h2>
              {result.correct} / {result.total} ·{" "}
              {Math.round((result.correct / result.total) * 100)}%
            </h2>
            <p>
              Progress, not perfection. Missed questions are saved in your
              mistake bank.
            </p>
            {bonus}
          </div>
          <button
            className="icon-button"
            aria-label="Dismiss results"
            onClick={() => setResult(null)}
          >
            <X size={18} />
          </button>
        </div>
      )}
      <div className="grid-two">
        {quizzes.map((q) => (
          <Section
            key={q.id}
            title={q.title}
            action={
              <Tag color={s.subjects.find((x) => x.id === q.subject)?.color}>
                {subjectName(s, q.subject)}
              </Tag>
            }
          >
            <p className="muted">
              {countLabel(q.questions.length, "question")} ·{" "}
              {countLabel(
                s.attempts.filter((a) => a.quiz === q.id).length,
                "attempt",
              )}
            </p>
            <div className="quiz-topics">
              {[...new Set(q.questions.map((x) => x.topic))]
                .slice(0, 3)
                .map((t) => (
                  <span key={t}>{t}</span>
                ))}
            </div>
            <div className="row">
              <button className="primary" onClick={() => start(q)}>
                Start practice <ArrowRight size={16} />
              </button>
              <button onClick={() => questionForm(q)}>Add question</button>
              <button
                className="icon-button"
                aria-label={"Delete " + q.title}
                onClick={() => {
                  if (
                    confirmEdit(
                      notify,
                      "Delete this quiz? Previous results will remain.",
                    )
                  )
                    set((old) => ({
                      ...old,
                      quizzes: old.quizzes.filter((x) => x.id !== q.id),
                    }));
                }}
              >
                <Trash2 size={15} />
              </button>
            </div>
            {pro && latest.has(q.id) && (
              <button
                className="text-link"
                onClick={() => setResult(latest.get(q.id)!)}
              >
                View latest debrief{" "}
                <ArrowUpRight size={14} aria-hidden="true" />
              </button>
            )}
          </Section>
        ))}
      </div>
      {!quizzes.length && (
        <Empty
          title="See what’s sticking"
          description="Create a manual quiz or make a study set from your notes."
        />
      )}
      <p className="muted small">
        Adaptive order brings your lowest-scoring topics first. AI studio
        adjusts generated practice difficulty to your recent scores.
      </p>
    </>
  );
}

function QuizRunner({
  quiz,
  exam,
  minutes,
  finish,
  cancel,
  reference,
}: {
  quiz: Quiz;
  exam: boolean;
  minutes: number;
  finish: (a: (number | null)[]) => void;
  cancel: () => void;
  reference?: string;
}) {
  const [i, setI] = useState(0);
  const [answers, setAnswers] = useState<(number | null)[]>(() =>
    quiz.questions.map(() => null),
  );
  const [checked, check] = useState(false);
  const { quizExit } = useApp();
  const hasProgress = exam || answers.some((answer) => answer !== null);
  useEffect(() => {
    if (hasProgress) return quizExit.protect();
  }, [quizExit, hasProgress]);
  const [seconds, setSeconds] = useState(minutes * 60);
  const deadline = useRef(Date.now() + minutes * 60000);
  const done = useRef(false);
  const latest = useRef(answers);
  latest.current = answers;
  const finishRef = useRef(finish);
  finishRef.current = finish;
  function end() {
    if (done.current) return;
    done.current = true;
    finishRef.current(latest.current);
  }
  useEffect(() => {
    if (!exam) return;
    const id = setInterval(() => {
      const left = Math.max(
        0,
        Math.ceil((deadline.current - Date.now()) / 1000),
      );
      setSeconds(left);
      if (left === 0) end();
    }, 250);
    return () => clearInterval(id);
  }, [exam]);
  const q = quiz.questions[i];
  if (!q) return null;
  return (
    <div className="study-center">
      <div className="toolbar">
        <button onClick={cancel}>
          <ChevronLeft size={16} />
          Leave quiz
        </button>
        <Tag>
          {exam ? "Exam · " : ""}
          {i + 1} / {quiz.questions.length}
        </Tag>
        {exam && (
          <strong aria-live="off">
            {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
          </strong>
        )}
      </div>
      <div className="progress-track">
        <div style={{ width: ((i + 1) / quiz.questions.length) * 100 + "%" }} />
      </div>
      <section className="quiz-run panel">
        <p className="eyebrow">{q.topic}</p>
        {reference && (
          <details open>
            <summary>Reading passage</summary>
            <p>{reference}</p>
          </details>
        )}
        <h2>{q.prompt}</h2>
        <div className="choices">
          {q.options.map((o, n) => (
            <button
              key={n}
              className={
                "choice " +
                (answers[i] === n ? "chosen " : "") +
                (checked && n === q.answer
                  ? "correct "
                  : checked && answers[i] === n
                    ? "incorrect"
                    : "")
              }
              disabled={checked}
              aria-pressed={answers[i] === n}
              onClick={() =>
                setAnswers((a) => a.map((v, j) => (j === i ? n : v)))
              }
            >
              <span>{String.fromCharCode(65 + n)}</span>
              {o}
              {checked && n === q.answer && <Check size={18} />}
            </button>
          ))}
        </div>
        {checked && (
          <div className="feedback">
            <strong>
              {answers[i] === q.answer
                ? "That’s it. Nicely done."
                : "A chance to learn something new."}
            </strong>
            <p>
              {q.explanation ||
                "The correct answer is " + q.options[q.answer] + "."}
            </p>
          </div>
        )}
        <button
          className="primary wide"
          disabled={answers[i] === null}
          onClick={() => {
            if (!exam && !checked) {
              check(true);
              return;
            }
            if (i === quiz.questions.length - 1) end();
            else {
              setI(i + 1);
              check(false);
            }
          }}
        >
          {!exam && !checked
            ? "Check answer"
            : i === quiz.questions.length - 1
              ? "Finish quiz"
              : "Next question"}
          <ArrowRight size={16} />
        </button>
      </section>
    </div>
  );
}
