import React, { lazy } from "react";
import {
  ArrowUpRight,
  ArrowRight,
  BookOpen,
  ChevronRight,
  Clock,
  Flame,
  MessageCircle,
  Plus,
  Star,
  Target,
  NotebookPen,
  Layers,
  Brain,
  Play,
} from "lucide-react";
import { State, Note, today, streak } from "./model";
import { isCardDue, recentNotes } from "./learning.js";
import { StudyShortcuts } from "./StudyLaunchpad";
import type { StudyUnit } from "./study-library/units";
import LazyMode from "./LazyMode.tsx";
import LazyStudyTool from "./LazyStudyTool";
import { countLabel } from "./countLabel";
import { StudyDesk } from "./sunset/StudyDesk";
import {
  WithStudyUnits,
  useApp,
  subjectName,
  dateLabel,
  Section,
} from "./WorkspaceUI";

const ProDesk = lazy(() => import("./ProDesk"));

export function Overview({
  openStep,
  folder,
  selectFolder,
}: {
  folder: string;
  selectFolder: (id: string) => void;
  openStep: (page: string, day?: string) => void;
}) {
  const { s, set, go, form, pro, wallet, demo } = useApp();
  const minutes = s.sessions
    .filter((x) => x.date === today())
    .reduce((n, x) => n + x.minutes, 0);
  const tasks = s.assignments
    .filter((x) => !x.done)
    .sort((a, b) => a.due.localeCompare(b.due));
  const due = s.cards.filter((x) => isCardDue(x.due, today())).length;
  const streakDays = wallet?.streak ?? streak(s.sessions);
  const progress = Math.min(100, (minutes / s.goal) * 100);
  const recent = recentNotes(s.notes);
  return (
    <>
      <StudyDesk
        key={folder}
        s={s}
        selected={folder}
        select={selectFolder}
        go={go}
        demo={demo}
      />
      <LazyMode
        s={s}
        set={set}
        go={go}
        today={today()}
        selectedSubject={folder}
      />
      <LazyStudyTool>
        {s.libraryUnit ? (
          <WithStudyUnits>
            {({ findStudyUnit }) => (
              <LibraryResume unit={findStudyUnit(s.libraryUnit)} />
            )}
          </WithStudyUnits>
        ) : (
          <LibraryResume />
        )}
      </LazyStudyTool>
      {pro && (
        <LazyStudyTool>
          <ProDesk state={s} open={openStep} />
        </LazyStudyTool>
      )}
      <MobileHome minutes={minutes} due={due} tasks={tasks} recent={recent} />
      <div className="overview-layout desktop-overview">
        <div className="overview-main">
          <div className="stat-grid">
            <div className="stat">
              <span className="stat-icon sage">
                <Clock size={18} />
              </span>
              <p>Study time today</p>
              <strong>
                {minutes}
                <small> min</small>
              </strong>
              <span>
                {Math.max(0, s.goal - minutes)} min to your daily goal
              </span>
            </div>
            <div className="stat">
              <span className="stat-icon peach">
                <Flame size={18} />
              </span>
              <p>{wallet ? "Crams streak" : "Current streak"}</p>
              <strong>
                {streakDays}
                <small> {streakDays === 1 ? "day" : "days"}</small>
              </strong>
              <span>Consecutive study days</span>
            </div>
            <div className="stat">
              <span className="stat-icon lavender">
                <Layers size={18} />
              </span>
              <p>Cards to review</p>
              <strong>
                {due}
                <small> {due === 1 ? "card" : "cards"}</small>
              </strong>
              <button className="text-link" onClick={() => go("Flashcards")}>
                Keep them fresh <ArrowUpRight size={13} />
              </button>
            </div>
          </div>
          <StudyShortcuts go={go} />
          <Section
            title="Pick up where you left off"
            action={
              <button className="text-link" onClick={() => go("Notes")}>
                All notes <ArrowRight size={14} />
              </button>
            }
          >
            <RecentNotes notes={recent} />
            {!s.notes.length && (
              <button className="first-note" onClick={() => go("Notes")}>
                <span className="note-icon">
                  <NotebookPen size={20} aria-hidden="true" />
                </span>
                <span>
                  <strong>Start with a blank page</strong>
                  <small>
                    Your class notes, ready for the next study session.
                  </small>
                </span>
                <Plus size={18} aria-hidden="true" />
              </button>
            )}
          </Section>
        </div>
        <div className="overview-aside">
          <Section title="Daily study goal" action={<Target size={19} />}>
            <div
              className="goal-circle"
              style={{ "--progress": progress + "%" } as React.CSSProperties}
            >
              <svg viewBox="0 0 120 120">
                <circle cx="60" cy="60" r="51" className="ring-track" />
                <circle
                  cx="60"
                  cy="60"
                  r="51"
                  className="ring-value"
                  strokeDasharray={`${progress * 3.205} 320.5`}
                />
              </svg>
              <div>
                <strong>
                  {Math.round(progress)}
                  <small>%</small>
                </strong>
                <span>of your daily goal</span>
              </div>
            </div>
            <p className="goal-copy">
              {minutes} of {countLabel(s.goal, "minute")} completed.
            </p>
            <button
              className="wide"
              onClick={() =>
                form({
                  title: "Set your daily intention",
                  fields: [
                    {
                      name: "goal",
                      label: "Study minutes per day",
                      type: "number",
                      value: s.goal,
                      min: 1,
                      max: 1440,
                    },
                  ],
                  save: (d) => set((old) => ({ ...old, goal: Number(d.goal) })),
                })
              }
            >
              Adjust daily goal <ArrowUpRight size={14} />
            </button>
          </Section>
          <Section
            title="On your list"
            action={
              <button
                className="icon-button"
                aria-label="Open planner"
                onClick={() => go("Planner")}
              >
                <Plus size={18} />
              </button>
            }
          >
            <div className="task-list">
              {tasks.slice(0, 3).map((x) => (
                <div className="task" key={x.id}>
                  <button
                    className="check-box"
                    aria-label={"Complete " + x.title}
                    onClick={() =>
                      set((old) => ({
                        ...old,
                        assignments: old.assignments.map((a) =>
                          a.id === x.id ? { ...a, done: true } : a,
                        ),
                      }))
                    }
                  />
                  <div>
                    <strong>{x.title}</strong>
                    <p>
                      {subjectName(s, x.subject)} ·{" "}
                      <span className={x.due < today() ? "danger" : ""}>
                        {dateLabel(x.due)}
                      </span>
                    </p>
                  </div>
                </div>
              ))}
              {!tasks.length && (
                <p className="muted">All clear. Take a well-earned breath.</p>
              )}
            </div>
            <button className="text-link" onClick={() => go("Planner")}>
              Open your planner <ArrowRight size={14} />
            </button>
          </Section>
          <div className="quote">
            <Star size={20} />
            <p>
              “You don’t have to be great to start. You have to start to be
              great.”
            </p>
            <span>A LITTLE REMINDER FOR TODAY</span>
          </div>
        </div>
      </div>
    </>
  );
}

