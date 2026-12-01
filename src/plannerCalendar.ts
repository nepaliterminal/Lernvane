import type { Assignment, StudyPlan, Subject } from "./model";

function escapeText(value: string) {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r\n|[\r\n]/g, "\\n")
    .replace(/[;,]/g, "\\$&")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "");
}

// iCalendar continuation lines start with a space; the 75-octet limit includes it.
function fold(line: string) {
  const encoder = new TextEncoder();
  if (encoder.encode(line).length <= 75) return line;
  let result = "",
    width = 0;
  for (const character of line) {
    const bytes = encoder.encode(character).length;
    if (width + bytes > 75) {
      result += "\r\n ";
      width = 1;
    }
    result += character;
    width += bytes;
  }
  return result;
}

export function plannerCalendar(
  assignments: Assignment[],
  plans: StudyPlan[],
  subjects: Subject[],
  today: string,
  now = new Date(),
) {
  const names = new Map(subjects.map((s) => [s.id, s.name]));
  const stamp = now
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}/, "");
  const lines: string[] = [];
  function add(
    kind: string,
    item: Assignment | StudyPlan,
    date: string,
    detail: string,
  ) {
    if (
      item.done ||
      typeof item.id !== "string" ||
      !item.id ||
      typeof item.title !== "string" ||
      !item.title.trim() ||
      date < today ||
      !/^\d{4}-\d{2}-\d{2}$/.test(date)
    )
      return;
    const day = new Date(date + "T00:00:00Z");
    if (!Number.isFinite(day.getTime()) || !day.toISOString().startsWith(date))
      return;
    lines.push(
      "BEGIN:VEVENT",
      `UID:${kind}-${escapeText(item.id)}@cramly`,
      "DTSTAMP:" + stamp,
      "DTSTART;VALUE=DATE:" + date.replace(/-/g, ""),
      "SUMMARY:" + escapeText(item.title),
      "DESCRIPTION:" +
        escapeText(`${names.get(item.subject) || "General"} · ${detail}`),
      "TRANSP:TRANSPARENT",
      "END:VEVENT",
    );
  }
  for (const a of assignments) add("assignment", a, a.due, a.type);
  for (const p of plans)
    add("session", p, p.date, `${p.minutes}-minute study session`);
  if (!lines.length) return null;
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Lernvane//Planner//EN",
    ...lines,
    "END:VCALENDAR",
    "",
  ]
    .map(fold)
    .join("\r\n");
}
