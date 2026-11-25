import type { State } from "./model";

export function appendNoteFile(
  state: State,
  id: string,
  text: string,
  updated: string,
  editedAt: number,
  persist: (next: State) => boolean,
) {
  const note = state.notes.find((n) => n.id === id);
  if (!note)
    return { state, message: "File not added: the original note was deleted." };
  if (!text.trim())
    return { state, message: "File not added: the file contains no text." };
  const imported = {
    ...note,
    updated,
    editedAt,
    body: note.body + (note.body ? "\n\n" : "") + text,
  };
  const next = {
    ...state,
    notes: state.notes.map((n) => (n === note ? imported : n)),
  };
  // On failure, keep the in-tab edit and let persist's recovery warning stand.
  return {
    state: next,
    message: persist(next)
      ? `File added to “${note.title || "Untitled note"}”.`
      : null,
  };
}
