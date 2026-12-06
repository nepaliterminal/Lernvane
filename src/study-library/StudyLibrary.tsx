import { useState, type ReactNode } from "react";
import { findStudyUnit, studyUnits } from "./units";
import type { Attempt } from "../model";
import { countLabel } from "../countLabel";
import "./study-library.css";

const grades = [5, 6, 7, 8, 9, 10, 11, 12];
const subjects = ["All subjects", "Math", "ELA", "Science"];

const libraryData = { findStudyUnit, StudyLibrary };
export type StudyLibraryData = typeof libraryData;

export function WithStudyUnits({
  children,
}: {
  children: (library: StudyLibraryData) => ReactNode;
}) {
  return <>{children(libraryData)}</>;
}

export default function StudyLibrary({
  initialGrade,
  attempts,
  open,
}: {
  initialGrade: number;
  attempts: Attempt[];
  open: (id: string) => void;
}) {
  const [grade, setGrade] = useState(initialGrade);
  const [subject, setSubject] = useState(subjects[0]);
  const [challengeOnly, setChallengeOnly] = useState(false);
  const choices = studyUnits.filter(
    (item) =>
      item.grade === grade &&
      (!challengeOnly || item.challenge) &&
      (subject === subjects[0] || item.subject === subject),
  );

  const latest = new Map(attempts.map((attempt) => [attempt.quiz, attempt]));

  return (
    <>
      <div className="library-filters">
        <label className="field">
          Grade
          <select
              aria-label="Grade"
            value={grade}
            onChange={(event) => setGrade(Number(event.target.value))}
          >
            {grades.map((item) => (
              <option key={item} value={item}>
                Grade {item}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Subject
          <select
              aria-label="Subject"
            value={subject}
            onChange={(event) => setSubject(event.target.value)}
          >
            {subjects.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </label>
        <button
          className="library-challenge-filter"
          aria-pressed={challengeOnly}
          onClick={() => setChallengeOnly(!challengeOnly)}
        >
          Challenges only
        </button>
      </div>
      <p className="library-count" role="status">
        {countLabel(choices.length, "lesson")} · Grade {grade}
      </p>
      {choices.length > 0 ? (
        <div>
          {subjects
            .slice(1)
            .filter((name) => choices.some((item) => item.subject === name))
            .map((name) => (
              <section className="library-subject" key={name}>
                <h2>{name}</h2>
                <div className="library-units">
                  {choices
                    .filter((item) => item.subject === name)
                    .map((item) => {
                      const last = latest.get(item.id);
                      return (
                        <article
                          className={
                            "panel library-unit" +
                            (item.challenge ? " library-challenge" : "")
                          }
                          key={item.id}
                        >
                          <p className="eyebrow">
                            {item.challenge && "Challenge · "}
                            {countLabel(item.questions.length, "practice question")}
                          </p>
                          <h3>{item.title}</h3>
                          <p className="library-preview">
                            {item.lesson.split(/(?<=\.)\s/)[0]}
                          </p>
                          {last && (
                            <p>
                              Last score: {last.correct}/{last.total}
                            </p>
                          )}
                          <button
                            className="primary"
                            onClick={() => open(item.id)}
                          >
                            {last ? "Review lesson" : "Open lesson"}
                          </button>
                        </article>
                      );
                    })}
                </div>
              </section>
            ))}
        </div>
      ) : (
        <p className="panel">
          There are no published units for this selection yet.
        </p>
      )}
    </>
  );
}
