import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, Printer } from "lucide-react";
import type { Card } from "./model";
import "./practice-sheet.css";

const batchSize = 10;

export default function PracticeSheet({
  cards,
  scope,
  close,
}: {
  cards: Card[];
  scope: string;
  close: () => void;
}) {
  const [batch, setBatch] = useState(0);
  const [keyIncluded, includeKey] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const batches = Math.ceil(cards.length / batchSize);
  const selected = Math.min(batch, Math.max(0, batches - 1));
  const start = selected * batchSize;
  const items = cards.slice(start, start + batchSize);
  const hasItems = items.length > 0;
  useEffect(() => {
    heading.current?.focus();
  }, []);
  useEffect(() => {
    if (!hasItems) return;
    document.documentElement.classList.add("practice-sheet-open");
    return () => document.documentElement.classList.remove("practice-sheet-open");
  }, [hasItems]);

  const page = (
    <article className="sheet-paper">
      <p className="tiny-caps">Lernvane Pro · Practice sheet</p>
      <h2>{scope}</h2>
      <p>Write your answers from memory.</p>
      <ol start={start + 1}>
        {items.map((card) => (
          <li key={card.id}>
            {card.front}
            <div className="sheet-answer-space" />
          </li>
        ))}
      </ol>
      {keyIncluded && (
        <section className="sheet-key">
          <h2>Answer key</h2>
          <p>{scope}</p>
          <ol start={start + 1}>
            {items.map((card) => (
              <li key={card.id}>{card.back}</li>
            ))}
          </ol>
        </section>
      )}
    </article>
  );

  return (
    <section className="practice-sheet">
      <button className="text-link" onClick={close}>
        <ChevronLeft size={16} /> Back to flashcards
      </button>
      <header>
        <p className="tiny-caps">Lernvane Pro · Paper practice</p>
        <h2 ref={heading} tabIndex={-1}>
          Printable practice sheet
        </h2>
        <p>
          Print the prompts or save them as a PDF using your browser. An
          optional answer key starts on a separate page.
        </p>
      </header>
      {items.length ? (
        <>
          <div className="sheet-options">
            {batches > 1 && (
              <label>
                Card range
                <select
                  value={selected}
                  onChange={(e) => setBatch(Number(e.target.value))}
                >
                  {Array.from({ length: batches }, (_, i) => (
                    <option key={i} value={i}>
                      {i * batchSize + 1}–
                      {Math.min(cards.length, (i + 1) * batchSize)} of{" "}
                      {cards.length}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label>
              <input
                type="checkbox"
                checked={keyIncluded}
                onChange={(e) => includeKey(e.target.checked)}
              />{" "}
              Include answer key
            </label>
            <button className="primary" onClick={() => window.print()}>
              <Printer size={16} /> Print or save PDF
            </button>
          </div>
          {page}
          {createPortal(
            <div className="sheet-print-copy">{page}</div>,
            document.body,
          )}
        </>
      ) : (
        <p>No flashcards match this selection.</p>
      )}
    </section>
  );
}
