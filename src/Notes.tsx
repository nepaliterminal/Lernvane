import React, { lazy, useRef, useState } from "react";
import {
  Plus,
  Search,
  Trash2,
  Layers,
  Download,
  Upload,
  Lock,
} from "lucide-react";
import { uid, today } from "./model";
import { readStudyFile } from "./studyFile";
import { noteExcerpt } from "./noteExcerpt";
import { noteSearch } from "./noteSearch";
import { removeNote, undoNoteDeletion, type RemovedNote } from "./noteDeletion";
import FocusReader from "./FocusReader";
import LazyStudyTool from "./LazyStudyTool";
import { blankSelection, addClozeCard } from "./clozeCard";
import { countNoun } from "./countLabel";
import {
  AnswerMarkdown,
  useApp,
  colors,
  subjectName,
  dateLabel,
  Empty,
  Tag,
  FormDialog,
  subjectField,
  confirmEdit,
  settingsLabel,
} from "./WorkspaceUI";
import { downloadNote } from "./workspaceFiles";

const PhotoStudy = lazy(() => import("./PhotoStudy"));

function ClozeFromNote({
  editor,
  subjectId,
}: {
  editor: React.RefObject<HTMLTextAreaElement>;
  subjectId: string;
}) {
  const { set, notify, s } = useApp();
  const [draft, setDraft] = useState<ReturnType<typeof blankSelection>>(null);
  function prepare() {
    const el = editor.current;
    if (!el) return;
    const selection = blankSelection(
      el.value,
      el.selectionStart,
      el.selectionEnd,
    );
    if (!selection) {
      notify(
        "Select the words to hide, leaving some context on the same line of your note.",
      );
      el.focus();
      return;
    }
    setDraft(selection);
  }
  return (
    <>
      <button
        onClick={prepare}
        title="Select the words to hide in your note first"
      >
        Make fill-in card
      </button>
      {draft && (
        <FormDialog
          close={() => setDraft(null)}
          spec={{
            title: "Make a fill-in-the-blank card",
            description:
              "Check the question and answer before adding this card to " +
              subjectName(s, subjectId) +
              ". Your note stays unchanged.",
            fields: [
              {
                name: "front",
                label: "Question",
                type: "textarea",
                value: draft.front,
              },
              {
                name: "back",
                label: "Answer",
                type: "textarea",
                value: draft.back,
              },
            ],
            save: (d) =>
              new Promise<string | void>((resolve) => {
                const card = {
                  id: uid(),
                  subject: subjectId,
                  front: d.front.trim(),
                  back: d.back.trim(),
                  due: today(),
                  interval: 0,
                  reviews: 0,
                };
                set((old) => {
                  const result = addClozeCard(old, card);
                  resolve(result.error);
                  return result.state;
                });
              }),
          }}
        />
      )}
    </>
  );
}

