import { useEffect, useRef, useState } from "react";
import { Puzzle, X } from "lucide-react";
import type { Card } from "./model";
import { makeMatchRound } from "./matchRound";
import "./card-match.css";

function Round({ cards, close }: { cards: Card[]; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [round, setRound] = useState(() => makeMatchRound(cards));
  const [step, setStep] = useState(0);
  const [firstTry, setFirstTry] = useState(0);
  const [misses, setMisses] = useState<string[]>([]);
  const { prompts, answers } = round;
  const current = prompts[step];
  const matched = new Set(prompts.slice(0, step).map((p) => p.id));
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);
  useEffect(() => {
    heading.current?.focus();
  }, [round, step]);
  function select(answer: Card["id"]) {
    if (!current || matched.has(answer) || misses.includes(answer)) return;
    if (current.id !== answer) {
      setMisses([...misses, answer]);
      return;
    }
    if (!misses.length) setFirstTry((n) => n + 1);
    setMisses([]);
    setStep(step + 1);
  }
  function restart() {
    setRound(makeMatchRound(cards));
    setStep(0);
    setFirstTry(0);
    setMisses([]);
  }
  return (
    <dialog
      className="dialog card-match"
      ref={dialog}
      aria-labelledby="match-title"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <div className="section-head">
        <div>
          <span className="tiny-caps">Lernvane Pro · Flashcards</span>
          <h2 id="match-title">Match round</h2>
        </div>
        <button
          className="icon-button"
          aria-label="Close match round"
          onClick={close}
        >
          <X size={18} />
        </button>
      </div>
      {prompts.length < 2 ? (
        <>
          <h3 tabIndex={-1} ref={heading}>
            Not enough distinct pairs
          </h3>
          <p>
            Choose All cards or add cards until there are at least two distinct
            prompts with different answers. Prompts or answers with conflicting
            matches are left out.
          </p>
        </>
      ) : current ? (
        <>
          <p className="muted">
            Choose the matching answer. This round won’t change your review
            schedule.
          </p>
          <p className="tiny-caps">
            Prompt {step + 1} of {prompts.length}
          </p>
          <h3 tabIndex={-1} ref={heading}>
            {current.front}
          </h3>
          <div className="match-answers">
            {answers
              .filter((a) => !matched.has(a.id))
              .map((a) => (
                <button
                  key={a.id}
                  disabled={misses.includes(a.id)}
                  onClick={() => select(a.id)}
                >
                  {a.back}
                </button>
              ))}
          </div>
          <p role="status">
            {misses.length
              ? "That answer belongs to another card. Try again."
              : ""}
          </p>
        </>
      ) : (
        <>
          <h3 tabIndex={-1} ref={heading}>
            All {prompts.length} pairs matched
          </h3>
          <p>
            {firstTry} of {prompts.length} correct on the first try. Your card
            ratings are unchanged.
          </p>
          <button className="primary" onClick={restart}>
            Play another round
          </button>
        </>
      )}
    </dialog>
  );
}

export default function CardMatch({ cards }: { cards: Card[] }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button
        className="sheet-entry"
        ref={trigger}
        onClick={() => setOpen(true)}
      >
        <Puzzle size={16} aria-hidden="true" /> Match round
      </button>
      {open && (
        <Round
          cards={cards}
          close={() => {
            setOpen(false);
            requestAnimationFrame(() => trigger.current?.focus());
          }}
        />
      )}
    </>
  );
}
