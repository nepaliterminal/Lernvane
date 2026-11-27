import { useState } from "react";
import { studyUnits } from "./units";
import type { Attempt } from "../model";
import "./study-library.css";

const grades = [5, 6, 7, 8, 9, 10, 11, 12];
const subjects = ["All subjects", "Math", "ELA", "Science"];

export default function StudyLibrary({
  attempts,
  open,
}: {
  attempts: Attempt[];
  open: (id: string) => void;
}) {
  const [grade, setGrade] = useState(5);
  const [subject, setSubject] = useState(subjects[0]);
  const choices = studyUnits.filter((item) =>
    item.grade === grade && (subject === subjects[0] || item.subject === subject),
  );

  const latest = new Map(attempts.map((attempt) => [attempt.quiz, attempt]));

  return (
    <>
      <div className="library-filters">
        <label className="field">
          Grade
          <select value={grade} onChange={(event) => setGrade(Number(event.target.value))}>
            {grades.map((item) => <option key={item} value={item}>Grade {item}</option>)}
          </select>
        </label>
        <label className="field">
          Subject
          <select value={subject} onChange={(event) => setSubject(event.target.value)}>
            {subjects.map((item) => <option key={item}>{item}</option>)}
          </select>
        </label>
      </div>
      {choices.length > 0 ? (
        <div>{subjects.slice(1).filter((name) => choices.some((item) => item.subject === name)).map((name) => (
          <section key={name}>
            <h2>{name}</h2>
            <div className="library-units">
          {choices.filter((item) => item.subject === name).map((item) => {
            const last = latest.get(item.id);
            return (
              <article className="panel library-unit" key={item.id}>
                <p className="eyebrow">{item.challenge && "Challenge · "}{item.questions.length} practice questions</p>
                <h3>{item.title}</h3>
                {last && <p>Last score: {last.correct}/{last.total}</p>}
                <button className="primary" onClick={() => open(item.id)}>
                  {last ? "Review lesson" : "Open lesson"}
                </button>
              </article>
            );
          })}
            </div>
          </section>
        ))}</div>
      ) : <p className="panel">There are no published units for this selection yet.</p>}
    </>
  );
}
