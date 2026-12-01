import type { StudyPlan, Subject } from "./model";
import { examCountdowns } from "./examCountdown";
import "./exam-countdowns.css";

export default function ExamCountdowns({
  subjects,
  plans,
  today,
  plan,
  openSubjects,
}: {
  subjects: Subject[];
  plans: StudyPlan[];
  today: string;
  plan: (subject: Subject) => void;
  openSubjects: () => void;
}) {
  const exams = examCountdowns(subjects, plans, today);
  return (
    <section
      className="panel exam-countdowns"
      aria-labelledby="exam-countdowns-title"
    >
      <p className="tiny-caps">Lernvane Pro · Revision planner</p>
      <h2 id="exam-countdowns-title">Exam countdown</h2>
      {exams.length ? (
        <>
          <p className="muted">
            Your subject exam dates and the revision still scheduled from today
            through each exam.
          </p>
          <ul>
            {exams.map(({ subject, days, sessions, minutes }) => (
              <li key={subject.id}>
                <div>
                  <strong>{subject.name}</strong>
                  <p>
                    <time dateTime={subject.exam}>
                      {new Date(subject.exam + "T12:00:00").toLocaleDateString(
                        undefined,
                        { month: "short", day: "numeric", year: "numeric" },
                      )}
                    </time>
                    {" · "}
                    {days === 0
                      ? "Exam today"
                      : days === 1
                        ? "Exam tomorrow"
                        : days + " days left"}
                  </p>
                  <small>
                    {sessions
                      ? `${minutes} min planned · ${sessions} ${sessions === 1 ? "session" : "sessions"}`
                      : "No revision sessions planned"}
                  </small>
                </div>
                <button
                  aria-label={"Plan revision for " + subject.name}
                  onClick={() => plan(subject)}
                >
                  Plan revision
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <>
          <p className="muted">
            No upcoming subject exam dates in this view. Add an exam date to a
            subject to start its countdown.
          </p>
          <button onClick={openSubjects}>Open subjects</button>
        </>
      )}
    </section>
  );
}
