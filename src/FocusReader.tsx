import { useEffect, useMemo, useRef, useState } from "react";
import { BookOpen, X } from "lucide-react";
import type { Note } from "./model";
import "./focus-reader.css";

function ReadingView({ note, close }: { note: Note; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const text = useRef<HTMLDivElement>(null);
  const [large, setLarge] = useState(false);
  const [oneSection, setOneSection] = useState(false);
  const [index, setIndex] = useState(0);
  const sections = useMemo(
    () =>
      note.body
        .replace(/\r\n?/g, "\n")
        .split(/\n(?:[ \t]*\n)+/)
        .filter((s) => s.trim()),
    [note.body],
  );
  const current = Math.max(0, Math.min(index, sections.length - 1));
  const sectionMode = oneSection && sections.length > 1;
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);
  useEffect(() => {
    if (text.current) text.current.scrollTop = 0;
  }, [sectionMode, current]);
  return (
    <dialog
      ref={dialog}
      className="focus-reader"
      aria-labelledby="reader-title"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <div className="reader-shell">
        <header className="reader-header">
          <div>
            <p className="tiny-caps">Cramly Pro · Focus reader</p>
            <h2 id="reader-title">{note.title.trim() || "Untitled note"}</h2>
          </div>
          <button
            className="icon-button"
            aria-label="Close focus reader"
            onClick={close}
          >
            <X size={18} />
          </button>
        </header>
        <div className="reader-options">
          <label>
            <input
              type="checkbox"
              checked={large}
              onChange={(e) => setLarge(e.target.checked)}
            />{" "}
            Larger text
          </label>
          {sections.length > 1 && (
            <label>
              <input
                type="checkbox"
                checked={sectionMode}
                onChange={(e) => setOneSection(e.target.checked)}
              />{" "}
              One section at a time
            </label>
          )}
        </div>
        <div
          ref={text}
          className={"reader-text" + (large ? " reader-large" : "")}
          tabIndex={0}
          role="region"
          aria-label="Note text"
        >
          {sectionMode ? sections[current] : note.body}
        </div>
        {sectionMode && (
          <nav className="reader-nav" aria-label="Note sections">
            <button disabled={!current} onClick={() => setIndex(current - 1)}>
              Previous
            </button>
            <span role="status">
              Section {current + 1} of {sections.length}
            </span>
            <button
              disabled={current === sections.length - 1}
              onClick={() => setIndex(current + 1)}
            >
              Next
            </button>
          </nav>
        )}
      </div>
    </dialog>
  );
}

export default function FocusReader({ note }: { note: Note }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button
        ref={trigger}
        disabled={!note.body.trim()}
        onClick={() => setOpen(true)}
      >
        <BookOpen size={15} aria-hidden="true" /> Focus reader
      </button>
      {open && (
        <ReadingView
          note={note}
          close={() => {
            setOpen(false);
            requestAnimationFrame(() => trigger.current?.focus());
          }}
        />
      )}
    </>
  );
}
