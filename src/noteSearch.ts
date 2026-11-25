import type { Note } from "./model";

export function noteSearch(notes: Note[], subject: string, query: string) {
  const scoped = notes.filter(
    (n) => subject === "all" || n.subject === subject,
  );
  const term = query.trim().toLowerCase();
  const matches = term
    ? scoped.filter((n) =>
        (n.title + " " + n.body).toLowerCase().includes(term),
      )
    : scoped;
  return {
    matches,
    // Editing can remove the search term without closing the open note.
    open: (id: string) => scoped.find((n) => n.id === id) ?? matches[0],
    selectMatch: (id?: string) =>
      (matches.find((n) => n.id === id) ?? matches[0])?.id ?? "",
  };
}
