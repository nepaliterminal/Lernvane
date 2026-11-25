import assert from "node:assert/strict";
import test from "node:test";
import { plannerCalendar } from "../src/plannerCalendar.ts";

const date = "2028-02-29";
const now = new Date("2028-02-29T23:59:01Z");
const subjects = [{ id: "art", name: "Art history" }];
const item = {
  id: "one",
  subject: "art",
  due: date,
  title: "Exhibit",
  done: false,
  type: "Exam",
};
const plan = {
  id: "one",
  subject: "art",
  date: "2028-03-01",
  title: "Sketch",
  done: false,
  minutes: 25,
};

test("exports unfinished items from the local date onward as transparent all-day events", () => {
  const file = plannerCalendar(
    [
      item,
      { ...item, id: "past", due: "2028-02-28" },
      { ...item, id: "done", done: true },
    ],
    [plan],
    subjects,
    date,
    now,
  );
  const events = [
    ...file.matchAll(/BEGIN:VEVENT\r\n([\s\S]*?)\r\nEND:VEVENT/g),
  ].map((m) => m[1]);
  assert.equal(events.length, 2);
  assert.match(events[0], /UID:assignment-one@cramly/);
  assert.match(events[0], /DTSTAMP:20280229T235901Z/);
  assert.match(events[0], /DTSTART;VALUE=DATE:20280229/);
  assert.match(events[0], /DESCRIPTION:Art history · Exam/);
  assert.match(events[1], /UID:session-one@cramly/);
  assert.match(events[1], /DTSTART;VALUE=DATE:20280301/);
  assert.match(events[1], /DESCRIPTION:Art history · 25-minute study session/);
  assert.ok(events.every((e) => e.includes("TRANSP:TRANSPARENT")));
  assert.ok(file.endsWith("END:VCALENDAR\r\n"));
});

test("returns no file if nothing eligible remains", () => {
  assert.equal(
    plannerCalendar(
      [{ ...item, due: "2028-02-30" }],
      [{ ...plan, done: true }],
      subjects,
      date,
      now,
    ),
    null,
  );
});

test("keeps literal punctuation, line breaks and long unicode titles inside one property", () => {
  const title = "Résumé; A,B\\C\nField: " + "絵🎨".repeat(40);
  const file = plannerCalendar([{ ...item, title }], [], subjects, date, now);
  const lines = file.split("\r\n");
  assert.ok(lines.every((line) => Buffer.byteLength(line) <= 75));
  assert.ok(lines.some((line) => line.startsWith(" ")));
  const summary = file
    .replaceAll("\r\n ", "")
    .split("\r\n")
    .find((s) => s.startsWith("SUMMARY:"));
  assert.equal(
    summary,
    "SUMMARY:Résumé\\; A\\,B\\\\C\\nField: " + "絵🎨".repeat(40),
  );
});
