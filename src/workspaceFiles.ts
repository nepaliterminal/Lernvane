import { State, Note } from "./model";

export function readJSON(key: string, fallback: any) {
  try {
    return JSON.parse(localStorage.getItem(key) || "null") ?? fallback;
  } catch {
    return fallback;
  }
}

export function validState(value: any): value is State {
  return (
    !!value &&
    typeof value.name === "string" &&
    [
      "subjects",
      "notes",
      "cards",
      "quizzes",
      "attempts",
      "assignments",
      "grades",
      "mistakes",
      "sessions",
      "plans",
      "guides",
    ].every((k) => Array.isArray(value[k])) &&
    Number.isFinite(value.goal) &&
    value.goal > 0
  );
}

export function legacy() {
  return readJSON("cramly:v1", {});
}

export function saveFile(name: string, body: string, type = "text/markdown") {
  const url = URL.createObjectURL(new Blob([body], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadNote(note: Note) {
  saveFile(
    note.title.replace(/[^a-z0-9 -]/gi, "").slice(0, 80) + ".md",
    "# " + note.title + "\n\n" + note.body,
  );
}
