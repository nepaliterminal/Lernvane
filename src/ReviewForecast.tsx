import { useMemo, useState } from "react";
import { type Card, today } from "./model";
import { reviewForecast } from "./forecastDays";
import "./review-forecast.css";

type ForecastProps = { cards: Card[]; subject: string; scope: string };
const dayLabel = new Intl.DateTimeFormat(undefined, {
  weekday: "short",
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

function Counts({ cards, subject, scope }: ForecastProps) {
  const day = today();
  const { days, overdue } = useMemo(
    () => reviewForecast(cards, subject, day),
    [cards, subject, day],
  );
  return (
    <>
      <p>
        {scope} · Based on current due dates. Rating a card can move its next
        review.
      </p>
      {days.some((d) => d.count > 0) ? (
        <>
          <dl className="forecast-days">
            {days.map(({ date, count }, i) => (
              <div key={date.getTime()}>
                <dt>{i === 0 ? "Ready now" : dayLabel.format(date)}</dt>
                <dd>
                  {count} <small>{count === 1 ? "card" : "cards"}</small>
                </dd>
              </div>
            ))}
          </dl>
          {overdue > 0 && (
            <p>
              {overdue} overdue {overdue === 1 ? "card is" : "cards are"}{" "}
              included in “Ready now”.
            </p>
          )}
        </>
      ) : (
        <p>No reviews are due now or scheduled in the next six days.</p>
      )}
    </>
  );
}

export default function ReviewForecast(props: ForecastProps) {
  const [open, setOpen] = useState(false);
  return (
    <details
      className="review-forecast"
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      <summary>Pro · Seven-day review forecast</summary>
      {open && <Counts {...props} />}
    </details>
  );
}
