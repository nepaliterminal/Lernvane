import { useMemo, useState } from "react";
import { ChevronDown } from "lucide-react";
import type { State } from "./model";
import { practiceWeek } from "./practiceWeek";

function dateLabel(iso: string) {
  return new Date(iso + "T12:00:00").toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

export default function PracticeReport({
  state,
  today,
}: {
  state: State;
  today: string;
}) {
  const [selected, select] = useState("all");
  const subject = state.subjects.some((s) => s.id === selected)
    ? selected
    : "all";
  const { current, previous } = useMemo(
    () => practiceWeek(state.attempts, today, subject),
    [state.attempts, today, subject],
  );
  const delta =
    current.questions && previous.questions
      ? 100 *
        (current.correct / current.questions -
          previous.correct / previous.questions)
      : null;
  return (
    <details className="pro-report">
      <summary>
        <span>
          Your weekly practice report
          <small>
            {subject === "all"
              ? "All subjects"
              : state.subjects.find((s) => s.id === subject)?.name}{" "}
            · {current.quizzes} quiz{" "}
            {current.quizzes === 1 ? "attempt" : "attempts"} in the last 7 days
          </small>
        </span>
        <ChevronDown size={18} aria-hidden="true" />
      </summary>
      <div className="pro-report-head">
        <p>Compare your quiz practice over two seven-day periods.</p>
        <label>
          Report subject
          <select
            value={subject}
            onChange={(event) => select(event.target.value)}
          >
            <option value="all">All subjects</option>
            {state.subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <table>
        <caption className="pro-sr-only">
          Quiz practice by seven-day period
        </caption>
        <thead>
          <tr>
            <th scope="col">Period</th>
            {[current, previous].map((p, i) => (
              <th key={p.start} scope="col">
                {i ? "Previous" : "Latest"}
                <small>
                  {dateLabel(p.start)} – {dateLabel(p.end)}
                </small>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">Quiz attempts</th>
            <td>{current.quizzes}</td>
            <td>{previous.quizzes}</td>
          </tr>
          <tr>
            <th scope="row">Correct / total</th>
            <td>
              {current.correct} / {current.questions}
            </td>
            <td>
              {previous.correct} / {previous.questions}
            </td>
          </tr>
          <tr>
            <th scope="row">Accuracy</th>
            {[current, previous].map((p) => (
              <td key={p.start}>
                {p.accuracy === null ? (
                  <span aria-label="No attempts">—</span>
                ) : (
                  p.accuracy + "%"
                )}
              </td>
            ))}
          </tr>
        </tbody>
      </table>
      <p className="pro-report-note">
        {delta === null
          ? !current.quizzes
            ? "No quiz attempts in the latest period. Finish a quiz to add a result here."
            : "No quiz attempts in the previous period to compare with."
          : delta === 0
            ? "Your accuracy is unchanged across these periods."
            : "Quiz accuracy is " +
              (Math.abs(delta) < 0.1
                ? "less than 0.1"
                : Number(Math.abs(delta).toFixed(1))) +
              " percentage point" +
              (Number(Math.abs(delta).toFixed(1)) === 1 ? "" : "s") +
              (delta > 0 ? " higher" : " lower") +
              " than in the previous period."}
      </p>
    </details>
  );
}
