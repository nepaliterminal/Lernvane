import { ArrowRight, ArrowUpRight, Compass } from "lucide-react";
import { today, type State } from "./model";
import { nextStudyStep, studyWeek } from "./studyBrief";
import PracticeReport from "./PracticeReport";
import ProToolkit from "./ProToolkit";
import "./pro-desk.css";

export default function ProDesk({
  state,
  open,
}: {
  state: State;
  open: (page: string, day?: string) => void;
}) {
  const date = today();
  const next = nextStudyStep(state, date);
  const week = studyWeek(state.sessions, date);
  const total = week.reduce((sum, d) => sum + d.minutes, 0);
  const peak = Math.max(1, ...week.map((d) => d.minutes));
  return (
    <section className="pro-desk" aria-labelledby="pro-desk-title">
      <div className="pro-desk-head">
        <div>
          <Compass size={20} aria-hidden="true" /> LERNVANE PRO
        </div>
        <span>Daily edition</span>
      </div>
      <div className="pro-desk-grid">
        <div className="pro-brief">
          <span className="pro-kicker">Your next study step</span>
          <h2 id="pro-desk-title">{next.title}</h2>
          <p>{next.detail}</p>
          <button onClick={() => open(next.page, next.date)}>
            {next.action} <ArrowRight size={16} aria-hidden="true" />
          </button>
        </div>
        <div className="pro-week">
          <h3 className="pro-kicker">Last 7 days</h3>
          <p className="pro-week-total">
            <strong>{total}</strong> focus min
          </p>
          <ol aria-label="Daily focus minutes">
            {week.map(({ day, minutes }) => {
              const label =
                day.toLocaleDateString(undefined, {
                  weekday: "long",
                  month: "short",
                  day: "numeric",
                }) +
                ": " +
                minutes +
                " min";
              return (
                <li key={day.getTime()} title={label}>
                  <span className="pro-sr-only">{label}</span>
                  <div className="pro-bar" aria-hidden="true">
                    <i
                      style={{
                        height: minutes
                          ? Math.max(5, (minutes / peak) * 100) + "%"
                          : "0",
                      }}
                    />
                  </div>
                  <small aria-hidden="true">
                    {day.toLocaleDateString(undefined, { weekday: "narrow" })}
                  </small>
                </li>
              );
            })}
          </ol>
          <button onClick={() => open("Insights")}>
            Study insights <ArrowUpRight size={14} aria-hidden="true" />
          </button>
        </div>
      </div>
      <ProToolkit state={state} open={open} />
      <PracticeReport state={state} today={date} />
    </section>
  );
}
