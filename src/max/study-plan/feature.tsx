import { useEffect, useRef, useState } from "react";
import { Bell, CalendarPlus, Moon, Sun } from "lucide-react";
import { today, type Subject } from "../../model";
import type { MaxToolProps } from "../../maxTools";
import { countLabel } from "../../countLabel";
import {
  cramPlan,
  dailyPlan,
  nextExam,
  planKey,
  saveBlocks,
  shiftDay,
  type PlanMode,
} from "./plan";
import { dailyReminder, firstReminderDay, reminderDue } from "./reminder";
import "./study-plan.css";

export const title = "Study plan & cram mode";

export function Background({ s, user, notify }: MaxToolProps) {
  const reminder = s.dailyStudyReminder;
  const shown = useRef("");
  useEffect(() => {
    if (!reminder || !s.subjects.length) return;
    const key = "cramly:max-study-reminder:" + user.uid;
    const check = () => {
      if (document.hidden || !document.hasFocus()) return;
      const now = new Date();
      const day = today();
      if (shown.current === day) return;
      let lastShown = null;
      try {
        lastShown = localStorage.getItem(key);
      } catch {
        /* Use the in-memory guard. */
      }
      if (!reminderDue(reminder, lastShown, now)) return;
      shown.current = day;
      try {
        localStorage.setItem(key, day);
      } catch {
        /* Still remind in this tab. */
      }
      notify("Time to study. Open your daily plan in Lernvane Max.");
    };
    check();
    const timer = window.setInterval(check, 30_000);
    window.addEventListener("focus", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, [reminder, s.subjects.length, user.uid, notify]);
  return null;
}

export default function StudyPlanTool(props: MaxToolProps) {
  const { s, subject, go } = props;
  const [mode, setMode] = useState<PlanMode>("daily");
  const [picked, pick] = useState("");
  const [day, setDay] = useState(today);
  useEffect(() => {
    const tick = () => setDay(today());
    const timer = window.setInterval(tick, 60_000);
    window.addEventListener("focus", tick);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", tick);
    };
  }, []);
  const subjects = s.subjects.filter(
    (x) => subject === "all" || x.id === subject,
  );
  const selected = subjects.find((x) => x.id === picked) || subjects[0];
  return (
    <section className="max-study-plan">
      <div className="segmented" role="group" aria-label="Study plan type">
        <button
          aria-pressed={mode === "daily"}
          className={mode === "daily" ? "selected" : ""}
          onClick={() => setMode("daily")}
        >
          <Sun size={16} />
          Daily plan
        </button>
        <button
          aria-pressed={mode === "cram"}
          className={mode === "cram" ? "selected" : ""}
          onClick={() => setMode("cram")}
        >
          <Moon size={16} />
          Cram mode
        </button>
      </div>
      <h3>
        {mode === "daily" ? "Today’s study plan" : "The night before your test"}
      </h3>
      <p className="muted">
        {mode === "daily"
          ? "Your daily goal, divided between deadlines, recall and review."
          : "One hour to revisit the topics that cost you the most points."}
      </p>
      {selected ? (
        <>
          <label className="field">
            Study subject
            <select value={selected.id} onChange={(e) => pick(e.target.value)}>
              {subjects.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
          </label>
          <PlanDetails
            key={JSON.stringify([day, selected.id])}
            {...props}
            selected={selected}
            mode={mode}
            day={day}
          />
        </>
      ) : (
        <div>
          <p>Add a subject to start planning.</p>
          <button onClick={() => go("Subjects")}>Open subjects</button>
        </div>
      )}
      {mode === "daily" && <Reminder {...props} />}
    </section>
  );
}

function PlanDetails({
  s,
  set,
  notify,
  go,
  selected,
  mode,
  day,
}: MaxToolProps & { selected: Subject; mode: PlanMode; day: string }) {
  const tomorrow = shiftDay(day, 1);
  const [exam, setExam] = useState(
    () => nextExam(s, selected, tomorrow) || tomorrow,
  );
  const validExam = /^\d{4}-\d{2}-\d{2}$/.test(exam) && exam >= tomorrow;
  const date = mode === "daily" ? day : validExam ? shiftDay(exam, -1) : "";
  const prefix = planKey(mode, selected.id, date);
  const saved = s.plans.filter((p) => p.id.startsWith(prefix));
  const cram = mode === "cram" && date ? cramPlan(s, selected, date) : null;
  const plans = saved.length
    ? saved
    : cram?.plans || (mode === "daily" ? dailyPlan(s, selected, date) : []);
  const total = plans.reduce((sum, p) => sum + p.minutes, 0);
  return (
    <>
      {mode === "cram" && (
        <label className="field">
          Test date
          <input
            type="date"
            value={exam}
            min={tomorrow}
            onChange={(e) => setExam(e.target.value)}
          />
        </label>
      )}
      {!date ? (
        <p>Choose a future test date to plan the evening before.</p>
      ) : (
        <>
          <div className="max-plan-summary">
            <strong>
              {new Date(date + "T12:00:00").toLocaleDateString(undefined, {
                weekday: "long",
                month: "short",
                day: "numeric",
              })}
            </strong>
            <span className="tag sage">
              {countLabel(total, "minute")}{saved.length ? " · Saved" : ""}
            </span>
          </div>
          {cram && !saved.length && <p className="muted">{cram.reason}</p>}
          <ol className="max-plan-blocks">
            {plans.map((p) => (
              <li key={p.id}>
                <strong>{p.minutes} min</strong>
                <span>
                  {p.done && <small>Completed · </small>}
                  {p.title}
                </span>
              </li>
            ))}
          </ol>
          {saved.length ? (
            <button onClick={() => go("Planner")}>Open Planner</button>
          ) : (
            <button
              className="primary"
              onClick={() => {
                set((old) => ({ ...old, plans: saveBlocks(old.plans, plans) }));
                notify("Study blocks added to your planner.");
              }}
            >
              <CalendarPlus size={16} />
              Save to Planner
            </button>
          )}
        </>
      )}
    </>
  );
}

function Reminder({ s, set, notify }: MaxToolProps) {
  const enabled = s.dailyStudyReminder;
  const [draft, setDraft] = useState<string>();
  const time = draft ?? enabled?.time ?? "18:00";
  return (
    <details className="max-plan-reminder">
      <summary>
        <Bell size={15} /> Daily reminder
      </summary>
      <p className="muted">
        {enabled
          ? `In-app reminder on at ${enabled.time}.`
          : "In-app reminder off."}{" "}
        When enabled, Lernvane reminds you once a day while you’re using it, at or
        after your chosen time.
      </p>
      <label className="field">
        Remind me at (local time)
        <input
          type="time"
          value={time}
          required
          onChange={(e) => setDraft(e.target.value)}
        />
      </label>
      <div className="row wrap">
        {(!enabled || enabled.time !== time) && (
          <button
            disabled={!time}
            onClick={() => {
              const startsOn = firstReminderDay(time);
              if (!startsOn) return;
              set((old) => ({
                ...old,
                dailyStudyReminder: { time, startsOn },
              }));
              setDraft(undefined);
              notify("Daily reminder saved.");
            }}
          >
            {enabled ? "Update" : "Enable"} in-app reminder
          </button>
        )}
        {enabled && (
          <button
            onClick={() => {
              set((old) => ({ ...old, dailyStudyReminder: undefined }));
              notify("In-app reminder turned off.");
            }}
          >
            Turn off in-app reminder
          </button>
        )}
      </div>
      <p className="muted">
        For alerts when Lernvane is closed, import a repeating reminder into your
        calendar. Edit or remove it in your calendar.
      </p>
      <button
        disabled={!time}
        onClick={() => {
          const reminder = dailyReminder(time);
          if (!reminder) return;
          const link = document.createElement("a");
          link.href = URL.createObjectURL(
            new Blob([reminder], { type: "text/calendar;charset=utf-8" }),
          );
          link.download = "lernvane-daily-reminder.ics";
          link.click();
          window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
        }}
      >
        Download calendar reminder (.ics)
      </button>
    </details>
  );
}