export function Notes({ initialId }: { initialId: string }) {
  const {
    addNoteFile,
    demo,
    s,
    saveLabel,
    set,
    subject,
    setSubject,
    form,
    pro,
    notify,
    makeSet,
    runAI,
    settings,
  } = useApp();
  const [selected, select] = useState(initialId);
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState("");
  const [editing, setEditing] = useState(false);
  const [editId, setEditId] = useState("");
  const [removed, setRemoved] = useState<RemovedNote | null>(null);
  const bodyEditor = useRef<HTMLTextAreaElement>(null);
  const { matches: notes, note } = noteSearch(
    s.notes,
    subject,
    search,
    selected,
    editing,
  );
  const preview = !!note?.body && note.id !== editId;
  async function deleteNote() {
    if (
      !note ||
      !confirmEdit(
        notify,
        "Delete this note? You can undo your last deletion until you leave Notes.",
      )
    )
      return;
    const deleted = await new Promise<RemovedNote | null>((resolve) => {
      set((current) => {
        const result = removeNote(current, note.id);
        resolve(result.removed);
        return result.state;
      });
    });
    if (deleted) setRemoved(deleted);
  }
  async function undoDelete() {
    if (!removed) return;
    const error = await new Promise<string | null>((resolve) => {
      set((current) => {
        const result = undoNoteDeletion(current, removed);
        resolve(result.error);
        return result.state;
      });
    });
    setRemoved(null);
    if (error) return notify(error);
    if (subject !== "all" && subject !== removed.note.subject)
      setSubject("all");
    select(removed.note.id);
    setSearch("");
    setEditing(false);
  }
  function edit(field: "title" | "body", value: string) {
    if (!note) return;
    select(note.id);
    setEditing(true);
    set((old) => ({
      ...old,
      notes: old.notes.map((n) =>
        n.id === note.id
          ? { ...n, [field]: value, updated: today(), editedAt: Date.now() }
          : n,
      ),
    }));
  }
  function create() {
    const needsSubject = !s.subjects.length;
    form({
      title: "A fresh page",
      description: needsSubject
        ? "Name your first subject here, or keep General study. Both are saved together."
        : undefined,
      fields: [
        { name: "title", label: "Note title" },
        needsSubject
          ? {
              name: "firstSubject",
              label: "First subject",
              value: "General study",
            }
          : subjectField(s, subject === "all" ? undefined : subject),
      ],
      save: async (d) => {
        const title = d.title.trim();
        if (!title) return "Give your note a title.";
        const name = d.firstSubject?.trim() || "General study";
        const firstSubject = {
          id: uid(),
          name,
          color: colors[0],
          exam: "",
        };
        const id = uid();
        const error = await new Promise<string | void>((resolve) => {
          set((old) => {
            const existing = old.subjects.find((x) =>
              needsSubject
                ? x.name.toLowerCase() === name.toLowerCase()
                : x.id === d.subject,
            );
            if (!existing && !needsSubject) {
              resolve(
                "This subject was removed. Reopen New note to choose another.",
              );
              return old;
            }
            if (!existing && !pro && old.subjects.length >= 5) {
              resolve(
                "Free includes 5 subjects. Enter the name of an existing subject.",
              );
              return old;
            }
            const home = existing ?? firstSubject;
            resolve();
            return {
              ...old,
              subjects: existing ? old.subjects : [...old.subjects, home],
              notes: [
                ...old.notes,
                {
                  id,
                  title,
                  subject: home.id,
                  body: "",
                  updated: today(),
                  editedAt: Date.now(),
                },
              ],
            };
          });
        });
        if (error) return error;
        if (subject !== "all" && subject !== d.subject) setSubject("all");
        setSearch("");
        setEditId(id);
        select(id);
      },
    });
  }
  async function ai(kind: string) {
    if (!note?.body.trim()) {
      notify("Write or upload some notes first.");
      return;
    }
    if (kind !== "quiz" && !pro) {
      notify("This tool is in Pro.");
      return;
    }
    setBusy(kind);
    try {
      if (kind === "quiz")
        await makeSet(note.body, note.subject, note.title, false, note.id);
      else {
        const result = await runAI(kind, note.body, "");
        const guide = {
          id: uid(),
          subject: note.subject,
          title:
            (kind === "summary" ? "Summary: " : "Study guide: ") + note.title,
          body: result,
          updated: today(),
        };
        set((old) => ({ ...old, guides: [...old.guides, guide] }));
        notify("Saved to Study guides in AI studio.");
      }
    } catch (e) {
      notify((e as Error).message);
    } finally {
      setBusy("");
    }
  }
  async function upload(file?: File) {
    if (!file) return;
    if (!note) {
      notify("Create a note first.");
      return;
    }
    setBusy("upload");
    try {
      if (/\.pdf$/i.test(file.name) && !pro)
        throw Error("PDF and textbook upload requires Pro.");
      const body = await readStudyFile(file);
      addNoteFile(note.id, body);
    } catch (e) {
      notify((e as Error).message);
    } finally {
      setBusy("");
    }
  }
  return (
    <>
      <div className="toolbar">
        <label className="search">
          <Search size={17} />
          <input
            aria-label="Search notes"
            placeholder="Find a thought…"
            value={search}
            onChange={(e) => {
              setEditing(false);
              setSearch(e.target.value);
            }}
          />
        </label>
        <button className="primary" onClick={create}>
          <Plus size={16} />
          New note
        </button>
      </div>
      {removed && (
        <div className="notice row wrap">
          <span role="status">Note deleted.</span>
          <button onClick={undoDelete}>Undo delete</button>
          <button onClick={() => setRemoved(null)}>Dismiss</button>
        </div>
      )}
      <div className="notes-layout">
        <div className="note-list">
          {notes.map((n) => (
            <button
              key={n.id}
              className={
                note?.id === n.id ? "note-list-item selected" : "note-list-item"
              }
              onClick={() => {
                select(n.id);
                setEditing(false);
                setEditId("");
              }}
            >
              <Tag color={s.subjects.find((x) => x.id === n.subject)?.color}>
                {subjectName(s, n.subject)}
              </Tag>
              <h3>{n.title}</h3>
              <p>
                {noteExcerpt(n.body, 90) ||
                  "A fresh page, ready for your thoughts."}
              </p>
              <small>{dateLabel(n.updated)}</small>
            </button>
          ))}
          {!notes.length && <p className="muted">No notes found.</p>}
        </div>
        {note ? (
          <section className="note-editor panel">
            <div className="section-head">
              <Tag color={s.subjects.find((x) => x.id === note.subject)?.color}>
                {subjectName(s, note.subject)}
              </Tag>
              <div className="row">
                <span className="muted small" role="status">
                  {saveLabel}
                </span>
                <button
                  type="button"
                  disabled={!note.body}
                  onClick={() => setEditId(preview ? note.id : "")}
                >
                  {preview ? (demo ? "Source" : "Edit") : "Preview"}
                </button>
              </div>
            </div>
            <input
              className="note-title"
              readOnly={preview || demo}
              aria-label="Note title"
              value={note.title}
              onChange={(e) => edit("title", e.target.value)}
            />
            {pro && (
              <LazyStudyTool key={note.id}>
                <PhotoStudy
                  key={note.id}
                  provider={
                    settings.provider === "offline"
                      ? null
                      : settingsLabel(settings)
                  }
                  generate={(text) => makeSet(text, note.subject, note.title)}
                />
              </LazyStudyTool>
            )}
            {preview ? (
              <article className="note-preview" aria-label="Note preview">
                <AnswerMarkdown>{note.body}</AnswerMarkdown>
              </article>
            ) : (
              <textarea
                readOnly={demo}
                ref={bodyEditor}
                className="note-body"
                aria-label="Note content"
                placeholder="Start with what you know. The rest will follow."
                value={note.body}
                onChange={(e) => edit("body", e.target.value)}
              />
            )}
            <div className="note-tools">
              {pro && <FocusReader key={note.id} note={note} />}
              {pro && !preview && (
                <ClozeFromNote
                  key={"cloze:" + note.id}
                  editor={bodyEditor}
                  subjectId={note.subject}
                />
              )}
              <label className="button">
                <Upload size={15} />
                {busy === "upload" ? "Reading…" : "Import file"}
                <input
                  type="file"
                  hidden
                  accept=".txt,.md,.pdf"
                  disabled={!!busy}
                  onChange={(e) => {
                    upload(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
              </label>
              <button disabled={!!busy} onClick={() => ai("quiz")}>
                <Layers size={15} />
                {busy === "quiz" ? "Creating…" : "Make study set"}
              </button>
              <button disabled={!!busy} onClick={() => ai("summary")}>
                {!pro && <Lock size={13} />}Summarize
              </button>
              <button disabled={!!busy} onClick={() => ai("guide")}>
                {!pro && <Lock size={13} />}Study guide
              </button>
              <button
                className="icon-button"
                aria-label="Export note"
                onClick={() =>
                  pro
                    ? downloadNote(note)
                    : notify("Exporting notes requires Pro.")
                }
              >
                <Download size={16} />
              </button>
              <button
                className="icon-button danger"
                aria-label="Delete note"
                onClick={deleteNote}
              >
                <Trash2 size={16} />
              </button>
            </div>
            <p className="muted small">
              {note.body.length.toLocaleString()}{" "}
              {countNoun(note.body.length, "character")} ·{" "}
              {settings.provider === "offline"
                ? "Local generation keeps your notes on this device."
                : "Lernvane AI can send up to 60,000 characters to an external AI service."}
            </p>
          </section>
        ) : (
          <Empty
            title="A space for your ideas"
            description="Create a note or change your search to get started."
            action={<button onClick={create}>New note</button>}
          />
        )}
      </div>
    </>
  );
}
