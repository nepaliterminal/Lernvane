import { lazy, useState } from "react";
import {
  BookOpen,
  Check,
  Clock,
  Plus,
  Target,
  Trash2,
  TrendingUp,
} from "lucide-react";
import { uid, today, dateIn, gradeAverage, mastery } from "./model";
import { appendQuizMistakes } from "./learning.js";
import RecallPractice from "./RecallPractice";
import LazyStudyTool from "./LazyStudyTool";
import { countLabel } from "./countLabel";
import { attemptLabels } from "./quizOutcome";
import {
  WithStudyUnits,
  useApp,
  subjectName,
  dateLabel,
  Empty,
  Tag,
  Section,
  ProGate,
  subjectField,
} from "./WorkspaceUI";

const GradeOutlook = lazy(() => import("./GradeOutlook"));

const GradedTestImport = lazy(() => import("./GradedTestImport"));

export function Mistakes() {
  const { s, set, subject, form, pro, settings, makeSet, notify, go } =
    useApp();
  const [resolved, showResolved] = useState(false);
  const [unit, setUnit] = useState("");
  const listed = s.mistakes.filter(
    (m) =>
      (subject === "all" || m.subject === subject) && m.resolved === resolved,
  );
  const units = [
    ...new Set(listed.map((m) => m.unit).filter(Boolean)),
  ] as string[];
  const mistakes = units.includes(unit)
    ? listed.filter((m) => m.unit === unit)
    : listed;
  const importer = (
    <GradedTestImport
      subjects={s.subjects}
      defaultSubject={subject}
      curriculum={s.curriculum}
      aiOn={settings.provider !== "offline"}
      file={(found) => {
        const added =
          appendQuizMistakes(s.mistakes, found).length - s.mistakes.length;
        set((old) => ({
          ...old,
          mistakes: appendQuizMistakes(old.mistakes, found),
        }));
        showResolved(false);
        notify(
          added
            ? `${added} ${added === 1 ? "mistake" : "mistakes"} filed in your Mistake bank.`
            : "These mistakes are already in your Mistake bank.",
        );
        return added;
      }}
      addQuiz={(quiz) => {
        set((old) => ({ ...old, quizzes: [...old.quizzes, quiz] }));
        notify("Fix-it quiz saved. Start it from Quizzes.");
        go("Quizzes", { subject: quiz.subject });
      }}
      addCards={(cards) => {
        const added = pro
          ? cards
          : cards.slice(0, Math.max(0, 100 - s.cards.length));
        if (!added.length) {
          notify("Free includes up to 100 flashcards.");
          return false;
        }
        set((old) => ({ ...old, cards: [...old.cards, ...added] }));
        notify(
          added.length < cards.length
            ? `${added.length} of ${countLabel(cards.length, "flashcard")} added. Free includes up to 100.`
            : `${countLabel(added.length, "flashcard")} added and due today.`,
        );
        return true;
      }}
      aiPractice={(notes, sub, title) => makeSet(notes, sub, title, true)}
    />
  );
  const bank = (
    <>
      <div className="toolbar">
        <div className="segmented">
          <button
            className={!resolved ? "selected" : ""}
            onClick={() => showResolved(false)}
          >
            To revisit
          </button>
          <button
            className={resolved ? "selected" : ""}
            onClick={() => showResolved(true)}
          >
            Understood
          </button>
        </div>
        <button
          className="primary"
          disabled={!s.subjects.length}
          onClick={() =>
            form({
              title: "Something to revisit",
              fields: [
                subjectField(s, subject === "all" ? undefined : subject),
                {
                  name: "question",
                  label: "Question or concept",
                  type: "textarea",
                },
                { name: "answer", label: "Correct answer", type: "textarea" },
                {
                  name: "explanation",
                  label: "What I learned",
                  type: "textarea",
                  required: false,
                },
              ],
              save: (d) =>
                set((old) => ({
                  ...old,
                  mistakes: [
                    ...old.mistakes,
                    {
                      id: uid(),
                      subject: d.subject,
                      question: d.question,
                      answer: d.answer,
                      explanation: d.explanation,
                      resolved: false,
                    },
                  ],
                })),
            })
          }
        >
          <Plus size={16} />
          Add a learning moment
        </button>
      </div>
      {units.length > 0 && (
        <div
          className="unit-filter"
          role="group"
          aria-label="Filter by curriculum unit"
        >
          <button
            className={!units.includes(unit) ? "selected" : ""}
            aria-pressed={!units.includes(unit)}
            onClick={() => setUnit("")}
          >
            All units
          </button>
          {units.map((u) => (
            <button
              key={u}
              className={unit === u ? "selected" : ""}
              aria-pressed={unit === u}
              onClick={() => setUnit(u)}
            >
              {u} · {listed.filter((m) => m.unit === u).length}
            </button>
          ))}
        </div>
      )}
      <div className="grid-two">
        {mistakes.map((m) => (
          <Section
            key={m.id}
            title={m.question}
            action={<Tag>{subjectName(s, m.subject)}</Tag>}
          >
            {(m.unit || m.source) && (
              <div className="mistake-meta">
                {m.unit && <Tag color="lavender">{m.unit}</Tag>}
                {m.source && <Tag color="peach">From {m.source}</Tag>}
              </div>
            )}
            <div className="answer-block">
              <span className="tiny-caps">THE IDEA TO TAKE WITH YOU</span>
              <p>{m.answer}</p>
            </div>
            <p className="muted">{m.explanation}</p>
            <div className="row">
              <button
                onClick={() =>
                  set((old) => ({
                    ...old,
                    mistakes: old.mistakes.map((x) =>
                      x.id === m.id ? { ...x, resolved: !x.resolved } : x,
                    ),
                  }))
                }
              >
                <Check size={16} />
                {resolved ? "Revisit again" : "I understand this now"}
              </button>
              <button
                className="icon-button"
                aria-label="Delete learning moment"
                onClick={() =>
                  set((old) => ({
                    ...old,
                    mistakes: old.mistakes.filter((x) => x.id !== m.id),
                  }))
                }
              >
                <Trash2 size={16} />
              </button>
            </div>
          </Section>
        ))}
      </div>
      {!mistakes.length && (
        <Empty
          title={
            resolved
              ? "Understanding takes practice"
              : "A fresh page, not a perfect score"
          }
          description={
            resolved
              ? "Mark a learning moment as understood when you’re ready."
              : "Missed quiz questions land here automatically. Import a graded test or add one yourself."
          }
        />
      )}
    </>
  );
  const practice =
    pro && !resolved ? (
      <RecallPractice
        key={subject}
        items={mistakes}
        quizzes={s.quizzes}
        subjectName={(id) => subjectName(s, id)}
        resolve={(id) =>
          set((old) => ({
            ...old,
            mistakes: old.mistakes.map((m) =>
              m.id === id ? { ...m, resolved: true } : m,
            ),
          }))
        }
      >
        {bank}
      </RecallPractice>
    ) : (
      bank
    );
  return (
    <>
      {importer}
      {practice}
    </>
  );
}

