import { useEffect, useRef, useState } from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Plus,
  Trash2,
  NotebookPen,
  Download,
  Printer,
  RotateCcw,
} from "lucide-react";
import { Card, uid, today, dateIn } from "./model";
import { isCardDue, nextCardIndex, nextReview } from "./learning.js";
import { exportCSV } from "../docs/study-data.js";
import WrittenRecall from "./WrittenRecall";
import PracticeSheet from "./PracticeSheet";
import CardMatch from "./CardMatch";
import ReviewForecast from "./ReviewForecast";
import {
  useApp,
  subjectName,
  Empty,
  Tag,
  subjectField,
  confirmEdit,
} from "./WorkspaceUI";
import { saveFile } from "./workspaceFiles";

export function Flashcards() {
  const { s, set, subject, pro, form, notify } = useApp();
  const [flipped, flip] = useState(false);
  const [index, setIndex] = useState(0);
  const [turn, setTurn] = useState<{ id: number; dir: "next" | "prev" }>({
    id: 0,
    dir: "next",
  });
  const [all, setAll] = useState(false);
  const [written, setWritten] = useState(false);
  const [sheet, setSheet] = useState(false);
  const sheetTrigger = useRef<HTMLButtonElement>(null);
  const swipeStart = useRef<{ x: number; y: number } | null>(null);
  const justSwiped = useRef(false);
  const cards = s.cards.filter(
    (c) =>
      (subject === "all" || c.subject === subject) &&
      (all || isCardDue(c.due, today())),
  );
  const card = cards[index % Math.max(1, cards.length)];
  useEffect(() => {
    setIndex(0);
    setTurn({ id: 0, dir: "next" });
    flip(false);
  }, [subject, all]);
  function create(c?: Card) {
    if (!s.subjects.length) {
      notify("Add a subject first.");
      return;
    }
    if (!c && !pro && s.cards.length >= 100) {
      notify("Free includes up to 100 flashcards.");
      return;
    }
    form({
      title: c ? "Edit flashcard" : "A new flashcard",
      fields: [
        subjectField(
          s,
          c?.subject || (subject === "all" ? undefined : subject),
        ),
        {
          name: "front",
          label: "Question or front",
          type: "textarea",
          value: c?.front,
        },
        {
          name: "back",
          label: "Answer or back",
          type: "textarea",
          value: c?.back,
        },
      ],
      save: (d) =>
        set((old) => ({
          ...old,
          cards: c
            ? old.cards.map((x) => (x.id === c.id ? { ...x, ...d } : x))
            : [
                ...old.cards,
                {
                  id: uid(),
                  subject: d.subject,
                  front: d.front,
                  back: d.back,
                  due: today(),
                  interval: 0,
                  reviews: 0,
                },
              ],
        })),
    });
  }
  function rate(rating: string) {
    if (!card) return;
    const interval = nextReview(card.interval, rating, pro);
    set((old) => ({
      ...old,
      cards: old.cards.map((x) =>
        x.id === card.id
          ? { ...x, interval, due: dateIn(interval), reviews: x.reviews + 1 }
          : x,
      ),
    }));
    setIndex(nextCardIndex(index, cards.length, all || interval === 0));
    setTurn((t) => ({ id: t.id + 1, dir: "next" }));
    flip(false);
  }
  const sheetOpen = pro && sheet;
  const ratings = card && (
    <div className="rating-row">
      {["again", "hard", "good", "easy"].map((r) => (
        <button
          key={r}
          className={r === "good" ? "primary" : ""}
          onClick={() => rate(r)}
        >
          {r[0].toUpperCase() + r.slice(1)}
          <small>
            {nextReview(card.interval, r, pro) === 0
              ? "Today"
              : nextReview(card.interval, r, pro) + "d"}
          </small>
        </button>
      ))}
    </div>
  );
  return (
    <>
      {sheetOpen && (
        <PracticeSheet
          key={subject}
          cards={cards}
          scope={
            (subject === "all" ? "All subjects" : subjectName(s, subject)) +
            " · " +
            (all ? "All cards" : "Due now")
          }
          close={() => {
            setSheet(false);
            requestAnimationFrame(() => sheetTrigger.current?.focus());
          }}
        />
      )}
      <div
        className="toolbar"
        style={sheetOpen ? { display: "none" } : undefined}
      >
        <div className="segmented">
          <button
            className={!all ? "selected" : ""}
            onClick={() => setAll(false)}
          >
            Due now
          </button>
          <button
            className={all ? "selected" : ""}
            onClick={() => setAll(true)}
          >
            All cards
          </button>
        </div>
        <div className="row">
          <button
            onClick={() =>
              pro
                ? saveFile(
                    "lernvane-cards.csv",
                    exportCSV(
                      s.cards.filter(
                        (c) => subject === "all" || c.subject === subject,
                      ),
                    ),
                    "text/csv",
                  )
                : notify("CSV export is a Pro feature.")
            }
          >
            <Download size={15} />
            Export
          </button>
          <button className="primary" onClick={() => create()}>
            <Plus size={16} />
            New card
          </button>
        </div>
      </div>
      <div className="study-center" hidden={sheetOpen}>
        {pro && (
          <ReviewForecast
            cards={s.cards}
            subject={subject}
            scope={subject === "all" ? "All subjects" : subjectName(s, subject)}
          />
        )}
        <div className="study-top">
          <Tag>
            {all && card
              ? `Card ${(index % cards.length) + 1} of ${cards.length}`
              : `${cards.length} ${all ? "cards" : "due for review"}`}
          </Tag>
          <span className="muted">
            {pro ? "Advanced spaced repetition" : "Basic daily review"}
          </span>
        </div>
        {card ? (
          <>
            {pro && (
              <button
                className="written-toggle"
                aria-pressed={written}
                onClick={() => {
                  setWritten(!written);
                  flip(false);
                }}
              >
                <NotebookPen size={16} aria-hidden="true" /> Pro · Written
                recall
                {written && <Check size={16} aria-hidden="true" />}
              </button>
            )}
            {pro && (
              <button
                className="sheet-entry"
                ref={sheetTrigger}
                onClick={() => setSheet(true)}
              >
                <Printer size={16} aria-hidden="true" /> Practice sheet
              </button>
            )}
            {pro && <CardMatch key={subject + ":" + all} cards={cards} />}
            {pro && written ? (
              <WrittenRecall
                key={JSON.stringify([
                  subject,
                  all,
                  card.id,
                  card.front,
                  card.back,
                  card.reviews,
                ])}
                card={card}
                subject={subjectName(s, card.subject)}
                ratings={ratings}
              />
            ) : (
              <>
                <button
                  key={turn.id ? `${card.id}:${turn.id}` : card.id}
                  className={
                    "flashcard" +
                    (flipped ? " flipped" : "") +
                    (turn.id ? ` card-enter-${turn.dir}` : "")
                  }
                  onClick={() => {
                    if (justSwiped.current) {
                      justSwiped.current = false;
                      return;
                    }
                    flip(!flipped);
                  }}
                  onTouchStart={(e) => {
                    justSwiped.current = false;
                    const t = e.touches[0];
                    if (t) swipeStart.current = { x: t.clientX, y: t.clientY };
                  }}
                  onTouchEnd={(e) => {
                    const start = swipeStart.current;
                    swipeStart.current = null;
                    const t = e.changedTouches[0];
                    if (!start || !t || cards.length < 2) return;
                    const dx = t.clientX - start.x;
                    const dy = t.clientY - start.y;
                    if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy) * 1.3)
                      return;
                    justSwiped.current = true;
                    const dir = dx < 0 ? "next" : "prev";
                    setIndex((i) =>
                      dir === "next"
                        ? (i + 1) % cards.length
                        : (i + cards.length - 1) % cards.length,
                    );
                    setTurn((prev) => ({ id: prev.id + 1, dir }));
                    flip(false);
                  }}
                  aria-label={
                    flipped
                      ? `Answer: ${card.back}. Show question`
                      : `Question: ${card.front}. Reveal answer`
                  }
                >
                  <span className="tiny-caps">
                    {subjectName(s, card.subject)} ·{" "}
                    {flipped ? "THE ANSWER" : "A LITTLE RETRIEVAL PRACTICE"}
                  </span>
                  <h2>{flipped ? card.back : card.front}</h2>
                  <p>
                    {flipped
                      ? "How well did you remember?"
                      : "Think it through, then tap to reveal."}
                  </p>
                  <RotateCcw size={18} />
                </button>
                {flipped ? (
                  ratings
                ) : (
                  <button className="primary wide" onClick={() => flip(true)}>
                    Reveal answer
                  </button>
                )}
              </>
            )}
            <div className="toolbar">
              <button
                onClick={() => {
                  setIndex((i) => (i + cards.length - 1) % cards.length);
                  setTurn((t) => ({ id: t.id + 1, dir: "prev" }));
                  flip(false);
                }}
              >
                <ChevronLeft size={16} />
                Previous
              </button>
              <button
                onClick={() => {
                  setIndex((i) => (i + 1) % cards.length);
                  setTurn((t) => ({ id: t.id + 1, dir: "next" }));
                  flip(false);
                }}
              >
                Next
                <ChevronRight size={16} />
              </button>
            </div>
            <div className="card-actions">
              <button onClick={() => create(card)}>Edit card</button>
              <button
                className="danger"
                onClick={() => {
                  if (confirmEdit(notify, "Delete this card?"))
                    set((old) => ({
                      ...old,
                      cards: old.cards.filter((x) => x.id !== card.id),
                    }));
                }}
              >
                <Trash2 size={16} /> Delete this card
              </button>
            </div>
          </>
        ) : (
          <Empty
            title={all ? "Your next lightbulb moment" : "All caught up"}
            description={
              all
                ? "Add a flashcard, or make a study set from your notes."
                : "No cards are due. Come back tomorrow, or review all cards."
            }
            action={
              <button onClick={() => (all ? create() : setAll(true))}>
                {all ? "New card" : "Browse all cards"}
              </button>
            }
          />
        )}
      </div>
    </>
  );
}
