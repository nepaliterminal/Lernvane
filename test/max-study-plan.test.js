import assert from "node:assert/strict";
import test from "node:test";
import { initialState } from "../src/model.ts";
import { invalidBackupSection } from "../src/backup.ts";
import {
  cramPlan,
  dailyPlan,
  nextExam,
  saveBlocks,
  shiftDay,
} from "../src/max/study-plan/plan.ts";
import {
  dailyReminder,
  firstReminderDay,
  reminderDue,
} from "../src/max/study-plan/reminder.ts";

const subject = { id: "math", name: "Math", exam: "2028-03-03" };
const day = "2028-02-29";
const s = { ...initialState(), goal: 47, subjects: [subject] };
const q = (topic, correct = false) => ({ topic, correct });
const attempts = [
  { subject: "math", topics: [q("Roots"), q("Powers", true), q("Logs", true)] },
  {
    subject: "math",
    topics: [
      q("Logs"),
      q("Logs", true),
      q("Powers"),
      q("Powers", true),
      q("Powers", true),
    ],
  },
  { subject: "bio", topics: [q("Osmosis")] },
];
const exam = {
  subject: "math",
  title: "Midterm",
  type: "Exam",
  due: "2028-03-01",
  done: false,
};

test("cram mode spends one hour on the subject's lowest accuracy topics first", () => {
  const { plans, reason } = cramPlan({ ...s, attempts }, subject, day);
  assert.deepEqual(
    plans.map((p) => p.minutes),
    [30, 20, 10],
  );
  assert.ok(plans.every((p) => p.subject === subject.id && p.date === day));
  ["Roots", "Logs", "Powers"].forEach((topic, i) =>
    assert.ok(plans[i].title.includes(topic)),
  );
  assert.match(reason, /Roots: 0 of 1/);
});

test("one weak topic is practiced in three distinct ways; perfect and cold starts aren't labeled as misses", () => {
  const weak = cramPlan(
    {
      ...s,
      attempts: [{ subject: "math", topics: [q("Roots"), q("Logs", true)] }],
    },
    subject,
    day,
  );
  assert.ok(weak.plans.every((p) => p.title.includes("Roots")));
  assert.equal(new Set(weak.plans.map((p) => p.title)).size, 3);
  const perfect = cramPlan(
    { ...s, attempts: [{ subject: "math", topics: [q("Logs", true)] }] },
    subject,
    day,
  );
  assert.match(perfect.reason, /No missed topics/);
  const noScores = cramPlan(
    { ...s, quizzes: [{ subject: "math", questions: [q("Exponents")] }] },
    subject,
    day,
  );
  assert.match(noScores.reason, /No scored topics/);
  assert.match(noScores.plans[0].title, /Exponents/);
  assert.match(cramPlan(s, subject, day).plans[0].title, /Math/);
});

test("the night before is a local calendar date; only future, open exams from this subject count", () => {
  assert.equal(shiftDay(exam.due, -1), day);
  assert.equal(shiftDay("2029-01-01", -1), "2028-12-31");
  const assignments = [
    exam,
    { ...exam, done: true, due: day },
    { ...exam, subject: "bio", due: day },
    { ...exam, due: "2028-02-01" },
  ];
  assert.equal(nextExam({ ...s, assignments }, subject, day), exam.due);
});

test("daily plans split the exact daily goal across pending work, weak topics and due cards", () => {
  const data = {
    ...s,
    attempts,
    assignments: [{ ...exam, title: "Ignore", done: true }, exam],
    cards: [{ subject: "math", due: day }],
  };
  const plans = dailyPlan(data, subject, day);
  assert.deepEqual(
    plans.map((p) => p.minutes),
    [16, 16, 15],
  );
  assert.match(plans[0].title, /Midterm/);
  assert.match(plans[1].title, /Roots/);
  assert.match(plans[2].title, /due flashcards/);
  const tiny = dailyPlan({ ...data, goal: 1 }, subject, day);
  assert.deepEqual(
    tiny.map((p) => p.minutes),
    [1],
  );
  const clean = dailyPlan(
    { ...s, subjects: [subject] },
    { ...subject, exam: "" },
    day,
  );
  assert.match(clean[0].title, /recall sheet for Math/);
});

test("saving is idempotent and keeps completed sessions and unrelated plans", () => {
  const daily = dailyPlan(s, subject, day);
  const existing = [{ ...daily[0], id: "other" }];
  const saved = saveBlocks(existing, daily);
  assert.equal(saved.length, existing.length + daily.length);
  const completed = saved.map((p) => ({ ...p, done: true }));
  assert.equal(saveBlocks(completed, daily), completed);
  assert.equal(saveBlocks([completed[2]], daily).length, 1);
  assert.equal(
    saveBlocks(saved, cramPlan(s, subject, day).plans).length,
    saved.length + 3,
  );
});

test("reminders opt in to a local time and are due only once per eligible day", () => {
  const now = new Date(2028, 1, 29, 18, 0);
  assert.equal(firstReminderDay("18:00", now), "2028-03-01");
  assert.equal(firstReminderDay("18:01", now), day);
  const reminder = { time: "17:59", startsOn: day };
  assert.equal(reminderDue(reminder, null, now), true);
  assert.equal(reminderDue(reminder, day, now), false);
  assert.equal(reminderDue(reminder, day, new Date(2028, 2, 1, 19, 0)), true);
  assert.equal(reminderDue({ ...reminder, time: "19:00" }, null, now), false);
  assert.equal(
    reminderDue({ ...reminder, startsOn: "2028-03-01" }, null, now),
    false,
  );
  assert.equal(reminderDue(undefined, null, now), false);
  assert.equal(
    invalidBackupSection({ ...s, subjects: [], dailyStudyReminder: reminder }),
    undefined,
  );
  assert.equal(
    invalidBackupSection({
      ...s,
      dailyStudyReminder: { ...reminder, time: "25:00" },
    }),
    "dailyStudyReminder",
  );
});

test("calendar reminders repeat at local wall time with an alarm even after a month boundary", () => {
  const now = new Date(2028, 1, 29, 23, 59);
  const calendar = dailyReminder("18:30", now);
  assert.match(calendar, /DTSTART:20280301T183000\r\n/);
  assert.match(calendar, /RRULE:FREQ=DAILY\r\n/);
  assert.match(calendar, /BEGIN:VALARM\r\nACTION:DISPLAY\r\nTRIGGER:PT0M\r\n/);
  assert.equal(dailyReminder("25:70", now), null);
});