function LibraryResume({ unit }: { unit?: StudyUnit }) {
  const { go } = useApp();
  return (
    <section className="library-resume" aria-label="Study Library">
      <span className="library-resume-icon">
        <BookOpen size={20} aria-hidden="true" />
      </span>
      <div>
        <strong>
          {unit
            ? "A little more learning, right where you left off."
            : "Your next discovery starts here."}
        </strong>
        <p>
          {unit
            ? `Grade ${unit.grade} · ${unit.subject} · ${unit.title}`
            : "Explore the Study Library, one lesson at a time."}
        </p>
      </div>
      <button
        className="text-link"
        onClick={() =>
          go("Study Library", { subject: "all", unitId: unit?.id })
        }
      >
        {unit ? "Resume lesson" : "Browse lessons"}
        <ArrowRight size={16} aria-hidden="true" />
      </button>
    </section>
  );
}

function RecentNotes({ notes }: { notes: Note[] }) {
  const { s, go } = useApp();
  return notes.map((n) => (
    <button
      className="note-row"
      key={n.id}
      onClick={() => go("Notes", { noteId: n.id, subject: "all" })}
    >
      <span className="note-icon">
        <NotebookPen size={20} />
      </span>
      <div>
        <strong>{n.title}</strong>
        <p>
          {subjectName(s, n.subject)} <span>·</span> Updated{" "}
          {dateLabel(n.updated)}
        </p>
      </div>
      <ArrowUpRight size={17} />
    </button>
  ));
}

