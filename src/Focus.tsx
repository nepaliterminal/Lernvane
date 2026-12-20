import { useEffect, useState } from "react";
import { BookOpen, Play, Pause, RotateCcw } from "lucide-react";
import { today } from "./model";
import FocusRoom from "./FocusRoom";
import { countLabel, countNoun } from "./countLabel";
import { useFocusTimer } from "./FocusTimer";
import { useApp, Section } from "./WorkspaceUI";

export function Focus({ requestedSubject }: { requestedSubject?: string }) {
  const { s, pro, saveLabel, workspaceKey } = useApp();
  const { timer, seconds, starting, toggle, reset } = useFocusTimer();
  const { mode, duration, deadline, planSubject } = timer;
  const completedToday = s.sessions.filter((x) => x.date === today()).length;
  const [sub, setSub] = useState(s.subjects[0]?.id || "");
  useEffect(() => {
    if (planSubject !== undefined) setSub(planSubject);
    else if (
      requestedSubject &&
      s.subjects.some((x) => x.id === requestedSubject)
    )
      setSub(requestedSubject);
  }, [planSubject, requestedSubject, s.subjects]);
  const timerControl = (
    <button className="primary" disabled={starting} onClick={() => toggle()}>
      {deadline ? <Pause size={18} /> : <Play size={18} />}{" "}
      {starting
        ? "Starting…"
        : deadline
          ? "Pause"
          : timer.remainingMs > 0 && timer.remainingMs < duration * 60_000
            ? "Resume"
            : "Start " + (mode === "focus" ? "focusing" : "break")}
    </button>
  );
  return (
    <div className="focus-layout">
      <section className="focus-card">
        <div className="segmented">
          <button
            className={mode === "focus" ? "selected" : ""}
            onClick={() => reset("focus", 25)}
          >
            Time to focus
          </button>
          <button
            className={mode === "break" ? "selected" : ""}
            onClick={() => reset("break", 5)}
          >
            Take a break
          </button>
        </div>
        <p className="eyebrow">
          {mode === "focus"
            ? "MAKE A LITTLE SPACE FOR ONE THING"
            : "REST IS PART OF THE PROCESS"}
        </p>
        <div className="timer-display" role="timer">
          {String(Math.floor(seconds / 60)).padStart(2, "0")}
          <span>:</span>
          {String(seconds % 60).padStart(2, "0")}
        </div>
        <p className="muted">
          {mode === "focus"
            ? "Just you and the next small step."
            : "Step away. Stretch. Let your mind wander."}
        </p>
        <div className="timer-actions">
          <button
            className="icon-button"
            aria-label="Reset timer"
            onClick={() => reset()}
          >
            <RotateCcw size={20} />
          </button>
          {timerControl}
        </div>
        {pro && (
          <FocusRoom
            mode={mode}
            duration={duration}
            seconds={seconds}
            running={deadline !== null}
            owner={workspaceKey}
            subject={s.subjects.find((item) => item.id === sub)?.name}
            saveLabel={saveLabel}
            control={timerControl}
          />
        )}
        <div className="row center">
          {(mode === "focus" ? [15, 25, 50] : [5, 10, 15]).map((n) => (
            <button
              key={n}
              className={duration === n ? "selected" : ""}
              onClick={() => reset(mode, n)}
            >
              {n} min
            </button>
          ))}
        </div>
        <label className="field">
          I’m working on
          <select value={sub} onChange={(e) => setSub(e.target.value)}>
            <option value="">General study</option>
            {s.subjects.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
        </label>
        <p className="muted small">
          You can close Lernvane. Reopen this workspace on the same device to
          pick up your timer or see your completed session.
        </p>
      </section>
      <div>
        <Section title="Today, one session at a time">
          <div className="big-number">
            {completedToday}
            <span>{countNoun(completedToday, "focus session")} completed</span>
          </div>
          <div className="progress-track">
            <div
              style={{
                width:
                  Math.min(
                    100,
                    (s.sessions
                      .filter((x) => x.date === today())
                      .reduce((n, x) => n + x.minutes, 0) /
                      s.goal) *
                      100,
                  ) + "%",
              }}
            />
          </div>
          <p className="muted">
            Daily intention: {countLabel(s.goal, "minute")}
          </p>
        </Section>
        <div className="quote">
          <BookOpen size={22} />
          <p>
            Put your phone on silent. Get some water. Start before you feel
            ready.
          </p>
          <span>YOU’VE ALREADY TAKEN THE FIRST STEP.</span>
        </div>
      </div>
    </div>
  );
}
