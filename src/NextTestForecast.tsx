import React, { useId, useState } from "react";
import { CalendarDays, ListChecks, Target } from "lucide-react";
import type { CurriculumProfile } from "./curriculum";
import type { State } from "./model";
import { forecastSubject, nextTestForecast } from "./nextTestForecast";
import { matchingPacket } from "./reviewPacket";
import type { ReviewPacket } from "./reviewPacket";
import "./next-test-forecast.css";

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
  subjects,
  mistakes,
  packets,
  preferredPacket,
  linkCourse,
  hidden,
}: {
  profile?: CurriculumProfile;
  today: string;
  packets: ReviewPacket[];
  preferredPacket?: ReviewPacket;
  linkCourse: (subjectId: string) => void;
  hidden?: boolean;
} & Pick<State, "subjects" | "mistakes">) {
  const heading = useId();
  const [pickedDate, setDate] = useState<string>();
  const [pickedSubject, setBankSubject] = useState<string>();
  const [test, setTest] = useState<{ date: string; bankSubject: string; curriculumOnly?: boolean }>();
  const courseSubject = profile ? forecastSubject(profile.course, subjects, profile.subjectId) : null;
  const defaultSubject = pickedSubject || courseSubject;
  const defaultPacket =
    pickedSubject === undefined && preferredPacket && preferredPacket.testDate >= today
      ? preferredPacket
      : packets
          .filter((p) =>
            p.testDate >= today &&
            (defaultSubject ? p.subject === defaultSubject : pickedSubject === undefined),
          )
          .sort((a, b) => a.testDate.localeCompare(b.testDate))[0];
  const bankSubject = pickedSubject ?? (defaultPacket?.subject === courseSubject ? "" : defaultPacket?.subject ?? "");
  const date = pickedDate ?? defaultPacket?.testDate ?? "";
  const subject = test?.bankSubject || courseSubject;
  const packet = test && !test.curriculumOnly ? matchingPacket(packets, subject, test.date) : undefined;
  const result =
    test &&
    nextTestForecast({
      profile,
      today,
      testDate: test.date,
      mistakes,
      subject,
      courseSubject,
      packet,
    });

  return (
    <section className="panel next-test" aria-labelledby={heading} hidden={hidden}>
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
        See what to study each day. A review packet for this subject and test
        date takes priority over estimated curriculum pacing.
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
        {!!subjects.length && (
          <label className="field">
            Test subject
            <select
              value={bankSubject}
              onChange={(event) => {
                setBankSubject(event.target.value);
                setTest(undefined);
              }}
            >
              <option value="">
                {courseSubject
                  ? `Auto · ${subjects.find((subject) => subject.id === courseSubject)?.name}`
                  : "Auto · match by topic"}
              </option>
              {subjects.map((subject) => (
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
      {test && result?.subjectMismatch && (
        <div className="row">
          <button
            type="button"
            onClick={() => {
              setDate(test.date);
              setBankSubject("");
              setTest({ date: test.date, bankSubject: "", curriculumOnly: true });
            }}
          >
            Use current curriculum
          </button>
          <button type="button" onClick={() => linkCourse(test.bankSubject)}>
            Link a course
          </button>
        </div>
      )}
      {test && result && result.topics.length > 0 && (
        <>
          <p className="next-test-notice" role="status">
            {packet ? (
              <>Prep for <strong>{formatDate(test.date)}</strong> based on your review packet, <strong>{packet.title}</strong>.</>
            ) : (
              <>Estimate for <strong>{formatDate(test.date)}</strong>, based on your
              saved pacing through the test week. Weeks are estimated without
              school breaks; your teacher’s test outline takes priority.</>
            )}
          </p>
          <div className="next-test-results">
            <section aria-label="Likely coverage">
              <h3>
                <Target size={16} aria-hidden="true" /> {packet ? "Review packet topics" : "Likely coverage"}
              </h3>
              <p className="small muted">
                {packet
                  ? "Topics you confirmed from your packet. Unresolved mistakes move weak topics up."
                  : "Topics on your pacing in the three weeks ending with the test week. Unresolved mistakes move weak topics up."}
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
                          : packet
                            ? "Recall the key ideas, then try an example from the packet."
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