function MobileHome({
  minutes,
  due,
  tasks,
  recent,
}: {
  minutes: number;
  due: number;
  tasks: State["assignments"];
  recent: Note[];
}) {
  const { s, set, go, form } = useApp();
  return (
    <div className="mobile-home">
      <section className="phone-goal" aria-labelledby="phone-goal-title">
        <div className="phone-section-head">
          <h2 id="phone-goal-title">Today’s study goal</h2>
          <button
            className="text-link"
            onClick={() =>
              form({
                title: "Set your daily goal",
                fields: [
                  {
                    name: "goal",
                    label: "Study minutes per day",
                    type: "number",
                    value: s.goal,
                    min: 1,
                    max: 1440,
                  },
                ],
                save: (data) =>
                  set((old) => ({ ...old, goal: Number(data.goal) })),
              })
            }
          >
            Edit goal
          </button>
        </div>
        <p className="phone-goal-total">
          <strong>{minutes}</strong>
          <span> / {s.goal} min</span>
        </p>
        <progress
          aria-label="Daily study goal"
          value={Math.min(minutes, s.goal)}
          max={s.goal}
        />
        <p>
          {minutes >= s.goal
            ? "Daily goal reached."
            : `${countLabel(s.goal - minutes, "minute")} to go.`}
        </p>
        <button className="primary wide" onClick={() => go("Focus")}>
          <Play size={18} aria-hidden="true" />
          Start a focus session
        </button>
      </section>
      <nav className="phone-shortcuts" aria-label="Study shortcuts">
        <button onClick={() => go("Notes")}>
          <NotebookPen size={21} aria-hidden="true" />
          <span>Write a note</span>
        </button>
        <button onClick={() => go("Flashcards")}>
          <Layers size={21} aria-hidden="true" />
          <span>
            {due
              ? `Review ${due} ${due === 1 ? "card" : "cards"}`
              : "Flashcards"}
          </span>
        </button>
        <button onClick={() => go("Quizzes")}>
          <Brain size={21} aria-hidden="true" />
          <span>Practice a quiz</span>
        </button>
        <button onClick={() => go("AI studio")}>
          <MessageCircle size={21} aria-hidden="true" />
          <span>Ask AI tutor</span>
        </button>
      </nav>
      {recent.length > 0 && (
        <section className="phone-section" aria-labelledby="phone-recent-title">
          <div className="phone-section-head">
            <h2 id="phone-recent-title">Recent notes</h2>
          </div>
          <RecentNotes notes={recent} />
        </section>
      )}
      <section className="phone-section" aria-labelledby="phone-work-title">
        <div className="phone-section-head">
          <h2 id="phone-work-title">Up next</h2>
          <button className="text-link" onClick={() => go("Planner")}>
            Planner <ChevronRight size={16} aria-hidden="true" />
          </button>
        </div>
        {tasks.length ? (
          tasks.slice(0, 3).map((task) => (
            <div className="phone-task" key={task.id}>
              <button
                className="icon-button"
                aria-label={`Complete ${task.title}`}
                onClick={() =>
                  set((old) => ({
                    ...old,
                    assignments: old.assignments.map((item) =>
                      item.id === task.id ? { ...item, done: true } : item,
                    ),
                  }))
                }
              >
                <span className="phone-check" aria-hidden="true" />
              </button>
              <div>
                <strong>{task.title}</strong>
                <p>
                  {subjectName(s, task.subject)} ·{" "}
                  <span className={task.due < today() ? "danger" : ""}>
                    {dateLabel(task.due)}
                  </span>
                </p>
              </div>
            </div>
          ))
        ) : (
          <p className="phone-empty">
            No assignments waiting. Add your next deadline in Planner.
          </p>
        )}
      </section>
    </div>
  );
}