export function Insights() {
  const { s, set, subject, form } = useApp();
  const [target, setTarget] = useState(85);
  const [finalWeight, setFinalWeight] = useState("30");
  const attempts = s.attempts.filter(
    (a) => subject === "all" || a.subject === subject,
  );
  const grades = s.grades.filter(
    (a) => subject === "all" || a.subject === subject,
  );
  const topics = mastery(attempts);
  const total = attempts.reduce((n, a) => n + a.total, 0);
  const right = attempts.reduce((n, a) => n + a.correct, 0);
  const last7 = Array.from({ length: 7 }, (_, i) => dateIn(i - 6));
  const daily = last7.map((d) =>
    s.sessions.filter((x) => x.date === d).reduce((n, x) => n + x.minutes, 0),
  );
  const max = Math.max(s.goal, ...daily, 1);
  const avg = gradeAverage(grades);
  return (
    <>
      <div className="stat-grid">
        <div className="stat">
          <span className="stat-icon sage">
            <TrendingUp size={18} />
          </span>
          <p>Quiz accuracy</p>
          <strong>
            {total ? Math.round((right / total) * 100) + "%" : "—"}
          </strong>
          <span>
            {countLabel(attempts.length, "quiz", "quizzes")} completed
          </span>
        </div>
        <div className="stat">
          <span className="stat-icon lavender">
            <Clock size={18} />
          </span>
          <p>This week’s focus</p>
          <strong>
            {daily.reduce((a, b) => a + b, 0)}
            <small> min</small>
          </strong>
          <span>Across all subjects</span>
        </div>
        <div className="stat">
          <span className="stat-icon peach">
            <Target size={18} />
          </span>
          <p>Grade average</p>
          <strong>{grades.length ? avg.toFixed(1) + "%" : "—"}</strong>
          <span>Weighted across selected grades</span>
        </div>
      </div>
      <Section
        title="Study minutes this week"
        action={<span className="muted small">Last 7 days · all subjects</span>}
      >
        <div
          className="bar-chart"
          role="img"
          aria-label={"Study minutes over last seven days: " + daily.join(", ")}
        >
          {last7.map((d, i) => (
            <div className="bar-column" key={d}>
              <strong>
                {daily[i]}
                <small>m</small>
              </strong>
              <div className="bar-space">
                <div
                  style={{ height: Math.max(2, (daily[i] / max) * 100) + "%" }}
                  className={d === today() ? "today" : ""}
                />
              </div>
              <span>
                {new Date(d + "T12:00:00").toLocaleDateString(undefined, {
                  weekday: "short",
                })}
              </span>
            </div>
          ))}
        </div>
      </Section>
      <Section
        title="Grade calculator"
        action={
          <button
            onClick={() =>
              form({
                title: "Add a grade",
                description:
                  "Weights can be percentages or relative weights. For final-grade scenarios, use percentages of the course total.",
                fields: [
                  subjectField(s, subject === "all" ? undefined : subject),
                  { name: "title", label: "Assessment name" },
                  {
                    name: "score",
                    label: "Score (%)",
                    type: "number",
                    min: 0,
                    max: 100,
                  },
                  {
                    name: "weight",
                    label: "Weight (%)",
                    type: "number",
                    min: 0.1,
                    max: 100,
                  },
                ],
                save: (d) =>
                  set((old) => ({
                    ...old,
                    grades: [
                      ...old.grades,
                      {
                        id: uid(),
                        subject: d.subject,
                        title: d.title,
                        score: Number(d.score),
                        weight: Number(d.weight),
                      },
                    ],
                  })),
              })
            }
            disabled={!s.subjects.length}
          >
            <Plus size={15} />
            Add grade
          </button>
        }
      >
        <div className="grade-list">
          {grades.map((g) => (
            <div className="grade-row" key={g.id}>
              <div>
                <strong>{g.title}</strong>
                <p>{subjectName(s, g.subject)}</p>
              </div>
              <span>{g.weight}% weight</span>
              <strong>{g.score}%</strong>
              <button
                className="icon-button"
                aria-label={"Delete " + g.title}
                onClick={() =>
                  set((old) => ({
                    ...old,
                    grades: old.grades.filter((x) => x.id !== g.id),
                  }))
                }
              >
                <Trash2 size={15} />
              </button>
            </div>
          ))}
        </div>
        {!grades.length && (
          <p className="muted">
            Add your assessments to calculate a weighted average.
          </p>
        )}
      </Section>
      <div className="grid-two">
        <Section title="Topic mastery" action={<Tag color="lavender">Pro</Tag>}>
          <ProGate title="Find your next lightbulb moment">
            {topics.length ? (
              topics.map((t) => (
                <div className="mastery-row" key={t.topic}>
                  <div>
                    <strong>{t.topic}</strong>
                    <span>
                      {t.value}% · {countLabel(t.total, "answer")}
                    </span>
                  </div>
                  <div className="progress-track">
                    <div style={{ width: t.value + "%" }} />
                  </div>
                </div>
              ))
            ) : (
              <p className="muted">
                Complete a quiz to discover which topics need a little more
                attention.
              </p>
            )}
          </ProGate>
        </Section>
        <Section
          title="Grade predictions"
          action={<Tag color="lavender">Pro</Tag>}
        >
          <ProGate title="See what’s possible">
            {subject === "all" ? (
              <p className="muted">
                Select one subject above for a meaningful course-grade
                prediction.
              </p>
            ) : (
              <>
                <label className="field">
                  Target course grade: {target}%
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={target}
                    onChange={(e) => setTarget(Number(e.target.value))}
                  />
                </label>
                <label className="field">
                  Remaining assessment weight (%)
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="any"
                    value={finalWeight}
                    onChange={(e) => setFinalWeight(e.target.value)}
                  />
                </label>
                <GradeOutlook
                  key={subject}
                  grades={grades}
                  target={target}
                  remaining={Number(finalWeight)}
                  average={avg}
                />
              </>
            )}
          </ProGate>
        </Section>
      </div>
      <Section
        title="Your knowledge map"
        action={<Tag color="lavender">Pro</Tag>}
      >
        <ProGate title="Connect the dots">
          <div className="knowledge-map">
            {s.subjects
              .filter((x) => subject === "all" || x.id === subject)
              .map((x) => {
                const qs = s.quizzes
                  .filter((q) => q.subject === x.id)
                  .flatMap((q) => q.questions);
                const ts = [...new Set(qs.map((q) => q.topic))];
                return (
                  <div className="knowledge-branch" key={x.id}>
                    <div className={"knowledge-root " + x.color}>
                      <BookOpen size={18} />
                      {x.name}
                    </div>
                    <div className="knowledge-leaves">
                      {ts.length ? (
                        ts.map((t) => (
                          <div key={t}>
                            <span className="map-connector" />
                            <span>{t}</span>
                            <Tag>
                              {topics.find((a) => a.topic === t)?.value ?? "—"}%
                            </Tag>
                          </div>
                        ))
                      ) : (
                        <p className="muted">
                          Add quiz topics to grow this branch.
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
          </div>
        </ProGate>
      </Section>
      <Section
        title="Learning history"
        action={<Tag color="lavender">Pro</Tag>}
      >
        <ProGate title="Understand your learning, in detail">
          <div className="grade-list">
            {attempts.length > 0 && (
              <LazyStudyTool>
                <WithStudyUnits>
                  {({ findStudyUnit }) =>
                    attempts
                      .slice(-15)
                      .reverse()
                      .map((a) => {
                        const { title, subject } = attemptLabels(
                          a,
                          s.quizzes.find((q) => q.id === a.quiz)?.title,
                          subjectName(s, a.subject),
                          findStudyUnit(a.quiz),
                        );
                        return (
                          <div className="grade-row" key={a.id}>
                            <strong>{title}</strong>
                            <span>
                              {subject} · {dateLabel(a.date)}
                            </span>
                            <strong>
                              {a.correct}/{a.total} ·{" "}
                              {Math.round((a.correct / a.total) * 100)}%
                            </strong>
                          </div>
                        );
                      })
                  }
                </WithStudyUnits>
              </LazyStudyTool>
            )}
          </div>
          {!attempts.length && (
            <p className="muted">Your quiz results will appear here.</p>
          )}
        </ProGate>
      </Section>
    </>
  );
}
