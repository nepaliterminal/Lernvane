import { demoReadOnlyMessage } from "./demoGuard";
import { BookOpen, Plus, Trash2 } from "lucide-react";
import { Subject, uid } from "./model";
import { countLabel } from "./countLabel";
import { useApp, colors, dateLabel, Empty, confirmEdit } from "./WorkspaceUI";

export function Subjects() {
  const { s, set, pro, form, notify, demo } = useApp();
  function edit(sub?: Subject) {
    if (demo) return notify(demoReadOnlyMessage);
    if (!sub && !pro && s.subjects.length >= 5) {
      notify(
        "Free includes up to 5 subjects. Explore Pro for unlimited subjects.",
      );
      return;
    }
    form({
      title: sub ? "Edit subject" : "A new subject",
      fields: [
        { name: "name", label: "Subject name", value: sub?.name },
        {
          name: "color",
          label: "Color",
          value: sub?.color || colors[s.subjects.length % colors.length],
          options: colors.map((x) => ({ value: x, label: x })),
        },
        {
          name: "exam",
          label: "Exam date (optional)",
          type: "date",
          required: false,
          value: sub?.exam,
        },
      ],
      save: (d) =>
        set((old) => ({
          ...old,
          subjects: sub
            ? old.subjects.map((x) => (x.id === sub.id ? { ...x, ...d } : x))
            : [
                ...old.subjects,
                { id: uid(), name: d.name, color: d.color, exam: d.exam },
              ],
        })),
    });
  }
  return (
    <>
      <div className="toolbar">
        <p className="muted">
          {countLabel(s.subjects.length, "subject")} ·{" "}
          {pro ? "unlimited with Pro" : "5 allowed on Free"}
        </p>
        <button className="primary" onClick={() => edit()}>
          <Plus size={16} />
          New subject
        </button>
      </div>
      <div className="subject-grid large">
        {s.subjects.map((x) => (
          <article className={"subject-card " + x.color} key={x.id}>
            <BookOpen size={24} />
            <h2>{x.name}</h2>
            <p>
              {countLabel(
                s.notes.filter((n) => n.subject === x.id).length,
                "note",
              )}{" "}
              ·{" "}
              {countLabel(
                s.cards.filter((n) => n.subject === x.id).length,
                "card",
              )}{" "}
              ·{" "}
              {countLabel(
                s.quizzes.filter((n) => n.subject === x.id).length,
                "quiz",
                "quizzes",
              )}
            </p>
            <p>{x.exam ? "Exam: " + dateLabel(x.exam) : "No exam scheduled"}</p>
            <div className="row">
              <button onClick={() => edit(x)}>Edit subject</button>
              <button
                className="icon-button"
                aria-label={"Delete " + x.name}
                onClick={() => {
                  if (
                    confirmEdit(
                      notify,
                      "Delete " +
                        x.name +
                        " and its notes, cards, quizzes, grades, assignments, review packets and progress?",
                    )
                  )
                    set((old) => ({
                      ...old,
                      subjects: old.subjects.filter((a) => a.id !== x.id),
                      reviewPackets: old.reviewPackets?.filter(
                        (p) => p.subject !== x.id,
                      ),
                      notes: old.notes.filter((a) => a.subject !== x.id),
                      cards: old.cards.filter((a) => a.subject !== x.id),
                      quizzes: old.quizzes.filter((a) => a.subject !== x.id),
                      attempts: old.attempts.filter((a) => a.subject !== x.id),
                      grades: old.grades.filter((a) => a.subject !== x.id),
                      assignments: old.assignments.filter(
                        (a) => a.subject !== x.id,
                      ),
                      mistakes: old.mistakes.filter((a) => a.subject !== x.id),
                      plans: old.plans.filter((a) => a.subject !== x.id),
                      guides: old.guides.filter((a) => a.subject !== x.id),
                    }));
                }}
              >
                <Trash2 size={16} />
              </button>
            </div>
          </article>
        ))}
      </div>
      {!s.subjects.length && (
        <Empty
          title="What are you learning?"
          description="Create your first subject to begin."
        />
      )}
    </>
  );
}
