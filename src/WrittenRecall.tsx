import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Card } from "./model";
import "./written-recall.css";

export default function WrittenRecall({
  card,
  subject,
  ratings,
}: {
  card: Card;
  subject: string;
  ratings: ReactNode;
}) {
  const [draft, setDraft] = useState("");
  const [revealed, reveal] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const comparison = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    (revealed ? comparison : heading).current?.focus({ preventScroll: true });
  }, [revealed]);
  return (
    <section className="written-recall" aria-labelledby="written-prompt">
      <header>
        <span className="tiny-caps">Pro · Written recall · {subject}</span>
        <h2 id="written-prompt" ref={heading} tabIndex={-1}>
          {card.front}
        </h2>
      </header>
      <div className="written-body">
        {revealed ? (
          <>
            <h3 ref={comparison} tabIndex={-1}>
              Compare your answer
            </h3>
            <dl>
              <dt>Your answer</dt>
              <dd>{draft.trim() || "Not recalled this time."}</dd>
              <dt>Card answer</dt>
              <dd>{card.back}</dd>
            </dl>
            <p>
              Different wording can mean the same thing. Rate how well you
              remembered to schedule this card.
            </p>
            {ratings}
          </>
        ) : (
          <>
            <label className="field">
              Your answer from memory
              <textarea
                rows={3}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Write it in your own words."
              />
            </label>
            <div className="row wrap">
              <button
                className="primary"
                disabled={!draft.trim()}
                onClick={() => reveal(true)}
              >
                Compare answers
              </button>
              {!draft.trim() && (
                <button onClick={() => reveal(true)}>I can’t recall</button>
              )}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
