import { useState } from "react";
import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Plus,
  Trash2,
  Download,
} from "lucide-react";
import { Assignment, Subject, uid, today } from "./model";
import { revisionSchedule } from "./learning.js";
import { plannerCalendar } from "./plannerCalendar";
import ExamCountdowns from "./ExamCountdowns";
import { moveAssignment, shiftPlannerMonth } from "./planner.js";
import { countLabel } from "./countLabel";
import {
  useApp,
  subjectName,
  dateLabel,
  Tag,
  Section,
  ProGate,
  subjectField,
} from "./WorkspaceUI";
import { saveFile } from "./workspaceFiles";

export function Planner({ initialDay = today() }: { initialDay?: string }) {
  const { s, set, subject, pro, form, notify, go } = useApp();
  const [day, choose] = useState(initialDay);
  const month = new Date(day + "T12:00:00");
  month.setDate(1);
  const events = s.assignments.filter(
    (a) => subject === "all" || a.subject === subject,
  );
  const plans = s.plans.filter(
    (a) => subject === "all" || a.subject === subject,
  );
  const first = month.getDay();
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  function reschedule(assignment: Assignment) {
    form({
      title: "Reschedule assignment",
      description: assignment.title,
      fields: [
        { name: "due", label: "Due date", type: "date", value: assignment.due },
      ],
      save: async ({ due }) => {
        const error = await new Promise<string | void>((resolve) => {
          set((old) => {
            const assignments = moveAssignment(
              old.assignments,
              assignment,
              due,
            );
            if (typeof assignments === "string") {
              resolve(assignments);
              return old;
            }
            resolve();
            return assignments === old.assignments
              ? old
              : { ...old, assignments };
          });
        });
        if (error) return error;
        choose(due);
      },
    });
  }
  function add(plan = false, exam?: Subject) {
    if (!s.subjects.length) {
      notify("Create a subject first.");
      return;
    }
    form({
      title: exam
        ? "Plan revision for " + exam.name
        : plan
          ? "Plan a study session"
          : "Add to your planner",
      description: exam
        ? "Choose a date from today through the subject exam on " +
          exam.exam +
          "."
        : undefined,
      fields: [
        {
          name: "title",
          label: plan ? "Session intention" : "Assignment or event",
          value: exam ? exam.name + " exam revision" : undefined,
        },
        ...(exam
          ? []
          : [subjectField(s, subject === "all" ? undefined : subject)]),
        {
          name: "date",
          label: "Date",
          type: "date",
          value: exam ? today() : day,
          min: exam ? today() : undefined,
          max: exam?.exam,
        },
        ...(plan
          ? [
              {
                name: "minutes",
                label: "Minutes",
                type: "number",
                value: 25,
                min: 1,
                max: 480,
              },
            ]
          : [
              {
                name: "type",
                label: "Type",
                options: ["Assignment", "Exam", "Revision", "Event"].map(
                  (x) => ({ value: x, label: x }),
                ),
              },
            ]),
      ],
      save: async (d) => {
        if (exam && (d.date < today() || d.date > exam.exam))
          return "Choose a revision date from today through the exam.";
        set((old) =>
          plan
            ? {
                ...old,
                plans: [
                  ...old.plans,
                  {
                    id: uid(),
                    title: d.title,
                    subject: exam?.id ?? d.subject,
                    date: d.date,
                    minutes: Number(d.minutes),
                    done: false,
                  },
                ],
              }
            : {
                ...old,
                assignments: [
                  ...old.assignments,
                  {
                    id: uid(),
                    title: d.title,
                    subject: d.subject,
                    due: d.date,
                    type: d.type,
                    done: false,
                  },
                ],
              },
        );
        choose(d.date);
      },
    });
  }
  return (
    <>
      <div className="toolbar">
        <p className="muted">A plan is a kindness to your future self.</p>
        <button className="primary" onClick={() => add()}>
          <Plus size={16} />
          New assignment
        </button>
      </div>
      {pro && (
        <ExamCountdowns
          subjects={s.subjects.filter(
            (x) => subject === "all" || x.id === subject,
          )}
          plans={plans}
          today={today()}
          plan={(exam) => add(true, exam)}
          openSubjects={() => go("Subjects")}
        />
      )}
      <div className="planner-layout">
        <Section
          title={month.toLocaleDateString(undefined, {
            month: "long",
            year: "numeric",
          })}
          action={
            <div className="row">
              <button
                className="icon-button"
                aria-label="Previous month"
                onClick={() =>
                  choose((current) => shiftPlannerMonth(current, -1))
                }
              >
                <ChevronLeft size={18} />
              </button>
              <button onClick={() => choose(today())}>Today</button>
              <button
                className="icon-button"
                aria-label="Next month"
                onClick={() =>
                  choose((current) => shiftPlannerMonth(current, 1))
                }
              >
                <ChevronRight size={18} />
              </button>
            </div>
          }
        >
          <div className="calendar-grid">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
              <div className="weekday" key={d}>
                {d}
              </div>
            ))}
            {Array.from({ length: first }, (_, i) => (
              <div key={"blank" + i} />
            ))}
            {Array.from({ length: days }, (_, i) => {
              const date = [
                month.getFullYear(),
                String(month.getMonth() + 1).padStart(2, "0"),
                String(i + 1).padStart(2, "0"),
              ].join("-");
              const items = [
                ...events.filter((e) => e.due === date),
                ...plans.filter((e) => e.date === date),
              ];
              return (
                <button
                  key={date}
                  data-events={items.length || undefined}
                  className={
                    "calendar-day " +
                    (date === day ? "selected " : "") +
                    (date === today() ? "today" : "")
                  }
                  onClick={() => choose(date)}
                  aria-pressed={date === day}
                  aria-label={date + ", " + countLabel(items.length, "event")}
                >
                  <strong>{i + 1}</strong>
                  <span>
                    {items.slice(0, 2).map((x) => (
                      <i key={x.id}>{x.title}</i>
                    ))}
                    {items.length > 2 && (
                      <small>+{items.length - 2} more</small>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </Section>
        <Section
          title={dateLabel(day)}
          action={
            <button
              className="icon-button"
              aria-label="Add event on selected day"
              onClick={() => add()}
            >
              <Plus size={17} />
            </button>
          }
        >
          {events
            .filter((a) => a.due === day)
            .map((a) => (
              <div className={"task " + (a.done ? "completed" : "")} key={a.id}>
                <button
                  className={"check-box " + (a.done ? "checked" : "")}
                  aria-label={(a.done ? "Reopen " : "Complete ") + a.title}
                  onClick={() =>
                    set((old) => ({
                      ...old,
                      assignments: old.assignments.map((x) =>
                        x.id === a.id ? { ...x, done: !x.done } : x,
                      ),
                    }))
                  }
                >
                  {a.done && <Check size={13} />}
                </button>
                <div>
                  <Tag
                    color={s.subjects.find((x) => x.id === a.subject)?.color}
                  >
                    {a.type}
                  </Tag>
                  <strong>{a.title}</strong>
                  <p>{subjectName(s, a.subject)}</p>
                  <button
                    className="text-link"
                    aria-label={"Reschedule " + a.title}
                    onClick={() => reschedule(a)}
                  >
                    Reschedule
                  </button>
                </div>
                <button
                  className="icon-button"
                  aria-label={"Delete " + a.title}
                  onClick={() =>
                    set((old) => ({
                      ...old,
                      assignments: old.assignments.filter((x) => x.id !== a.id),
                    }))
                  }
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          {plans
            .filter((p) => p.date === day)
            .map((p) => (
              <div className={"task " + (p.done ? "completed" : "")} key={p.id}>
                <button
                  className={"check-box " + (p.done ? "checked" : "")}
                  aria-label={(p.done ? "Reopen " : "Complete ") + p.title}
                  onClick={() =>
                    set((old) => ({
                      ...old,
                      plans: old.plans.map((x) =>
                        x.id === p.id ? { ...x, done: !x.done } : x,
                      ),
                    }))
                  }
                >
                  {p.done && <Check size={13} />}
                </button>
                <div>
                  <strong>{p.title}</strong>
                  <p>
                    {p.minutes} min · {subjectName(s, p.subject)}
                  </p>
                </div>
                <button
                  className="icon-button"
                  aria-label={"Delete " + p.title}
                  onClick={() =>
                    set((old) => ({
                      ...old,
                      plans: old.plans.filter((x) => x.id !== p.id),
                    }))
                  }
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          {!events.some((a) => a.due === day) &&
            !plans.some((p) => p.date === day) && (
              <p className="muted">Some room to breathe. Nothing scheduled.</p>
            )}
        </Section>
      </div>
      <Section
        title="A study plan that grows with you"
        action={<Tag color="lavender">Pro</Tag>}
      >
        <ProGate title="Plan your revision with Pro">
          <p className="muted">
            Build your own sessions, or schedule spaced revision based on your
            quiz performance and exam dates.
          </p>
          <div className="row wrap">
            <button onClick={() => add(true)}>
              <Plus size={16} />
              Custom study session
            </button>
            <button
              onClick={() => {
                const generated = revisionSchedule(
                  s.subjects.filter(
                    (x) => subject === "all" || x.id === subject,
                  ),
                  s.attempts,
                ).map((p: any) => ({ ...p, id: uid() }));
                set((old) => ({
                  ...old,
                  plans: [
                    ...old.plans,
                    ...generated.filter(
                      (p: any) =>
                        !old.plans.some(
                          (x) =>
                            x.subject === p.subject &&
                            x.date === p.date &&
                            x.title === p.title,
                        ),
                    ),
                  ],
                }));
                notify(
                  "Revision sessions added to your calendar. Weaker subjects receive shorter review intervals.",
                );
              }}
            >
              <CalendarDays size={16} />
              Schedule revision automatically
            </button>
          </div>
          <p className="muted">
            Export unfinished assignments and sessions from today onward. The
            file uses your subject filter and imports as all-day events. Later
            changes won’t sync.
          </p>
          <button
            onClick={() => {
              const calendar = plannerCalendar(
                events,
                plans,
                s.subjects,
                today(),
              );
              if (!calendar)
                return notify(
                  "No unfinished items from today onward for this subject selection.",
                );
              saveFile(
                "lernvane-planner.ics",
                calendar,
                "text/calendar;charset=utf-8",
              );
            }}
          >
            <Download size={16} />
            Export upcoming calendar (.ics)
          </button>
          <div className="plan-list">
            {plans
              .filter((p) => !p.done)
              .sort((a, b) => a.date.localeCompare(b.date))
              .slice(0, 12)
              .map((p) => (
                <div className="plan-row" key={p.id}>
                  <CalendarDays size={17} />
                  <strong>{p.title}</strong>
                  <span>
                    {dateLabel(p.date)} · {p.minutes} min
                  </span>
                </div>
              ))}
          </div>
        </ProGate>
      </Section>
      <Section title="Upcoming assignments">
        <div className="assignment-table">
          {events
            .filter((a) => !a.done)
            .sort((a, b) => a.due.localeCompare(b.due))
            .map((a) => (
              <div key={a.id}>
                <strong>{a.title}</strong>
                <span>{subjectName(s, a.subject)}</span>
                <span className={a.due < today() ? "danger" : ""}>
                  {dateLabel(a.due)}
                </span>
                <button
                  onClick={() =>
                    set((old) => ({
                      ...old,
                      assignments: old.assignments.map((x) =>
                        x.id === a.id ? { ...x, done: true } : x,
                      ),
                    }))
                  }
                >
                  Complete
                </button>
              </div>
            ))}
        </div>
        {!events.some((a) => !a.done) && (
          <p className="muted">You’re all caught up.</p>
        )}
      </Section>
    </>
  );
}
