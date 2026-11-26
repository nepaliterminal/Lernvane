import { useLayoutEffect, useRef, useState } from "react";
import type { MaxToolProps } from "../../maxTools";
import { today, uid } from "../../model";
import { photoLimit } from "../../photo";

export function CaptureReview({
  s,
  set,
  subject,
  settings,
  makeSet,
  go,
  notify,
  initialTitle,
  initialBody,
  onReset,
  protectDraft,
}: MaxToolProps & {
  initialTitle: string;
  initialBody: string;
  onReset: () => void;
  protectDraft?: MaxToolProps["toolExit"];
}) {
  const [title, setTitle] = useState(initialTitle);
  const [body, setBody] = useState(initialBody);
  const [chosen, choose] = useState(
    subject !== "all" ? subject : s.subjects[0]?.id || "",
  );
  const [newSubject, nameSubject] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [noteId] = useState(uid);
  const saved = s.notes.find((n) => n.id === noteId);
  const dirty =
    !saved ||
    saved.title !== title.trim() ||
    saved.body !== body.trim() ||
    saved.subject !== chosen;
  const release = useRef<() => void>();
  useLayoutEffect(() => {
    if (!protectDraft || !dirty) return;
    release.current = protectDraft.protect(
      "Leave this lecture and discard your unsaved note edits?",
    );
    return () => {
      release.current?.();
      release.current = undefined;
    };
  }, [protectDraft, dirty]);
  const tooLong = body.length > photoLimit;
  const ready =
    title.trim() &&
    body.trim() &&
    !tooLong &&
    (s.subjects.length
      ? s.subjects.some((s) => s.id === chosen)
      : newSubject.trim());
  async function save(practice: boolean) {
    if (lock.current || !ready) return;
    lock.current = true;
    setBusy(true);
    setError("");
    const created = !s.subjects.length
      ? { id: uid(), name: newSubject.trim(), color: "#2563eb", exam: "" }
      : null;
    const sub = created?.id || chosen;
    const note = {
      id: noteId,
      title: title.trim(),
      body: body.trim(),
      subject: sub,
      updated: today(),
      editedAt: Date.now(),
    };
    set((old) => ({
      ...old,
      subjects: created ? [...old.subjects, created] : old.subjects,
      notes: old.notes.some((n) => n.id === noteId)
        ? old.notes.map((n) => (n.id === noteId ? note : n))
        : [...old.notes, note],
    }));
    if (created) choose(created.id);
    // The save action can navigate before React commits the updated workspace.
    release.current?.();
    release.current = undefined;
    try {
      if (practice) await makeSet(note.body, sub, note.title);
      else {
        notify("Saved to Notes.");
        go("Notes");
      }
    } catch (e) {
      setError(
        "Your note was kept. " +
          (e instanceof Error
            ? e.message
            : "Could not create practice. Try again."),
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <section aria-label="Review captured notes">
      <h3>Review your notes</h3>
      <fieldset disabled={busy}>
        <legend>Save to your workspace</legend>
        <label className="field">
          Note title
          <input
            value={title}
            maxLength={160}
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>
        {s.subjects.length ? (
          <label className="field">
            Subject
            <select value={chosen} onChange={(e) => choose(e.target.value)}>
              {s.subjects.map((s) => (
                <option value={s.id} key={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <label className="field">
            New subject name
            <input
              value={newSubject}
              maxLength={80}
              onChange={(e) => nameSubject(e.target.value)}
              placeholder="e.g. Biology"
            />
          </label>
        )}
        <label className="field">
          Study notes
          <textarea
            value={body}
            rows={9}
            onChange={(e) => setBody(e.target.value)}
          />
        </label>
        {tooLong && (
          <p role="alert">
            Shorten this note to 60,000 characters before saving.
          </p>
        )}
        <p className="small muted">
          {settings.provider === "offline"
            ? "Practice is generated on this device. For a local quiz, include at least two distinct definitions."
            : "Creating practice sends the reviewed notes to " +
              (settings.provider === "gemini" ? "Gemini" : "Pollinations") +
              ". Remove personal details first."}
        </p>
        <div className="row">
          <button
            className="primary"
            disabled={!ready}
            onClick={() => save(true)}
          >
            {busy ? "Saving…" : "Save notes and create flashcards + quiz"}
          </button>
          <button disabled={!ready} onClick={() => save(false)}>
            Save notes only
          </button>
          <button
            onClick={() => {
              if (!protectDraft || protectDraft.canLeave()) onReset();
            }}
          >
            Back to capture
          </button>
        </div>
      </fieldset>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
