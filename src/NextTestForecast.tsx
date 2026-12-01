import React, { createContext, useContext, useId, useState } from "react";
import { CalendarDays, ListChecks, Target } from "lucide-react";
import type { CurriculumProfile } from "./curriculum";
import type { State } from "./model";
import { forecastSubject, nextTestForecast } from "./nextTestForecast";
import "./next-test-forecast.css";

export const NextTestData = createContext<Pick<
  State,
  "subjects" | "mistakes"
> | null>(null);

const formatDate = (date: string) =>
  new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    weekday: "short",
    timeZone: "UTC",
  }).format(new Date(date + "T00:00:00Z"));

export default function NextTestForecast({
  profile,
  today,
}: {
  profile: CurriculumProfile;
  today: string;
}) {
  const data = useContext(NextTestData);
  const heading = useId();
  const [date, setDate] = useState("");
  const [bankSubject, setBankSubject] = useState("");
  const [test, setTest] = useState<{ date: string; bankSubject: string }>();
  if (!data) return null;
  const courseSubject = forecastSubject(profile.course, data.subjects);
  const result =
    test &&
    nextTestForecast({
      profile,
      today,
      testDate: test.date,
      mistakes: data.mistakes,
      subject: test.bankSubject ? test.bankSubject : courseSubject,
    });

  return (
    <section className="panel next-test" aria-labelledby={heading}>
      <header className="section-head next-test-heading">
        <div className="next-test-heading-title">
          <span className="launchpad-icon sage">
            <Target size={21} aria-hidden="true" />
          </span>
          <div>
            <p className="eyebrow">Upcoming assessment</p>
            <h2 id={heading}>Next-test forecast</h2>
          </div>
        </div>
        <span className="tag sage">Works offline</span>
      </header>
      <p className="muted">
        Test coming up? Use your saved {profile.course} pacing and Mistake bank
        to see what you’ll likely need to know and what to study each day.
      </p>
      <form
        className="next-test-form"
        onSubmit={(event) => {
          event.preventDefault();
          setTest({ date, bankSubject });
        }}
      >
        <label className="field">
          Test date
          <input
            type="date"
            min={today}
            value={date}
            required
            onChange={(event) => {
              setDate(event.target.value);
              setTest(undefined);
            }}
          />
        </label>
        {!!data.subjects.length && (
          <label className="field">
            Mistake bank subject
            <select
              value={bankSubject}
              onChange={(event) => {
                setBankSubject(event.target.value);
                setTest(undefined);
              }}
            >
              <option value="">
                {courseSubject
                  ? `Auto · ${data.subjects.find((subject) => subject.id === courseSubject)?.name}`
                  : "Auto · match by topic"}
              </option>
              {data.subjects.map((subject) => (
                <option key={subject.id} value={subject.id}>
                  {subject.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <button className="primary" type="submit">
          <CalendarDays size={16} /> Build forecast
        </button>
      </form>
      {result?.message && (
        <p className="next-test-notice" role="status">
          {result.message}
        </p>
      )}
      {test && result && result.topics.length > 0 && (
        <>
          <p className="next-test-notice" role="status">
            Estimate for <strong>{formatDate(test.date)}</strong>, based on your
            saved pacing through the test week. Weeks are estimated without
            school breaks; your teacher’s test outline takes priority.
          </p>
          <div className="next-test-results">
            <section aria-label="Likely coverage">
              <h3>
                <Target size={16} aria-hidden="true" /> Likely coverage
              </h3>
              <p className="small muted">
                Topics on your pacing in the three weeks ending with the test
                week. Unresolved mistakes move weak topics up.
              </p>
              <ul className="next-test-topics">
                {result.topics.map((topic) => (
                  <li key={topic.id}>
                    <strong>{topic.title}</strong>
                    <p>{topic.pacing}</p>
                    {topic.mistakeCount > 0 && (
                      <span className="tag sage">
                        {topic.mistakeCount} open mistake
                        {topic.mistakeCount === 1 ? "" : "s"} matched in bank
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </section>
            <section aria-label="Day-by-day prep plan">
              <h3>
                <ListChecks size={16} aria-hidden="true" /> Day-by-day prep plan
              </h3>
              <p className="small muted">
                {result.startLater
                  ? "Daily prep starts two weeks before your test. "
                  : ""}
                Topics with more or newer mistakes get priority.
              </p>
              <ol className="next-test-days">
                {result.days.map(({ date: sessionDate, topic, minutes }) => (
                  <li key={sessionDate}>
                    <time dateTime={sessionDate}>
                      {formatDate(sessionDate)}
                    </time>
                    <div>
                      <strong>{topic.title}</strong>
                      <p>
                        {topic.mistakeCount
                          ? "Redo missed questions without notes."
                          : "Recall the key ideas, then try a practice question."}
                      </p>
                    </div>
                    <span className={topic.mistakeCount ? "tag sage" : "tag"}>
                      {minutes} min
                    </span>
                  </li>
                ))}
              </ol>
            </section>
          </div>
        </>
      )}
    </section>
  );
}
