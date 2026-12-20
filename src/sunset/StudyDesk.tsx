import React, { useState } from "react";
import {
  BookOpenCheck,
  ArrowRight,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Layers,
  NotebookPen,
  Pause,
  Play,
  Plus,
  Star,
  Timer,
  Upload,
} from "lucide-react";
import { type Note, type State, today } from "../model";
import { noteExcerpt } from "../noteExcerpt";
import { recentNotes, isCardDue } from "../learning.js";
import { countLabel } from "../countLabel";
import { useFocusTimer } from "../FocusTimer";
import { packetQuestions } from "../packetQuestions";
import { workspacePackets } from "../reviewPacket";
import { Cover } from "./Covers";
import { Dial } from "./Dial";

export type DeskTarget = {
  subject: string;
  noteId?: string;
  packetId?: string;
  question?: string;
  addPacket?: boolean;
};
type Props = {
  s: State;
  go: (page: string, target?: DeskTarget) => void;
  selected: string;
  select: (id: string) => void;
  demo: boolean;
};

function DeskTimer({ s, go, selected }: Pick<Props, "s" | "go" | "selected">) {
  const { timer, seconds, starting, toggle, occupied } = useFocusTimer();
  const running = timer.deadline !== null;
  const paused = occupied && !running;
  const done = !seconds && !running;
  const display =
    String(Math.floor(seconds / 60)).padStart(2, "0") +
    ":" +
    String(seconds % 60).padStart(2, "0");
  const owner = occupied ? timer.planSubject : selected;
  const label =
    timer.mode === "break"
      ? "Break"
      : s.subjects.find((x) => x.id === owner)?.name || "Focus";
  return (
    <section aria-label="Focus timer">
      <button className="mini-heading" onClick={() => go("Focus", { subject: selected })}>
        <Timer size={17} />
        Focus
        <ArrowUpRight size={16} />
      </button>
      <div className="dial-row">
        <Dial
          session={{
            percent: 100 * (1 - seconds / (timer.duration * 60)),
            duration: timer.duration,
            display,
            running,
            paused,
            done,
          }}
        />
        <div className="dial-actions">
          <span>{label}</span>
          <button
            className="mini-run"
            disabled={starting}
            onClick={() =>
              void toggle(
                !occupied && timer.mode === "focus" && selected
                  ? { subject: selected, minutes: timer.duration }
                  : undefined,
              )
            }
          >
            {running ? (
              <Pause size={14} />
            ) : (
              <Play size={14} fill="currentColor" />
            )}
            {starting
              ? "Starting…"
              : running
                ? "Pause"
                : paused
                  ? "Resume"
                  : timer.mode === "break"
                    ? "Start break"
                    : "Start focus"}
          </button>
          <button className="adjust" onClick={() => go("Focus", { subject: selected })}>
            Timer settings
          </button>
        </div>
      </div>
    </section>
  );
}

