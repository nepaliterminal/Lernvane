import test from "node:test";
import assert from "node:assert/strict";
import { examCountdowns } from "../src/examCountdown.ts";

const subject = (name, exam) => ({ id: name, name, exam, color: "sage" });
const exam = subject("Biology", "2028-03-01");

test("shows today's and upcoming subject exams in chronological order", () => {
  const subjects = [
    exam,
    subject("Maths", "2028-02-28"),
    subject("Art", exam.exam),
    subject("Past", "2028-02-27"),
    subject("Blank", ""),
    subject("Invalid", "2028-02-30"),
  ];
  assert.deepEqual(
    examCountdowns(subjects, [], "2028-02-28").map((x) => [
      x.subject.name,
      x.days,
    ]),
    [
      ["Maths", 0],
      ["Art", 2],
      ["Biology", 2],
    ],
  );
  assert.equal(
    examCountdowns([subject("DST", "2028-03-13")], [], "2028-03-11")[0].days,
    2,
  );
});

test("counts only real, unfinished sessions from today through the subject's exam", () => {
  const plan = (date, minutes, done = false, subject = "Biology") => ({
    date,
    minutes,
    done,
    subject,
  });
  const plans = [
    plan("2028-02-28", 10),
    plan(exam.exam, 25),
    plan("2028-02-27", 70),
    plan("2028-03-02", 70),
    plan(exam.exam, 70, true),
    plan(exam.exam, 70, false, "Excluded"),
    plan("2028-02-30", 70),
    plan(exam.exam, NaN),
  ];
  assert.deepEqual(examCountdowns([exam], plans, "2028-02-28"), [
    { subject: exam, days: 2, sessions: 2, minutes: 35 },
  ]);
  assert.deepEqual(examCountdowns([], plans, "2028-02-28"), []);
});
