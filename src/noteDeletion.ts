import type { Note, State } from "./model";

export type RemovedNote = { note: Note; index: number };

export function removeNote(state: State, id: string) {
  const index = state.notes.findIndex((n) => n.id === id);
  if (index < 0) return { state, removed: null };
  const removed = { note: state.notes[index], index };
  return {
    state: { ...state, notes: state.notes.filter((_, i) => i !== index) },
    removed,
  };
}

export function undoNoteDeletion(state: State, { note, index }: RemovedNote) {
  if (state.notes.some((n) => n.id === note.id))
    return { state, error: "That note is already in your workspace." };
  if (!state.subjects.some((s) => s.id === note.subject))
    return {
      state,
      error: "Cannot undo: the note’s subject has been removed.",
    };
  const notes = [...state.notes];
  notes.splice(index, 0, note);
  return { state: { ...state, notes }, error: null };
}