export function StudyDesk({ s, go, selected, select, demo }: Props) {
  const day = today();
  const packets = workspacePackets(s.reviewPackets, s.subjects);
  const index = Math.max(
    0,
    s.subjects.findIndex((x) => x.id === selected),
  );
  const group = Math.floor(index / 3) * 3;
  const subject = s.subjects[index];
  const id = subject?.id ?? "";
  const packet = packets
    .filter((p) => p.subject === id)
    .sort((a, b) => {
      const past = a.testDate < day;
      return (
        Number(past) - Number(b.testDate < day) ||
        (past ? -1 : 1) * a.testDate.localeCompare(b.testDate)
      );
    })[0];
  const questions = packetQuestions(packet?.text ?? "");
  const stars = questions.filter((row) => row.starred);
  const queue = stars.length ? stars : questions;
  const notes: Note[] = recentNotes(s.notes.filter((n) => n.subject === id));
  const cards = s.cards.filter((c) => c.subject === id);
  const due = cards.filter((c) => isCardDue(c.due, day)).length;
  const quizzes = s.quizzes.filter((q) => q.subject === id);
  const [open, setOpen] = useState(-1);
  const [scratch, write] = useState("");
  function practice(line = -1) {
    setOpen(line);
    write("");
  }
  const question = queue[open];
  const target = { subject: id, packetId: packet?.id };
  return (
    <section
      className="study-desk"
      data-ink={index % 3}
      aria-label="Study desk"
    >
      <div className="binder-head">
        <h1>My subjects</h1>
        {subject && (
          <button
            className="manage-folders"
            aria-label="Manage subjects"
            title="Manage subjects"
            onClick={() => go("Subjects")}
          >
            <ArrowUpRight size={17} />
          </button>
        )}
        {s.subjects.length > 3 && (
          <div className="folder-pages">
            <button
              aria-label="Previous subjects"
              disabled={!group}
              onClick={() => select(s.subjects[group - 3].id)}
            >
              <ChevronLeft size={18} />
            </button>
            <span>
              {group / 3 + 1} / {Math.ceil(s.subjects.length / 3)}
            </span>
            <button
              aria-label="Next subjects"
              disabled={group + 3 >= s.subjects.length}
              onClick={() => select(s.subjects[group + 3].id)}
            >
              <ChevronRight size={18} />
            </button>
          </div>
        )}
        {subject && !demo && (
          <button
            className="read-packet"
            onClick={() =>
              go("Review packets", { subject: id, addPacket: true })
            }
          >
            <Upload size={16} />
            Read packet
          </button>
        )}
        {!subject && (
          <button className="primary" onClick={() => go("Subjects")}>
            <Plus size={16} />
            Add subject
          </button>
        )}
      </div>
      {subject && (
        <div className="folders" aria-label="Subject folders">
          {s.subjects.slice(group, group + 3).map((item, i) => (
            <Cover
              key={item.id}
              name={item.name}
              index={group + i}
              active={item.id === id}
              count={s.cards.filter((c) => c.subject === item.id).length}
              select={() => select(item.id)}
            />
          ))}
        </div>
      )}
      <div className="desk-body">
        <div className="desk-packet">
          {!subject ? (
            <>
              <h2>Start with a class</h2>
              <p>
                Add a subject to organize notes, cards and review packets. If
                you’ve studied here before, use the same browser and account
                where you saved your work.
              </p>
              <button onClick={() => go("Settings")}>
                Backup and restore <ArrowRight size={16} />
              </button>
            </>
          ) : (
            <>
              <div className="desk-info">
                <small>
                  <b>{subject.name}</b>
                  {packet
                    ? "Test · " + packet.testDate
                    : subject.exam
                      ? "Exam · " + subject.exam
                      : "Study material"}
                </small>
                <h2>{packet?.title || notes[0]?.title || subject.name}</h2>
                {queue.length ? (
                  <button className="primary" onClick={() => practice(0)}>
                    {stars.length ? "Practice starred" : "Practice packet"}{" "}
                    <ArrowRight size={16} />
                  </button>
                ) : (
                  <button
                    className="primary"
                    onClick={() =>
                      go("Notes", { subject: id, noteId: notes[0]?.id })
                    }
                  >
                    {notes.length ? "Open note" : "Open notes"}{" "}
                    <ArrowRight size={16} />
                  </button>
                )}
              </div>
              {!packet && notes[0]?.body && (
                <p className="note-excerpt">{noteExcerpt(notes[0].body, 350)}</p>
              )}
              {packet && (
                <div className="desk-stars">
                  <div className="star-head">
                    <strong>
                      {stars.length ? "Starred questions" : "Packet questions"}
                    </strong>
                    <button onClick={() => go("Review packets", target)}>
                      View packet <ArrowUpRight size={15} />
                    </button>
                  </div>
                  {question ? (
                    <div className="answer-draft">
                      <strong>
                        {open + 1} / {queue.length}
                      </strong>
                      <p>{question.label}</p>
                      <label>
                        Scratch work
                        <textarea
                          rows={2}
                          value={scratch}
                          placeholder="Clears when you leave this question"
                          onChange={(event) => write(event.target.value)}
                        />
                      </label>
                      <div className="row">
                        <button onClick={() => practice()}>Close</button>
                        <button
                          onClick={() =>
                            go("Curriculum coach", {
                              ...target,
                              question: question.label,
                            })
                          }
                        >
                          Ask coach
                        </button>
                        <button
                          className="primary"
                          onClick={() =>
                            practice(
                              open + 1 < queue.length ? open + 1 : undefined,
                            )
                          }
                        >
                          {open + 1 < queue.length ? "Next" : "Finish"}
                        </button>
                      </div>
                    </div>
                  ) : (
                    queue.slice(0, 3).map((q, i) => (
                      <button
                        key={q.line}
                        className="desk-question"
                        onClick={() => practice(i)}
                      >
                        {q.starred && <Star size={16} fill="currentColor" />}
                        <span>{q.label}</span>
                        <ChevronRight size={16} />
                      </button>
                    ))
                  )}
                </div>
              )}
              <div className="desk-stars">
                <div className="star-head">
                  <strong>Notes</strong>
                  <button onClick={() => go("Notes", { subject: id })}>
                    All notes <ArrowUpRight size={15} />
                  </button>
                </div>
                {notes.map((n) => (
                  <button
                    className="desk-question"
                    key={n.id}
                    onClick={() => go("Notes", { subject: id, noteId: n.id })}
                  >
                    <NotebookPen size={16} />
                    <span>{n.title}</span>
                    <ChevronRight size={16} />
                  </button>
                ))}
                {!notes.length && (
                  <button
                    className="desk-question"
                    onClick={() => go("Notes", { subject: id })}
                  >
                    <NotebookPen size={16} />
                    Write a note <ChevronRight size={16} />
                  </button>
                )}
              </div>
            </>
          )}
        </div>
        <div className="today-plan">
          <DeskTimer s={s} selected={id} go={go} />
          {subject && (
            <>
              <button
                className="round-link"
                onClick={() => go("Flashcards", { subject: id })}
              >
                <Layers size={21} />
                <span className="round-label">
                  <b>Flashcards</b>
                  <span>
                    {countLabel(cards.length, "card")} · {due} due
                  </span>
                </span>
                <ChevronRight size={17} />
              </button>
              <button
                className="round-link"
                onClick={() => go("Quizzes", { subject: id })}
              >
                <BookOpenCheck size={21} />
                <span className="round-label">
                  <b>Quizzes</b>
                  <span>{countLabel(quizzes.length, "quiz", "quizzes")}</span>
                </span>
                <ChevronRight size={17} />
              </button>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
